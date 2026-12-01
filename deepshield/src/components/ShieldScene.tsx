import { useEffect, useMemo, useRef } from 'react';
import { advance, Canvas, useFrame } from '@react-three/fiber';
import { Sparkles } from '@react-three/drei';
import * as THREE from 'three';
import { heroScroll, heroGauge, getHeroCameraState } from '../motion/scrollProgress';

/**
 * Real 3D hero (web-motion-3d: a readable object, not a decorative blob).
 *
 * The object is a shield — DeepShield's own mark — built from an extruded
 * shield silhouette with a check cut in front of it, ringed by a risk
 * gauge that fills to the example result (13.4%) and an orbiting scan
 * ring. The gauge is the product doing something: the ring sweep is the
 * verdict landing. Scroll pulls the camera back and turns the shield as
 * the scanner arrives (one scroll source, keyframed, damped in the frame
 * loop — threejs-scroll). Pointer tilt is damped, never direct.
 *
 * dpr is capped at 1.5, the canvas is lazy-loaded by the parent, and
 * reduced motion / no WebGL / small screens get a static poster instead.
 */

function shieldShape(): THREE.Shape {
  const s = new THREE.Shape();
  const w = 0.95;
  const top = 1.12;
  const bottom = -1.18;
  s.moveTo(-w, top);
  s.lineTo(w, top);
  s.bezierCurveTo(w, 0.35, 0.62, -0.55, 0, bottom);
  s.bezierCurveTo(-0.62, -0.55, -w, 0.35, -w, top);
  return s;
}

const GAUGE_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// The fragment is discarded past the filled angle, so the ring sweeps
// from 0 to the verdict value as uProgress animates. 0 is at 12 o'clock,
// increasing clockwise; the colour grades teal -> emerald along the arc.
const GAUGE_FRAGMENT = /* glsl */ `
  varying vec2 vUv;
  uniform float uProgress;
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  void main() {
    vec2 p = vUv - 0.5;
    float angle = atan(p.y, p.x);
    float frac = mod(0.25 - angle / 6.28318530718, 1.0);
    if (frac > uProgress) discard;
    float tip = smoothstep(uProgress, uProgress - 0.03, frac);
    vec3 color = mix(uColorA, uColorB, clamp(frac / max(uProgress, 0.001), 0.0, 1.0));
    gl_FragColor = vec4(color, 0.95 * (0.55 + 0.45 * tip));
  }
`;

function ShieldRig({ staticPose }: { staticPose: boolean }) {
  const tiltGroup = useRef<THREE.Group>(null!);
  const shieldGroup = useRef<THREE.Group>(null!);
  const orbitDot = useRef<THREE.Mesh>(null!);

  const progress = useRef(0);
  const gauge = useRef(staticPose ? 0.134 : 0);
  const idle = useRef(0);
  const orbitAngle = useRef(0.6);

  const finePointer = useMemo(
    () =>
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(pointer: fine)').matches,
    [],
  );

  const shieldGeometry = useMemo(() => {
    const geo = new THREE.ExtrudeGeometry(shieldShape(), {
      depth: 0.2,
      bevelEnabled: true,
      bevelThickness: 0.05,
      bevelSize: 0.05,
      bevelSegments: 2,
      curveSegments: 24,
    });
    geo.center();
    return geo;
  }, []);

  const ringGeometry = useMemo(
    () => new THREE.RingGeometry(1.62, 1.78, 96, 1),
    [],
  );

  const gaugeMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
        uniforms: {
          uProgress: { value: staticPose ? 0.134 : 0 },
          uColorA: { value: new THREE.Color('#06b6d4') },
          uColorB: { value: new THREE.Color('#059669') },
        },
        vertexShader: GAUGE_VERTEX,
        fragmentShader: GAUGE_FRAGMENT,
      }),
    [staticPose],
  );

  useEffect(
    () => () => {
      shieldGeometry.dispose();
      ringGeometry.dispose();
      gaugeMaterial.dispose();
    },
    [shieldGeometry, ringGeometry, gaugeMaterial],
  );

  // Static pose: the frame loop never runs, so draw the one frame
  // explicitly with advance(). (invalidate() is a deliberate no-op when
  // frameloop is 'never' in R3F v9 — it returns early — so it cannot be
  // used here; advance() renders the scene once on demand.)
  useEffect(() => {
    if (staticPose) advance(performance.now());
  }, [staticPose]);

  useFrame((state, delta) => {
    const d = Math.min(delta, 0.05);

    // One scroll source, damped in the frame loop (threejs-scroll).
    progress.current = THREE.MathUtils.damp(
      progress.current,
      heroScroll.value,
      4,
      d,
    );
    const s = getHeroCameraState(progress.current);
    const camera = state.camera as THREE.PerspectiveCamera;
    camera.position.z = THREE.MathUtils.damp(camera.position.z, s.z, 4, d);
    camera.position.y = THREE.MathUtils.damp(camera.position.y, s.y, 4, d);
    camera.lookAt(0, 0, 0);

    // Idle spin hands over to the scroll as progress grows.
    idle.current += d * 0.12 * s.idleWeight;
    shieldGroup.current.rotation.y = THREE.MathUtils.damp(
      shieldGroup.current.rotation.y,
      s.rotY + idle.current,
      4,
      d,
    );
    shieldGroup.current.position.y = THREE.MathUtils.damp(
      shieldGroup.current.position.y,
      s.lift,
      4,
      d,
    );

    // Pointer tilt, damped — never set directly from the event.
    if (finePointer && !staticPose) {
      tiltGroup.current.rotation.y = THREE.MathUtils.damp(
        tiltGroup.current.rotation.y,
        state.pointer.x * 0.16,
        5,
        d,
      );
      tiltGroup.current.rotation.x = THREE.MathUtils.damp(
        tiltGroup.current.rotation.x,
        -state.pointer.y * 0.12,
        5,
        d,
      );
    }

    // Gauge ring fills toward the verdict value.
    gauge.current = THREE.MathUtils.damp(
      gauge.current,
      staticPose ? 0.134 : heroGauge.value,
      3.5,
      d,
    );
    gaugeMaterial.uniforms.uProgress.value = gauge.current;

    // Orbit dot travels the tilted scan ring.
    orbitAngle.current += d * 0.5;
    const a = orbitAngle.current;
    orbitDot.current.position.set(Math.cos(a) * 2.15, Math.sin(a) * 2.15, 0);
  });

  return (
    <group ref={tiltGroup}>
      {/* Glow bed behind the shield */}
      <mesh position={[0, 0, -0.35]}>
        <circleGeometry args={[1.35, 48]} />
        <meshBasicMaterial color="#06b6d4" transparent opacity={0.08} />
      </mesh>

      {/* The shield itself — rotates with scroll + idle spin */}
      <group ref={shieldGroup}>
        <mesh geometry={shieldGeometry}>
          <meshStandardMaterial
            color="#0e7490"
            metalness={0.35}
            roughness={0.3}
            emissive="#0891b2"
            emissiveIntensity={0.18}
          />
        </mesh>
        {/* Check mark: two bars, no font dependency */}
        <mesh position={[-0.19, -0.1, 0.17]} rotation={[0, 0, -0.75]}>
          <boxGeometry args={[0.36, 0.11, 0.1]} />
          <meshStandardMaterial color="#ffffff" emissive="#e0f2fe" emissiveIntensity={0.5} />
        </mesh>
        <mesh position={[0.14, 0.01, 0.17]} rotation={[0, 0, 0.85]}>
          <boxGeometry args={[0.62, 0.11, 0.1]} />
          <meshStandardMaterial color="#ffffff" emissive="#e0f2fe" emissiveIntensity={0.5} />
        </mesh>
      </group>

      {/* Risk-gauge track + sweeping verdict arc (fixed upright) */}
      <mesh position={[0, 0, 0.05]} rotation={[0.06, 0, 0]}>
        <torusGeometry args={[1.7, 0.02, 8, 96]} />
        <meshBasicMaterial color="#94a3b8" transparent opacity={0.35} />
      </mesh>
      <mesh
        geometry={ringGeometry}
        material={gaugeMaterial}
        position={[0, 0, 0.06]}
        rotation={[0.06, 0, 0]}
      />

      {/* Tilted scan ring + travelling dot */}
      <group rotation={[1.15, 0, 0]}>
        <mesh>
          <torusGeometry args={[2.15, 0.012, 8, 128]} />
          <meshBasicMaterial color="#0891b2" transparent opacity={0.4} />
        </mesh>
        <mesh
          ref={orbitDot}
          position={[Math.cos(0.6) * 2.15, Math.sin(0.6) * 2.15, 0]}
        >
          <sphereGeometry args={[0.05, 16, 16]} />
          <meshBasicMaterial color="#0891b2" />
        </mesh>
      </group>

      <Sparkles count={36} scale={[5, 4, 2]} size={2.2} speed={0.25} color="#0891b2" opacity={0.5} />
    </group>
  );
}

export function ShieldScene({
  paused,
  staticPose,
}: {
  paused: boolean;
  staticPose: boolean;
}) {
  return (
    <Canvas
      dpr={[1, 1.5]}
      camera={{ position: [0, 0.1, 5.4], fov: 40 }}
      gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
      frameloop={paused || staticPose ? 'never' : 'always'}
      aria-label="3D shield with a risk-gauge ring"
      role="img"
    >
      <ambientLight intensity={0.7} />
      <directionalLight position={[3, 5, 4]} intensity={2.2} />
      <pointLight position={[-3, -2, 3]} intensity={12} distance={12} color="#22d3ee" />
      <ShieldRig staticPose={staticPose} />
    </Canvas>
  );
}
