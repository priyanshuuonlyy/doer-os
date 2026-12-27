'use client';

import React, { useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Stars, MeshDistortMaterial, MeshWobbleMaterial, Float } from '@react-three/drei';
import * as THREE from 'three';

function ReactiveOrb({ hoverState, activeState }: { hoverState: boolean; activeState: boolean }) {
  const orbRef = useRef<THREE.Mesh>(null);
  const coreRef = useRef<THREE.Mesh>(null);
  const ringRef1 = useRef<THREE.Mesh>(null);
  const ringRef2 = useRef<THREE.Mesh>(null);
  const ringRef3 = useRef<THREE.Mesh>(null);

  useFrame((state) => {
    const elapsed = state.clock.getElapsedTime();

    // Rotate the main orb and core
    if (orbRef.current) {
      orbRef.current.rotation.x = elapsed * 0.2;
      orbRef.current.rotation.y = elapsed * 0.3;
    }
    if (coreRef.current) {
      coreRef.current.rotation.y = -elapsed * 0.5;
      coreRef.current.rotation.z = elapsed * 0.2;
    }

    // Spin HUD Rings
    if (ringRef1.current) {
      ringRef1.current.rotation.z = elapsed * 0.4;
      ringRef1.current.rotation.x = Math.sin(elapsed * 0.2) * 0.1;
    }
    if (ringRef2.current) {
      ringRef2.current.rotation.z = -elapsed * 0.6;
      ringRef2.current.rotation.y = Math.cos(elapsed * 0.3) * 0.15;
    }
    if (ringRef3.current) {
      ringRef3.current.rotation.x = elapsed * 0.8;
      ringRef3.current.rotation.y = elapsed * 0.5;
    }
  });

  // Base colors based on state
  // Cyan when hover, Magenta when active, Violet default
  const orbColor = activeState 
    ? '#ff007f' // magenta
    : hoverState 
      ? '#00f0ff' // cyan
      : '#9d4edd'; // violet

  const coreColor = activeState
    ? '#00f0ff'
    : hoverState
      ? '#ff007f'
      : '#f59e0b'; // amber color code matching theme

  return (
    <group scale={activeState ? 1.2 : 1.0}>
      {/* Outer Glow / Halo particles */}
      <Float speed={2} rotationIntensity={1.5} floatIntensity={1.5}>
        <mesh ref={orbRef}>
          <icosahedronGeometry args={[1.5, 3]} />
          <MeshDistortMaterial
            color={orbColor}
            attach="material"
            distort={hoverState ? 0.6 : 0.3}
            speed={hoverState ? 4 : 2}
            roughness={0.2}
            metalness={0.9}
            wireframe={true}
            transparent
            opacity={0.7}
          />
        </mesh>
      </Float>

      {/* Solid Inner Core */}
      <Float speed={4} rotationIntensity={0.5} floatIntensity={0.8}>
        <mesh ref={coreRef}>
          <sphereGeometry args={[0.7, 32, 32]} />
          <MeshWobbleMaterial
            color={coreColor}
            factor={activeState ? 0.8 : 0.4}
            speed={activeState ? 6 : 3}
            roughness={0.1}
            metalness={0.8}
            emissive={coreColor}
            emissiveIntensity={hoverState ? 1.5 : 0.8}
          />
        </mesh>
      </Float>

      {/* Holographic Ring 1 (Cyan HUD) */}
      <mesh ref={ringRef1} rotation={[Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.9, 1.93, 64]} />
        <meshBasicMaterial color="#00f0ff" side={THREE.DoubleSide} transparent opacity={0.4} wireframe />
      </mesh>

      {/* Holographic Ring 2 (Magenta HUD) */}
      <mesh ref={ringRef2} rotation={[Math.PI / 4, Math.PI / 4, 0]}>
        <ringGeometry args={[2.2, 2.22, 4]} />
        <meshBasicMaterial color="#ff007f" side={THREE.DoubleSide} transparent opacity={0.3} />
      </mesh>

      {/* Holographic Ring 3 (Violet Tech Dotted Ring) */}
      <mesh ref={ringRef3} rotation={[Math.PI / 3, -Math.PI / 6, 0]}>
        <ringGeometry args={[2.5, 2.51, 8]} />
        <meshBasicMaterial color="#9d4edd" side={THREE.DoubleSide} transparent opacity={0.25} />
      </mesh>
    </group>
  );
}

export default function CosmicCanvas({ isHovered = false, isActive = false }: { isHovered?: boolean; isActive?: boolean }) {
  return (
    <div className="absolute inset-0 -z-5 h-full w-full pointer-events-none">
      <Canvas
        camera={{ position: [0, 0, 6], fov: 60 }}
        style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' }}
      >
        <ambientLight intensity={0.5} />
        <pointLight position={[10, 10, 10]} intensity={1.5} color="#9d4edd" />
        <pointLight position={[-10, -10, -10]} intensity={1} color="#00f0ff" />
        <directionalLight position={[0, 5, 2]} intensity={1} color="#ff007f" />
        
        {/* Starfield background */}
        <Stars 
          radius={120} 
          depth={60} 
          count={3500} 
          factor={7} 
          saturation={1} 
          fade 
          speed={1.5} 
        />
        
        <ReactiveOrb hoverState={isHovered} activeState={isActive} />
      </Canvas>
    </div>
  );
}
