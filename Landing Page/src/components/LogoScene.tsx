import { useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Float } from '@react-three/drei';
import * as THREE from 'three';
import type { Group } from 'three';

function createConcentricArrowGeometry() {
  const shape = new THREE.Shape();
  const outerR = 1.32;
  const innerR = 1.04;
  const startAngle = 0.22;
  const endAngle = Math.PI * 0.88;

  // Outer arc (counter-clockwise)
  shape.absarc(0, 0, outerR, startAngle, endAngle, false);

  // Crisp arrowhead at endAngle
  const tipAngle = endAngle + 0.28;
  const midR = (outerR + innerR) / 2;
  shape.lineTo(Math.cos(endAngle - 0.02) * (outerR + 0.16), Math.sin(endAngle - 0.02) * (outerR + 0.16));
  shape.lineTo(Math.cos(tipAngle) * midR, Math.sin(tipAngle) * midR);
  shape.lineTo(Math.cos(endAngle - 0.02) * (innerR - 0.16), Math.sin(endAngle - 0.02) * (innerR - 0.16));

  // Inner arc back (clockwise)
  shape.absarc(0, 0, innerR, endAngle, startAngle, true);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.18,
    bevelEnabled: true,
    bevelSegments: 4,
    steps: 1,
    bevelSize: 0.035,
    bevelThickness: 0.035,
  });

  // Center ONLY on Z so X/Y stay concentric around (0, 0)
  geo.translate(0, 0, -0.09);
  return geo;
}

function ConcentricLogoRig() {
  const rigRef = useRef<Group | null>(null);
  const arrowGeo = useMemo(() => createConcentricArrowGeometry(), []);

  useFrame((state, delta) => {
    if (!rigRef.current) return;
    rigRef.current.rotation.z -= delta * 0.4;
    const targetX = state.pointer.y * 0.35;
    const targetY = state.pointer.x * 0.4;
    rigRef.current.rotation.x += (targetX - rigRef.current.rotation.x) * 0.08;
    rigRef.current.rotation.y += (targetY - rigRef.current.rotation.y) * 0.08;
  });

  return (
    <Float speed={1.6} rotationIntensity={0.2} floatIntensity={0.35}>
      <group ref={rigRef} scale={1.08}>
        {/* Center Glossy White Ring */}
        <mesh>
          <torusGeometry args={[0.62, 0.13, 32, 72]} />
          <meshStandardMaterial
            color="#FFFFFF"
            metalness={0.25}
            roughness={0.14}
          />
        </mesh>

        {/* Outgoing Royal Blue Arrow */}
        <mesh geometry={arrowGeo}>
          <meshStandardMaterial
            color="#2563EB"
            emissive="#1D4ED8"
            emissiveIntensity={0.35}
            metalness={0.75}
            roughness={0.18}
          />
        </mesh>

        {/* Incoming Electric Blue Arrow (180deg opposite) */}
        <mesh geometry={arrowGeo} rotation={[0, 0, Math.PI]}>
          <meshStandardMaterial
            color="#60A5FA"
            emissive="#2563EB"
            emissiveIntensity={0.4}
            metalness={0.72}
            roughness={0.16}
          />
        </mesh>
      </group>
    </Float>
  );
}

export function LogoScene() {
  return (
    <Canvas camera={{ position: [0, 0, 4.6], fov: 40 }} dpr={[1, 2]} className="h-full w-full">
      <ambientLight intensity={0.65} />
      <pointLight position={[3, 3, 4]} intensity={2.3} color="#60A5FA" />
      <pointLight position={[-3, -2, 3.5]} intensity={1.8} color="#2563EB" />
      <directionalLight position={[0, 4, 5]} intensity={1.5} color="#FFFFFF" />
      <ConcentricLogoRig />
    </Canvas>
  );
}

export default LogoScene;
