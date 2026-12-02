#!/usr/bin/env bash
# Install the DeepShield Grad-CAM inference service on the Azure VM.
#
# Run this in Azure Portal -> VM antseed-gateway -> Run command -> RunShellScript.
# It runs as root. It is safe to re-run: it reuses the existing venv, secret
# and weights, and never touches the Antseed gateway services (antseed-gateway,
# antseed-buyer) or their ports (8377/8379).
#
# What it does, in order:
#   1. Frees RAM (the VM has 2 GiB; the model needs ~750 MB at peak):
#      stops + disables fwupd, vacuums the systemd journal to 100 MB.
#   2. Installs python3-venv, git, curl; clones DeepShield to
#      /opt/deepshield-explain/repo (or pulls the latest main).
#   3. Creates a venv and installs the service requirements (torch CPU).
#   4. Downloads the 72.8 MB checkpoint to /opt/deepshield-explain/models/.
#   5. Generates a shared secret once (reused on re-runs) and stores it in
#      /opt/deepshield-explain/explain.env (mode 600).
#   6. Installs systemd socket + service units (socket on 127.0.0.1:8380;
#      the service exits after 120 s idle and socket activation restarts it).
#   7. Adds a Caddy route for akash-antseed.duckdns.org/explain/* -> the
#      service, as a NEW file /etc/caddy/deepshield-explain.caddy (path-scoped
#      site address) imported from the main Caddyfile. The gateway's own
#      config (/etc/caddy/antseed.caddy) is never edited. The Caddyfile is
#      backed up first, validated before reload, and restored on failure.
#   8. Smoke-tests /health and prints the secret + the two Render env vars.
#
# Exit code is non-zero on any failure; the failing step is printed.

set -euo pipefail

INSTALL_DIR=/opt/deepshield-explain
REPO_DIR="$INSTALL_DIR/repo"
VENV_DIR="$INSTALL_DIR/venv"
MODELS_DIR="$INSTALL_DIR/models"
ENV_FILE="$INSTALL_DIR/explain.env"
SERVICE_PORT=8380
DOMAIN="akash-antseed.duckdns.org"

say() { printf '\n==> %s\n' "$*"; }
fail() { printf '\n!! FAILED: %s\n' "$*" >&2; exit 1; }

# ---------------------------------------------------------------------------
# 1. Free RAM first
# ---------------------------------------------------------------------------
say "Memory before:"
free -h

say "Freeing RAM (fwupd off, journal vacuumed to 100M)..."
systemctl stop fwupd.service 2>/dev/null || true
systemctl disable fwupd.service 2>/dev/null || true
systemctl stop fwupd-refresh.timer 2>/dev/null || true
systemctl disable fwupd-refresh.timer 2>/dev/null || true
journalctl --vacuum-size=100M 2>/dev/null || true

say "Memory after freeing RAM:"
free -h

# ---------------------------------------------------------------------------
# 2. Base packages + repo
# ---------------------------------------------------------------------------
say "Installing base packages..."
# pip3 is NOT preinstalled on the VM (verified), so python3-pip is required
# before the venv can install anything.
export DEBIAN_FRONTEND=noninteractive
# Unattended-upgrades may hold the dpkg lock when this runs (seen on the VM:
# "Could not get lock /var/lib/dpkg/lock-frontend ... held by process
# (unattended-upgr)"). Wait for it instead of failing immediately; if
# `fuser` is missing the check passes through and apt's own lock timeout
# (below) does the waiting instead.
say "Waiting for the apt lock (unattended-upgrades may be running)..."
for _ in $(seq 1 60); do
    if ! fuser /var/lib/dpkg/lock-frontend >/dev/null 2>&1 \
        && ! fuser /var/lib/dpkg/lock >/dev/null 2>&1; then
        break
    fi
    sleep 10
done
apt-get -o DPkg::Lock::Timeout=300 update -qq
apt-get -o DPkg::Lock::Timeout=300 install -y -qq python3-venv python3-pip git curl openssl > /dev/null \
    || fail "apt install failed"

if [ -d "$REPO_DIR/.git" ]; then
    say "Updating existing repo clone..."
    git -C "$REPO_DIR" pull --ff-only 2>/dev/null \
        || echo "git pull failed (offline or diverged); continuing with the existing clone"
else
    say "Cloning DeepShield..."
    mkdir -p "$INSTALL_DIR"
    git clone --depth 1 https://github.com/akashgoudsidduluri/DeepShield.git "$REPO_DIR" \
        || fail "git clone failed"
fi

BACKEND_DIR="$REPO_DIR/deepshield-backend"
SERVICE_DIR="$BACKEND_DIR/explain-service"
[ -f "$SERVICE_DIR/app.py" ] || fail "explain-service/app.py not found in the clone"

# ---------------------------------------------------------------------------
# 3. Virtualenv + dependencies (torch CPU wheels)
# ---------------------------------------------------------------------------
say "Creating virtualenv..."
[ -d "$VENV_DIR" ] || python3 -m venv "$VENV_DIR"
"$VENV_DIR/bin/pip" install -q --upgrade pip \
    || fail "pip upgrade failed"

say "Installing service dependencies (torch CPU — this downloads ~200 MB)..."
"$VENV_DIR/bin/pip" install -q -r "$SERVICE_DIR/requirements.txt" \
    || fail "pip install failed"

# ---------------------------------------------------------------------------
# 4. Model weights (public, 72.8 MB, skipped if already present + correct)
# ---------------------------------------------------------------------------
say "Downloading model weights..."
mkdir -p "$MODELS_DIR"
DEEPSHIELD_MODEL_PATH="$MODELS_DIR/best_model.pt" \
    "$VENV_DIR/bin/python" "$BACKEND_DIR/scripts/download_model.py" \
    || fail "model download failed"

# ---------------------------------------------------------------------------
# 5. Shared secret (generated once, reused on re-runs)
# ---------------------------------------------------------------------------
if [ -f "$ENV_FILE" ] && grep -q '^EXPLAIN_SERVICE_KEY=.\+' "$ENV_FILE"; then
    say "Reusing existing shared secret in $ENV_FILE"
else
    say "Generating shared secret..."
    SECRET="$(openssl rand -hex 32 2>/dev/null || head -c 32 /dev/urandom | od -An -tx1 | tr -d ' \n')"
    {
        echo "EXPLAIN_SERVICE_KEY=$SECRET"
        echo "DEEPSHIELD_MODEL_PATH=$MODELS_DIR/best_model.pt"
        echo "DEEPSHIELD_EXPLAIN_IDLE_SECONDS=120"
    } > "$ENV_FILE"
    chmod 600 "$ENV_FILE"
fi

# The model path must be present even when the secret was reused.
grep -q '^DEEPSHIELD_MODEL_PATH=' "$ENV_FILE" \
    || echo "DEEPSHIELD_MODEL_PATH=$MODELS_DIR/best_model.pt" >> "$ENV_FILE"
grep -q '^DEEPSHIELD_EXPLAIN_IDLE_SECONDS=' "$ENV_FILE" \
    || echo "DEEPSHIELD_EXPLAIN_IDLE_SECONDS=120" >> "$ENV_FILE"

# ---------------------------------------------------------------------------
# 6. systemd socket + service (socket activation, idle exit)
# ---------------------------------------------------------------------------
say "Installing systemd units..."
cat > /etc/systemd/system/deepshield-explain.socket <<EOF
[Unit]
Description=DeepShield explain service socket
Before=deepshield-explain.service

[Socket]
ListenStream=127.0.0.1:$SERVICE_PORT
Accept=no

[Install]
WantedBy=sockets.target
EOF

cat > /etc/systemd/system/deepshield-explain.service <<EOF
[Unit]
Description=DeepShield Grad-CAM explain service
Requires=deepshield-explain.socket
After=network.target deepshield-explain.socket

[Service]
Type=simple
WorkingDirectory=$SERVICE_DIR
EnvironmentFile=$ENV_FILE
ExecStart=$VENV_DIR/bin/uvicorn app:app --fd 0 --workers 1 --log-level info
StandardInput=socket
Restart=on-failure
RestartSec=2

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
systemctl enable deepshield-explain.socket > /dev/null
systemctl enable deepshield-explain.service > /dev/null
systemctl restart deepshield-explain.socket

# ---------------------------------------------------------------------------
# 7. Caddy route: https://akash-antseed.duckdns.org/explain/* -> 127.0.0.1:8380
#
# VERIFIED on the VM: /etc/caddy/Caddyfile contains exactly one line,
#   import /etc/caddy/antseed.caddy
# and the gateway's site config lives in antseed.caddy — DO NOT edit it.
# Instead the route lives in a NEW file, /etc/caddy/deepshield-explain.caddy,
# imported from the main Caddyfile.
#
# The new file uses a PATH-SCOPED site address (akash-antseed.duckdns.org/
# explain/*). A second bare-domain block would fail validation — Caddy
# requires each site address to appear only once — but a path-scoped block
# is a different address, and the most specific match wins, so /explain/*
# goes to this service and everything else still goes to the gateway.
# handle_path strips the /explain prefix, so /explain/infer reaches the
# service as /infer.
#
# Safety: the Caddyfile is backed up first, validated before reload, and
# restored (plus the new file removed) on any failure — a bad edit can
# never break the gateway.
# ---------------------------------------------------------------------------
CADDY_BIN="$(command -v caddy || echo /usr/bin/caddy)"
CADDYFILE=/etc/caddy/Caddyfile
ROUTE_FILE=/etc/caddy/deepshield-explain.caddy
IMPORT_LINE="import $ROUTE_FILE"

[ -x "$CADDY_BIN" ] || fail "caddy binary not found"
[ -f "$CADDYFILE" ] || fail "Caddyfile not found at $CADDYFILE"

cat > "$ROUTE_FILE" <<EOF
# DeepShield Grad-CAM explain service (installed by explain-service/install.sh).
# Path-scoped site: only /explain/* under the gateway domain reaches here.
$DOMAIN/explain/* {
	handle_path /explain/* {
		reverse_proxy 127.0.0.1:$SERVICE_PORT
	}
}
EOF

if grep -qxF "$IMPORT_LINE" "$CADDYFILE"; then
    say "Caddyfile already imports $ROUTE_FILE"
    BACKUP=""
else
    BACKUP="$CADDYFILE.bak-$(date +%Y%m%d-%H%M%S)"
    cp "$CADDYFILE" "$BACKUP"
    say "Caddyfile backed up to $BACKUP"

    echo "$IMPORT_LINE" >> "$CADDYFILE"
fi

# Validate + reload in all cases: on a re-run the route file is rewritten
# with identical content, so this is a no-op then, and a real check now.
# A failed validate never touches the running Caddy — only the on-disk
# config — and the gateway keeps serving on the last good config.
say "Validating Caddyfile..."
if ! "$CADDY_BIN" validate --config "$CADDYFILE" --adapter caddyfile; then
    if [ -n "$BACKUP" ]; then
        cp "$BACKUP" "$CADDYFILE"
        rm -f "$ROUTE_FILE"
    fi
    fail "caddy validate failed; original Caddyfile restored (if one was made)"
fi

say "Reloading Caddy..."
if ! systemctl reload caddy; then
    if [ -n "$BACKUP" ]; then
        cp "$BACKUP" "$CADDYFILE"
        rm -f "$ROUTE_FILE"
        systemctl reload caddy || true
    fi
    fail "caddy reload failed; original Caddyfile restored (if one was made)"
fi

# ---------------------------------------------------------------------------
# 8. Smoke test + summary
# ---------------------------------------------------------------------------
say "Smoke-testing the service (first hit activates it via the socket)..."
sleep 1
if curl -fsS -m 10 "http://127.0.0.1:$SERVICE_PORT/health" | grep -q '"status": "ok"'; then
    say "Local health check passed"
else
    echo "--- service status ---"
    systemctl status deepshield-explain.service --no-pager || true
    echo "--- recent logs ---"
    journalctl -u deepshield-explain.service -n 50 --no-pager || true
    fail "local health check failed"
fi

SECRET="$(grep '^EXPLAIN_SERVICE_KEY=' "$ENV_FILE" | cut -d= -f2)"
say "Memory after install:"
free -h

cat <<EOF

================ INSTALL COMPLETE ================
Explain service: http://127.0.0.1:$SERVICE_PORT (socket-activated)
Public URL:      https://$DOMAIN/explain

Set these TWO variables in Render (deepshield-backend -> Environment):
  EXPLAIN_SERVICE_URL=https://$DOMAIN/explain
  EXPLAIN_SERVICE_KEY=$SECRET

Keep the key secret — anyone with it can spend VM inference time.
After setting the Render vars, redeploy (or wait for auto-deploy), then
check https://deepshield-backend-8x5x.onrender.com/health
— explain_available should become true.
==================================================
EOF
