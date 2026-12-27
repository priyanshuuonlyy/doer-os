import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence, useMotionValue, useSpring } from 'framer-motion';

const TOUR_STEPS = [
  {
    selector: null,
    title: 'The Cosmos Awakens',
    text: 'Welcome aboard. I am the DOER Core, the intelligence of your operating system. Allow me to chart your new galaxy.',
    align: 'center',
    action: 'Initialize Sequence'
  },
  {
    selector: '.topbar-nav',
    title: 'Dimensional Portals',
    text: 'This navigation array dynamically collapses and expands. Move seamlessly between Home, Research, Media, and Apps without losing your workflow.',
    align: 'bottom',
    action: 'Acknowledged'
  },
  {
    selector: '.composer-block',
    title: 'The Neural Link',
    text: 'Need answers? Sync an RSS feed? Paste it here. My AI engine will vectorize your input and instantly adapt to your research.',
    align: 'top',
    action: 'Got it'
  },
  {
    selector: '.brand-block',
    title: 'Gravitational Gravity',
    text: 'Your entire dashboard is highly responsive. The background nebula intelligently shifts based on your cursor coordinates to maintain a deep spatial connection.',
    align: 'bottom',
    action: 'Complete'
  }
];

export default function SpaceTutor({ isReady }) {
  const [isActive, setIsActive] = useState(false);
  const [currentStep, setCurrentStep] = useState(0);
  const [targetRect, setTargetRect] = useState(null);

  // Auto-start the tour if it hasn't been seen today
  useEffect(() => {
    if (isReady) {
      const hasSeenTutor = localStorage.getItem('doer-space-tutor');
      if (!hasSeenTutor) {
        setTimeout(() => setIsActive(true), 1500); // Wait for the RocketLoader to finish
      }
    }
  }, [isReady]);

  const mouseX = useMotionValue(typeof window !== 'undefined' ? window.innerWidth / 2 : 500);
  const mouseY = useMotionValue(typeof window !== 'undefined' ? window.innerHeight / 2 : 500);

  // Lazy tracking physics so the guide floats smoothly beside the cursor and feels alive
  const smoothX = useSpring(mouseX, { damping: 30, stiffness: 80, mass: 1.5 });
  const smoothY = useSpring(mouseY, { damping: 30, stiffness: 80, mass: 1.5 });

  useEffect(() => {
    if (!isActive || typeof window === 'undefined') return;
    // Removed pointer tracking as per user request to stop movement
  }, [isActive]);

  if (!isActive) return null;

  const step = TOUR_STEPS[currentStep];

  function handleNext() {
    if (currentStep < TOUR_STEPS.length - 1) {
      setCurrentStep((s) => s + 1);
    } else {
      setIsActive(false);
      localStorage.setItem('doer-space-tutor', '1');
    }
  }

  return (
    <AnimatePresence>
      <motion.div
        className="space-tutor-overlay"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          pointerEvents: 'auto',
          background: 'rgba(3, 3, 5, 0.65)',
          backdropFilter: 'blur(10px)',
          WebkitBackdropFilter: 'blur(10px)',
          zIndex: 999999
        }}
      >
        <motion.div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '20px',
            zIndex: 9999,
            width: '100%',
            maxWidth: '360px'
          }}
        >
          {/* Dynamic Glowing Orb - Represents the DOER OS AI */}
          <motion.div
            className="space-tutor-orb"
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ type: 'spring', stiffness: 60, damping: 15 }}
            style={{ position: 'relative', left: 'auto', top: 'auto', transform: 'none', width: '60px', height: '60px' }}
          >
            <div className="liquid-orb-3d" style={{ width: '100%', height: '100%' }} />
          </motion.div>

          {/* Dynamic Dialogue Box */}
          <motion.div
            className="space-tutor-dialogue"
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ type: 'spring', stiffness: 80, damping: 20, delay: 0.1 }}
            style={{
              position: 'relative',
              top: 'auto',
              left: 'auto',
              transform: 'none',
              width: '100%',
              background: 'rgba(10, 15, 30, 0.95)',
              border: '1.5px solid rgba(0, 229, 170, 0.35)',
              boxShadow: '0 25px 60px rgba(0, 229, 170, 0.2)',
              borderRadius: '24px',
              padding: '28px',
              textAlign: 'center'
            }}
          >
            <h3 className="mono-kicker" style={{ color: '#00e5aa', fontSize: '11px', letterSpacing: '2px', textTransform: 'uppercase', marginBottom: '14px', display: 'block', fontWeight: 'bold' }}>
              {step.title}
            </h3>
            <p style={{ color: '#e4e4e7', fontSize: '13px', lineHeight: '1.6', marginBottom: '24px', textAlign: 'center' }}>
              {step.text}
            </p>

            <button
              className="base-button primary-button mt-4"
              onClick={handleNext}
              style={{
                width: '100%',
                padding: '12px',
                borderRadius: '12px',
                border: 'none',
                background: 'linear-gradient(135deg, #00e5aa, #0088cc)',
                color: '#050811',
                fontWeight: 'bold',
                fontSize: '13px',
                cursor: 'pointer',
                boxShadow: '0 8px 20px rgba(0, 229, 170, 0.25)',
                transition: 'all 0.2s ease'
              }}
            >
              {step.action}
            </button>
          </motion.div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
