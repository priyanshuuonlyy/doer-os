'use client';

import React from 'react';
import { motion } from 'framer-motion';
import { LogIn, Sparkles, Shield, Cpu } from 'lucide-react';

interface LandingViewProps {
  onLogin: () => void;
  setHoverState: (hovered: boolean) => void;
  setActiveState: (active: boolean) => void;
}

export function LandingView({ onLogin, setHoverState, setActiveState }: LandingViewProps) {
  const handleLoginClick = () => {
    setActiveState(true);
    // Add brief delay for active state transition visual
    setTimeout(() => {
      onLogin();
    }, 800);
  };

  return (
    <div className="relative z-10 flex min-h-screen flex-col items-center justify-center px-4 text-center">
      {/* Top Floating Badges */}
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 1, delay: 0.2 }}
        className="mb-6 flex items-center gap-2 rounded-full border border-violet/20 bg-slate-950/60 px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.25em] text-violet text-glow-violet shadow-neonViolet"
      >
        <Sparkles className="h-3.5 w-3.5 animate-pulse text-violet" />
        Doer OS v2.0 • Experimental Core
      </motion.div>

      {/* Main Branding */}
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 1.2, delay: 0.4 }}
        className="max-w-4xl space-y-6"
      >
        <h1 className="text-6xl font-extrabold tracking-tighter sm:text-8xl">
          <span className="bg-gradient-to-r from-cyan via-violet to-magenta bg-clip-text text-transparent">
            DOER OS
          </span>
        </h1>
        <p className="mx-auto max-w-2xl text-lg font-light leading-relaxed text-slate-300 sm:text-xl">
          An autonomous cosmic control center. Reshape your workspace using a central reactive 3D HUD, 
          AI planning systems, and a streamable cybernetic memory grid.
        </p>
      </motion.div>

      {/* Google Login CTA */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 1, delay: 0.7 }}
        className="mt-12"
      >
        <button
          onClick={handleLoginClick}
          onMouseEnter={() => setHoverState(true)}
          onMouseLeave={() => setHoverState(false)}
          className="group relative flex items-center gap-3 overflow-hidden rounded-full bg-slate-950/80 px-8 py-4 font-semibold text-white transition-all duration-300 hover:scale-105"
          style={{
            border: '2px solid transparent',
            backgroundImage: 'linear-gradient(rgba(8, 4, 28, 0.9), rgba(8, 4, 28, 0.9)), linear-gradient(135deg, #00f0ff, #ff007f, #9d4edd)',
            backgroundOrigin: 'border-box',
            backgroundClip: 'padding-box, border-box',
          }}
        >
          <div className="absolute -inset-x-20 -inset-y-10 bg-gradient-to-r from-cyan/20 via-violet/20 to-magenta/20 opacity-0 blur-xl transition-all duration-500 group-hover:opacity-100" />
          <LogIn className="relative z-10 h-5 w-5 text-cyan transition-transform group-hover:translate-x-1" />
          <span className="relative z-10 text-sm tracking-wider uppercase font-bold text-glow-cyan">
            Initialize via Google Account
          </span>
        </button>
        <p className="mt-3 text-xs tracking-widest text-slate-500 uppercase">
          secure auth sequence powered by Google SSO
        </p>
      </motion.div>

      {/* Futuristic Feature Badges */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 1.5, delay: 1.0 }}
        className="absolute bottom-8 left-0 right-0 mx-auto flex max-w-xl flex-wrap justify-center gap-6 px-4 text-xs font-semibold tracking-widest text-slate-400 uppercase"
      >
        <div className="flex items-center gap-2">
          <Cpu className="h-4 w-4 text-cyan" />
          <span>R3F Particle HUD</span>
        </div>
        <div className="border-r border-white/10 h-4 hidden sm:block" />
        <div className="flex items-center gap-2">
          <Shield className="h-4 w-4 text-magenta" />
          <span>Quantum Cryptography</span>
        </div>
        <div className="border-r border-white/10 h-4 hidden sm:block" />
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-violet" />
          <span>Zustand Memory Matrix</span>
        </div>
      </motion.div>
    </div>
  );
}
