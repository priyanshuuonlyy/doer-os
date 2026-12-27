'use client';

import React, { useState } from 'react';
import dynamic from 'next/dynamic';
import { motion, AnimatePresence } from 'framer-motion';
import { LandingView } from '../../components/landing/LandingView';
import { DashboardView } from '../../components/dashboard/DashboardView';

// Dynamically import CosmicCanvas to avoid SSR issues with Canvas/WebGL
const CosmicCanvas = dynamic(() => import('../../components/webgl/CosmicCanvas'), {
  ssr: false,
});

export default function Page() {
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [orbHovered, setOrbHovered] = useState(false);
  const [orbActive, setOrbActive] = useState(false);

  return (
    <main className="relative min-h-screen w-screen overflow-x-hidden text-slate-100">
      <AnimatePresence mode="wait">
        {!isLoggedIn ? (
          <motion.div
            key="landing"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, scale: 1.05 }}
            transition={{ duration: 0.8, ease: 'easeInOut' }}
            className="relative min-h-screen w-full flex items-center justify-center"
          >
            {/* Full screen cosmic canvas background for landing stage */}
            <div className="absolute inset-0 z-0 h-full w-full">
              <CosmicCanvas isHovered={orbHovered} isActive={orbActive} />
            </div>
            
            {/* Content overlay */}
            <div className="relative z-10 w-full">
              <LandingView 
                onLogin={() => setIsLoggedIn(true)}
                setHoverState={setOrbHovered}
                setActiveState={setOrbActive}
              />
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="dashboard"
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -30 }}
            transition={{ duration: 0.8, ease: 'easeOut' }}
            className="relative min-h-screen w-full"
          >
            <DashboardView onLogout={() => {
              setIsLoggedIn(false);
              setOrbActive(false);
              setOrbHovered(false);
            }} />
          </motion.div>
        )}
      </AnimatePresence>
    </main>
  );
}

