import { Component, type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Float, RoundedBox } from '@react-three/drei';
import { useReducedMotion } from 'framer-motion';
import * as THREE from 'three';
import type { Group, Mesh, MeshBasicMaterial, MeshStandardMaterial } from 'three';
import { CashAccountFallbackSVG } from './CashAccountFallbackSVG';

const FLYING_NOTE_COUNT = 5;
const TRAIL_PER_NOTE = 3;
const LOOP_DURATION = 12;

const LEFT_X = -1.48;
const RIGHT_X = 1.48;
const STACK_BASE_Y = -0.62;
const PHONE_BASE_Y = 0.06;

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function isWebGLAvailable(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext('webgl2') ||
          canvas.getContext('webgl') ||
          canvas.getContext('experimental-webgl'))
    );
  } catch {
    return false;
  }
}

class CanvasErrorBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

function createRupeeNoteTexture(variant: 'white' | 'pale'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const bg = variant === 'white' ? '#FFFFFF' : '#DBEAFE';
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 256);

    // Subtle diagonal security micro-lines in pale royal blue
    ctx.strokeStyle = 'rgba(37, 99, 235, 0.09)';
    ctx.lineWidth = 2.5;
    for (let x = -256; x < 512; x += 28) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 256, 256);
      ctx.stroke();
    }

    // Outer thin border
    ctx.strokeStyle = '#2563EB';
    ctx.lineWidth = 7;
    ctx.strokeRect(14, 14, 484, 228);

    // Inner hairline border
    ctx.strokeStyle = 'rgba(37, 99, 235, 0.5)';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(26, 26, 460, 204);

    // Center emblem circle
    ctx.beginPath();
    ctx.arc(256, 128, 62, 0, Math.PI * 2);
    ctx.fillStyle = variant === 'white' ? 'rgba(219, 234, 254, 0.75)' : 'rgba(255, 255, 255, 0.75)';
    ctx.fill();
    ctx.strokeStyle = '#2563EB';
    ctx.lineWidth = 3.5;
    ctx.stroke();

    // Central Rupee symbol (large and legible)
    ctx.fillStyle = '#2563EB';
    ctx.font = '800 80px Sora, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('₹', 256, 132);

    // Corner ₹ accents
    ctx.font = '700 30px Sora, sans-serif';
    ctx.fillText('₹', 62, 62);
    ctx.fillText('₹', 450, 194);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function createFloorGlowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const grad = ctx.createRadialGradient(256, 256, 14, 256, 256, 250);
    grad.addColorStop(0, 'rgba(96, 165, 250, 0.42)');
    grad.addColorStop(0.45, 'rgba(37, 99, 235, 0.18)');
    grad.addColorStop(1, 'rgba(10, 26, 68, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function drawPhoneScreen(
  ctx: CanvasRenderingContext2D,
  balance: number,
  rippleAlpha: number,
  rippleScale: number,
  checkGlow: number
) {
  const w = 384;
  const h = 672;

  // Deep glowing blue screen background
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#071538');
  bg.addColorStop(0.5, '#0D2560');
  bg.addColorStop(1, '#081942');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Radial glow behind balance
  const glow = ctx.createRadialGradient(w / 2, h * 0.44, 18, w / 2, h * 0.44, 220);
  glow.addColorStop(0, `rgba(96, 165, 250, ${0.32 + checkGlow * 0.28})`);
  glow.addColorStop(1, 'rgba(37, 99, 235, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  // Subtle status pill at top
  ctx.fillStyle = 'rgba(96, 165, 250, 0.38)';
  ctx.beginPath();
  ctx.roundRect(w / 2 - 44, 30, 88, 10, 5);
  ctx.fill();

  // Ripple pulse when note enters
  if (rippleAlpha > 0.01) {
    ctx.save();
    ctx.strokeStyle = `rgba(147, 197, 253, ${rippleAlpha.toFixed(3)})`;
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.arc(w / 2, h * 0.44, 44 + rippleScale * 130, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Bigger Balance display
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 66px Sora, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(96, 165, 250, 0.85)';
  ctx.shadowBlur = 22;
  ctx.fillText(`Rs ${Math.round(balance).toLocaleString('en-IN')}`, w / 2, h * 0.44);
  ctx.shadowBlur = 0;

  // UPI-style check icon below balance
  const cx = w / 2;
  const cy = h * 0.62;
  const r = 38;

  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = `rgba(37, 99, 235, ${0.34 + checkGlow * 0.56})`;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = checkGlow > 0.2 ? '#93C5FD' : '#60A5FA';
  ctx.stroke();

  if (checkGlow > 0.05) {
    ctx.beginPath();
    ctx.arc(cx, cy, r + 12, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(96, 165, 250, ${(checkGlow * 0.6).toFixed(3)})`;
    ctx.lineWidth = 3.5;
    ctx.stroke();
  }

  // Crisp checkmark
  ctx.beginPath();
  ctx.moveTo(cx - 15, cy + 1);
  ctx.lineTo(cx - 3, cy + 13);
  ctx.lineTo(cx + 17, cy - 11);
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 5.5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();
}

function CashAccountRig({ reduced }: { reduced: boolean }) {
  const { viewport } = useThree();
  const rootRef = useRef<Group | null>(null);
  const stackGroupRef = useRef<Group | null>(null);
  const phoneGroupRef = useRef<Group | null>(null);
  const trailMatRef = useRef<MeshStandardMaterial | null>(null);
  const trailHaloMatRef = useRef<MeshBasicMaterial | null>(null);
  const noteRefs = useRef<(Mesh | null)[]>([]);
  const particleRefs = useRef<(Mesh | null)[]>([]);

  const elapsedRef = useRef(0);
  const lastBalanceRef = useRef(-1);
  const lastRippleRef = useRef(-1);
  const lastCheckRef = useRef(-1);

  const whiteNoteTex = useMemo(() => createRupeeNoteTexture('white'), []);
  const paleNoteTex = useMemo(() => createRupeeNoteTexture('pale'), []);
  const floorGlowTex = useMemo(() => createFloorGlowTexture(), []);

  // Phone dynamic screen canvas + texture
  const { screenCanvas, screenTexture } = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 384;
    canvas.height = 672;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      drawPhoneScreen(ctx, 1000, 0, 0, 0);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return { screenCanvas: canvas, screenTexture: texture };
  }, []);

  // Curved path always traveling Left -> Right
  const { curve, pathGeo, pathHaloGeo } = useMemo(() => {
    const c = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.32, -0.04, 0.14),
      new THREE.Vector3(-0.45, 1.44, 0.42),
      new THREE.Vector3(0.45, 1.38, 0.34),
      new THREE.Vector3(1.26, 0.08, 0.08),
    ]);
    return {
      curve: c,
      pathGeo: new THREE.TubeGeometry(c, 72, 0.032, 14, false),
      pathHaloGeo: new THREE.TubeGeometry(c, 72, 0.086, 14, false),
    };
  }, []);

  useEffect(() => {
    return () => {
      whiteNoteTex.dispose();
      paleNoteTex.dispose();
      floorGlowTex.dispose();
      screenTexture.dispose();
      pathGeo.dispose();
      pathHaloGeo.dispose();
    };
  }, [whiteNoteTex, paleNoteTex, floorGlowTex, screenTexture, pathGeo, pathHaloGeo]);

  // Fit ~90% of canvas width even on narrower md viewports
  const responsiveScale = Math.min(1, viewport.width / 5.55);

  useFrame((state, delta) => {
    if (rootRef.current) {
      const targetX = THREE.MathUtils.clamp(-state.pointer.y * 0.13, -0.14, 0.14);
      const targetY = THREE.MathUtils.clamp(state.pointer.x * 0.14, -0.14, 0.14);
      rootRef.current.rotation.x += (targetX - rootRef.current.rotation.x) * 0.08;
      rootRef.current.rotation.y += (targetY - rootRef.current.rotation.y) * 0.08;
    }

    if (reduced) return;

    elapsedRef.current = (elapsedRef.current + Math.min(delta, 0.05)) % LOOP_DURATION;
    const t = elapsedRef.current;

    let stackX = LEFT_X;
    let stackY = STACK_BASE_Y;
    let stackZ = 0.14;
    let stackRotY = 0;

    let phoneX = RIGHT_X;
    let phoneY = PHONE_BASE_Y;
    let phoneZ = 0;
    let phoneRotY = -0.26;

    let trailOpacity = 1;
    let balance = 1000;
    let rippleAlpha = 0;
    let rippleScale = 0;
    let checkGlow = 0;

    // Hide all particles by default; activate per flying note
    for (let p = 0; p < FLYING_NOTE_COUNT * TRAIL_PER_NOTE; p++) {
      const pm = particleRefs.current[p];
      if (pm) pm.visible = false;
    }

    if (t < 5.0) {
      // Phase A (0 - 5s): Cash LEFT -> Phone RIGHT (always Left -> Right)
      let arrivedCount = 0;
      let activeArrivalPulse = 0;
      const stagger = 0.62;
      const flightDur = 1.85;

      for (let i = 0; i < FLYING_NOTE_COUNT; i++) {
        const raw = (t - i * stagger) / flightDur;
        const note = noteRefs.current[i];
        const restY = STACK_BASE_Y + (i + 1) * 0.06;

        if (raw <= 0) {
          if (note) {
            note.visible = true;
            note.position.set(LEFT_X, restY, 0.14);
            note.rotation.set(0.32, 0.22 + (i % 2 === 0 ? 0.02 : -0.02), -0.06);
            note.scale.setScalar(1);
          }
        } else if (raw < 1) {
          const u = easeInOutCubic(raw);
          const pt = curve.getPointAt(u);
          const scale = THREE.MathUtils.lerp(1, 0.22, Math.pow(u, 1.35));

          if (note) {
            note.visible = true;
            note.position.copy(pt);
            note.rotation.set(
              0.32 + Math.sin(u * Math.PI) * 0.45,
              0.22 + u * 0.85,
              -0.06 + Math.sin(u * Math.PI) * 0.25
            );
            note.scale.setScalar(scale);
          }

          for (let k = 0; k < TRAIL_PER_NOTE; k++) {
            const pm = particleRefs.current[i * TRAIL_PER_NOTE + k];
            if (pm) {
              const pu = Math.max(0, u - (k + 1) * 0.045);
              pm.visible = true;
              pm.position.copy(curve.getPointAt(pu));
              pm.scale.setScalar((1 - k * 0.24) * (1 - u * 0.35));
            }
          }

          if (raw > 0.88) {
            const p = (raw - 0.88) / 0.12;
            activeArrivalPulse = Math.max(activeArrivalPulse, 1 - p);
          }
        } else {
          arrivedCount += 1;
          if (note) note.visible = false;
        }
      }

      balance = 1000 + arrivedCount * 100;
      if (activeArrivalPulse > 0) {
        rippleAlpha = activeArrivalPulse * 0.8;
        rippleScale = 1 - activeArrivalPulse;
      }
      if (t >= 4.2) {
        checkGlow = Math.sin(((t - 4.2) / 0.8) * Math.PI);
      }
    } else if (t < 6.5) {
      // Swap (5.0 - 6.5s): Stack glides LEFT -> RIGHT (front arc), Phone glides RIGHT -> LEFT (back arc)
      const u = easeInOutCubic((t - 5.0) / 1.5);
      stackX = THREE.MathUtils.lerp(LEFT_X, RIGHT_X, u);
      stackZ = 0.14 + Math.sin(u * Math.PI) * 1.15;
      stackY = STACK_BASE_Y + Math.sin(u * Math.PI) * 0.22;
      stackRotY = Math.sin(u * Math.PI) * 0.35;

      phoneX = THREE.MathUtils.lerp(RIGHT_X, LEFT_X, u);
      phoneZ = -Math.sin(u * Math.PI) * 1.15;
      phoneY = PHONE_BASE_Y - Math.sin(u * Math.PI) * 0.16;
      phoneRotY = THREE.MathUtils.lerp(-0.26, 0.26, u);

      trailOpacity = Math.max(0, 1 - Math.sin(u * Math.PI) * 1.45);
      balance = 1500;
      checkGlow = 0.45 * (1 - u);

      for (let i = 0; i < FLYING_NOTE_COUNT; i++) {
        const note = noteRefs.current[i];
        if (note) note.visible = false;
      }
    } else if (t < 11.0) {
      // Phase B (6.5 - 11s): Phone LEFT -> Cash RIGHT (still Left -> Right!)
      stackX = RIGHT_X;
      phoneX = LEFT_X;
      phoneRotY = 0.26;

      let emergedCount = 0;
      const stagger = 0.56;
      const flightDur = 1.72;

      for (let i = 0; i < FLYING_NOTE_COUNT; i++) {
        const raw = (t - (6.5 + i * stagger)) / flightDur;
        const note = noteRefs.current[i];
        const restY = STACK_BASE_Y + (i + 1) * 0.06;

        if (raw <= 0) {
          if (note) note.visible = false;
        } else if (raw < 1) {
          emergedCount += 1;
          const u = easeInOutCubic(raw);
          const pt = curve.getPointAt(u);
          const scale = THREE.MathUtils.lerp(0.22, 1, Math.pow(u, 0.78));

          if (note) {
            note.visible = true;
            note.position.copy(pt);
            note.rotation.set(
              0.32 + Math.sin(u * Math.PI) * 0.42,
              0.22 + (1 - u) * 0.85,
              -0.06 - Math.sin(u * Math.PI) * 0.22
            );
            note.scale.setScalar(scale);
          }

          for (let k = 0; k < TRAIL_PER_NOTE; k++) {
            const pm = particleRefs.current[i * TRAIL_PER_NOTE + k];
            if (pm) {
              const pu = Math.max(0, u - (k + 1) * 0.045);
              pm.visible = true;
              pm.position.copy(curve.getPointAt(pu));
              pm.scale.setScalar((1 - k * 0.24) * (0.65 + u * 0.35));
            }
          }
        } else {
          emergedCount += 1;
          if (note) {
            note.visible = true;
            note.position.set(RIGHT_X, restY, 0.14);
            note.rotation.set(0.32, 0.22 + (i % 2 === 0 ? 0.02 : -0.02), -0.06);
            note.scale.setScalar(1);
          }
        }
      }

      balance = 1500 - emergedCount * 100;
    } else {
      // Swap back (11.0 - 12.0s): Stack RIGHT -> LEFT (back arc), Phone LEFT -> RIGHT (front arc)
      const u = easeInOutCubic((t - 11.0) / 1.0);
      stackX = THREE.MathUtils.lerp(RIGHT_X, LEFT_X, u);
      stackZ = 0.14 - Math.sin(u * Math.PI) * 1.15;
      stackY = STACK_BASE_Y - Math.sin(u * Math.PI) * 0.18;
      stackRotY = -Math.sin(u * Math.PI) * 0.35;

      phoneX = THREE.MathUtils.lerp(LEFT_X, RIGHT_X, u);
      phoneZ = Math.sin(u * Math.PI) * 1.15;
      phoneY = PHONE_BASE_Y + Math.sin(u * Math.PI) * 0.2;
      phoneRotY = THREE.MathUtils.lerp(0.26, -0.26, u);

      trailOpacity = Math.max(0, 1 - Math.sin(u * Math.PI) * 1.45);
      balance = 1000;

      for (let i = 0; i < FLYING_NOTE_COUNT; i++) {
        const note = noteRefs.current[i];
        const restY = stackY + (i + 1) * 0.06;
        if (note) {
          note.visible = true;
          note.position.set(stackX, restY, stackZ);
          note.rotation.set(0.32, 0.22 + stackRotY + (i % 2 === 0 ? 0.02 : -0.02), -0.06);
          note.scale.setScalar(1);
        }
      }
    }

    if (stackGroupRef.current) {
      stackGroupRef.current.position.set(stackX, stackY, stackZ);
      stackGroupRef.current.rotation.y = stackRotY;
    }

    if (phoneGroupRef.current) {
      phoneGroupRef.current.position.set(phoneX, phoneY, phoneZ);
      phoneGroupRef.current.rotation.set(0.06, phoneRotY, 0.02);
    }

    if (trailMatRef.current) {
      trailMatRef.current.opacity = 0.92 * trailOpacity;
    }
    if (trailHaloMatRef.current) {
      trailHaloMatRef.current.opacity = 0.22 * trailOpacity;
    }

    const roundedBal = Math.round(balance);
    const roundedRipple = Math.round(rippleScale * 30);
    const roundedCheck = Math.round(checkGlow * 25);

    if (
      roundedBal !== lastBalanceRef.current ||
      roundedRipple !== lastRippleRef.current ||
      roundedCheck !== lastCheckRef.current
    ) {
      lastBalanceRef.current = roundedBal;
      lastRippleRef.current = roundedRipple;
      lastCheckRef.current = roundedCheck;

      const ctx = screenCanvas.getContext('2d');
      if (ctx) {
        drawPhoneScreen(ctx, balance, rippleAlpha, rippleScale, checkGlow);
        screenTexture.needsUpdate = true;
      }
    }
  });

  return (
    <Float
      speed={reduced ? 0 : 1.3}
      rotationIntensity={reduced ? 0 : 0.05}
      floatIntensity={reduced ? 0 : 0.2}
    >
      <group ref={rootRef} scale={responsiveScale}>
        {/* Larger Floor Glow Disc */}
        <mesh position={[0, -2.18, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[9.4, 4.6]} />
          <meshBasicMaterial
            map={floorGlowTex}
            transparent
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </mesh>

        {/* Thicker Glowing Curved Path */}
        <mesh geometry={pathGeo}>
          <meshStandardMaterial
            ref={trailMatRef}
            color="#93C5FD"
            emissive="#60A5FA"
            emissiveIntensity={1.7}
            transparent
            opacity={0.92}
          />
        </mesh>
        <mesh geometry={pathHaloGeo}>
          <meshBasicMaterial
            ref={trailHaloMatRef}
            color="#60A5FA"
            transparent
            opacity={0.22}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </mesh>

        {/* Base Cash Note (1 of 6 in the stack) */}
        <group ref={stackGroupRef} position={[LEFT_X, STACK_BASE_Y, 0.14]}>
          <RoundedBox
            args={[2.04, 0.044, 1.04]}
            radius={0.02}
            smoothness={3}
            position={[0, 0, 0]}
            rotation={[0.32, 0.22, -0.06]}
          >
            <meshStandardMaterial map={paleNoteTex} roughness={0.36} metalness={0.08} />
          </RoundedBox>
        </group>

        {/* 5 Animated Rupee Notes (completing the 6-note stack) */}
        {Array.from({ length: FLYING_NOTE_COUNT }).map((_, i) => (
          <RoundedBox
            key={`anim-${i}`}
            ref={(el) => {
              noteRefs.current[i] = el;
            }}
            args={[2.04, 0.044, 1.04]}
            radius={0.02}
            smoothness={3}
            position={[LEFT_X, STACK_BASE_Y + (i + 1) * 0.06, 0.14]}
            rotation={[0.32, 0.22 + (i % 2 === 0 ? 0.02 : -0.02), -0.06]}
          >
            <meshStandardMaterial
              map={i % 2 === 0 ? whiteNoteTex : paleNoteTex}
              roughness={0.34}
              metalness={0.1}
            />
          </RoundedBox>
        ))}

        {/* Richer Glowing Particle Trail (15 particles) */}
        {Array.from({ length: FLYING_NOTE_COUNT * TRAIL_PER_NOTE }).map((_, idx) => (
          <mesh
            key={`particle-${idx}`}
            ref={(el) => {
              particleRefs.current[idx] = el;
            }}
            visible={false}
          >
            <sphereGeometry args={[0.085, 12, 12]} />
            <meshBasicMaterial
              color={idx % 2 === 0 ? '#93C5FD' : '#60A5FA'}
              transparent
              opacity={0.82}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
            />
          </mesh>
        ))}

        {/* Floating Phone (~70% of canvas height) */}
        <group
          ref={phoneGroupRef}
          position={[RIGHT_X, PHONE_BASE_Y, 0]}
          rotation={[0.06, -0.26, 0.02]}
        >
          {/* Outer glossy glass-like frame */}
          <RoundedBox args={[2.18, 3.92, 0.22]} radius={0.22} smoothness={4}>
            <meshPhysicalMaterial
              color="#0A1738"
              metalness={0.35}
              roughness={0.12}
              clearcoat={1}
              clearcoatRoughness={0.08}
            />
          </RoundedBox>

          {/* Soft blue rim light frame */}
          <RoundedBox args={[2.24, 3.98, 0.16]} radius={0.24} smoothness={4}>
            <meshStandardMaterial
              color="#60A5FA"
              emissive="#2563EB"
              emissiveIntensity={0.95}
              transparent
              opacity={0.48}
            />
          </RoundedBox>

          {/* Subtle dark inner bezel */}
          <RoundedBox args={[2.02, 3.72, 0.226]} radius={0.16} smoothness={3}>
            <meshStandardMaterial color="#050C21" metalness={0.5} roughness={0.25} />
          </RoundedBox>

          {/* Glowing Phone Screen */}
          <mesh position={[0, 0, 0.116]}>
            <planeGeometry args={[1.92, 3.56]} />
            <meshBasicMaterial map={screenTexture} toneMapped={false} />
          </mesh>
        </group>
      </group>
    </Float>
  );
}

export function CashAccountScene() {
  const reduced = Boolean(useReducedMotion());
  const [webglFailed, setWebglFailed] = useState(() => !isWebGLAvailable());

  if (webglFailed) {
    return <CashAccountFallbackSVG />;
  }

  return (
    <CanvasErrorBoundary fallback={<CashAccountFallbackSVG />}>
      <Canvas
        camera={{ position: [0, 0.05, 7.2], fov: 44 }}
        dpr={[1, 2]}
        className="h-full w-full"
        onCreated={({ gl }) => {
          gl.domElement.addEventListener('webglcontextlost', (e) => {
            e.preventDefault();
            setWebglFailed(true);
          });
        }}
      >
        <ambientLight intensity={0.6} />
        <hemisphereLight args={['#93C5FD', '#040B20', 0.65]} />
        <pointLight position={[-3.0, 2.2, 3.8]} intensity={2.4} color="#60A5FA" />
        <pointLight position={[3.0, 1.8, 3.6]} intensity={2.6} color="#2563EB" />
        <pointLight position={[0, -1.6, 2.8]} intensity={1.6} color="#93C5FD" />
        <directionalLight position={[0, 5, 6]} intensity={1.5} color="#FFFFFF" />
        <directionalLight position={[-3.5, 3, -4]} intensity={1.15} color="#60A5FA" />
        <CashAccountRig reduced={reduced} />
      </Canvas>
    </CanvasErrorBoundary>
  );
}

export default CashAccountScene;
