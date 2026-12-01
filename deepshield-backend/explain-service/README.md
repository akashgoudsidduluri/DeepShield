# DeepShield explain service (VM half of POST /explain)

Render keeps the public `POST /explain` endpoint, rate limit and response
contract; this service runs only the ~750 MB torch inference on the user's
own Azure VM. It reuses `services/gradcam_explainer.py` from the repo
(imported, never forked), so the model, the Grad-CAM math and the response
shape are identical to the local path.

## Contract (internal, service-to-service)

* `POST /infer` — raw image bytes in the body, `X-Filename` for the suffix,
  `X-Explain-Key` for the shared secret. Success returns exactly what
  `explain_image_file` produces; failure returns `{"code", "message"}` with
  the same status code `POST /explain` uses (`no_face_detected` 422,
  `invalid_image` 400, `model_unavailable` 503, `inference_failed` 500,
  `busy` 429, `unauthorized` 401).
* `GET /health` — `{"status": "ok", ...}`. Never imports torch and never
  loads the model, so it answers fast even on a cold process.

## Memory discipline

The VM has 2 GiB and already runs the Antseed gateway (~610 MB). The model
needs ~750 MB at peak, so this service:

* loads the model lazily on the first `/infer` (importing the app touches no
  torch, numpy or weights);
* exits after 120 s with no `/infer` request (`DEEPSHIELD_EXPLAIN_IDLE_SECONDS`,
  set by the systemd unit). systemd socket activation restarts it on the next
  request, so the VM holds ~0 MB for this service when idle;
* does NOT count `/health` probes as activity, or the Render keep-alive
  would keep the model resident forever.

## Install (Azure Portal → VM antseed-gateway → Run command → RunShellScript)

Paste the whole of `install.sh` and run it. It is safe to re-run: it reuses
the venv, secret and weights, and never touches the Antseed gateway services
or their ports (8377/8379). It:

1. frees RAM (stops + disables `fwupd`, vacuums the journal to 100 MB);
2. clones DeepShield to `/opt/deepshield-explain/repo`;
3. creates a venv and installs `requirements.txt` (torch CPU wheels);
4. downloads the 72.8 MB checkpoint to `/opt/deepshield-explain/models/`;
5. generates a shared secret once into `/opt/deepshield-explain/explain.env`
   (mode 600) and prints it at the end;
6. installs the systemd socket (`127.0.0.1:8380`) + service units;
7. adds `akash-antseed.duckdns.org/explain/*` as a path-scoped site in a NEW
   file `/etc/caddy/deepshield-explain.caddy`, imported from the main
   Caddyfile — the gateway's own `/etc/caddy/antseed.caddy` is never edited,
   and a second bare-domain block would fail Caddy validation, which is why
   the route is path-scoped. Caddyfile backed up first, validated before
   reload, restored on failure, so a bad edit can never break the gateway;
8. smoke-tests `/health` and prints the two Render env vars.

## Render configuration

Set these on the `deepshield-backend` service, then redeploy:

| Variable | Value |
|---|---|
| `EXPLAIN_SERVICE_URL` | `https://akash-antseed.duckdns.org/explain` |
| `EXPLAIN_SERVICE_KEY` | the secret printed by `install.sh` |

With the URL set, `/health` reports `explain_available: true` only when the
remote answers (probed at most once a minute, 1 s budget). Without the URL,
`POST /explain` behaves exactly as before (local model, 503 when absent).

## Testing the service directly

```bash
# Health (also triggers socket activation on a cold service)
curl -s http://127.0.0.1:8380/health

# Inference (from the VM, with any image file)
curl -s -X POST http://127.0.0.1:8380/infer \
  -H "X-Filename: face.jpg" \
  -H "X-Explain-Key: <secret from explain.env>" \
  --data-binary @face.jpg | head -c 400

# Same through the public route (Caddy)
curl -s -X POST https://akash-antseed.duckdns.org/explain/infer \
  -H "X-Filename: face.jpg" \
  -H "X-Explain-Key: <secret>" \
  --data-binary @face.jpg | head -c 400
```

The first `/infer` after idle takes a few seconds (torch import ~1 s, model
load ~1.4 s); later ones take 0.5–2 s.

## Troubleshooting

* `systemctl status deepshield-explain.service` / `journalctl -u
  deepshield-explain.service -n 100` — service logs.
* `systemctl status deepshield-explain.socket` — the socket must be
  `active (listening)`; if it is not, the service cannot be woken.
* `caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile` —
  checks the Caddyfile; backups are `Caddyfile.bak-<timestamp>`.
* Re-run `install.sh` after pulling a new model checkpoint or app change;
  it updates the clone and restarts the socket, keeping the secret.
* To rotate the secret: edit `/opt/deepshield-explain/explain.env`, restart
  the socket (`systemctl restart deepshield-explain.socket`), and update the
  matching `EXPLAIN_SERVICE_KEY` in Render.
