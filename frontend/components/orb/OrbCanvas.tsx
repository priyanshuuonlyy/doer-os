import React, { useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { MeshStandardMaterial } from 'three';

function RotatingSphere() {
  const mesh = useRef<THREE.Mesh>(null!);
  useFrame((state, delta) => {
    if (mesh.current) {
      mesh.current.rotation.y += delta * 0.5; // slow rotation
    }
  });
  return (
    <mesh ref={mesh}>
      <sphereGeometry args={[1, 32, 32]} />
      <meshStandardMaterial
        color="#111"
        emissive="#00ffff"
        emissiveIntensity={0.9}
        metalness={0.2}
        roughness={0.1}
      />
    </mesh>
  );
}

export default function OrbCanvas() {
  return (
    <Canvas
      camera={{ position: [0, 0, 4] }}
      style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' }}
    >
      <ambientLight intensity={0.5} />
      <pointLight position={[5, 5, 5]} intensity={1} />
      <RotatingSphere />
    </Canvas>
  );
}
