import React, { useState, useEffect, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

export default function OnboardingPortal({
  authState,
  onGoogleLogin,
  onEstablishIdentity,
  checkIdentityAvailability
}) {
  const [stage, setStage] = useState(1);
  const [selectedInterests, setSelectedInterests] = useState([]);
  const [handle, setHandle] = useState('');
  const [isValidating, setIsValidating] = useState(false);
  const [validationResult, setValidationResult] = useState(null);
  const [progress, setProgress] = useState(0);
  const [progressLog, setProgressLog] = useState('');

  // Automatically transition from Stage 1 to 2 when Google Auth resolves
  useEffect(() => {
    if (authState.isAuthenticated && stage === 1) {
      setStage(2);
    }
  }, [authState.isAuthenticated, stage]);

  // Interests definitions
  const interestsList = [
    { id: 'ai', label: 'Artificial Intelligence', energy: 'Neural Spark' },
    { id: 'startups', label: 'Startups & Ventures', energy: 'Kinetic Venture' },
    { id: 'music', label: 'YouTube Music & Beats', energy: 'Acoustic Momentum' },
    { id: 'gaming', label: 'Immersive Gaming', energy: 'Cyber Dynamic' },
    { id: 'coding', label: 'Software Architecture', energy: 'Logic Cascade' },
    { id: 'design', label: 'High Aesthetics & UI', energy: 'Visual Synthesis' },
    { id: 'writing', label: 'Deep Literacy & Thoughts', energy: 'Semantic Echo' },
    { id: 'art', label: 'Digital Artwork', energy: 'Creative Plasma' }
  ];

  const handleInterestToggle = (id) => {
    setSelectedInterests(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };

  // Extract base name from Google profile or fallback
  const baseName = useMemo(() => {
    if (authState.user?.name) {
      return authState.user.name.toLowerCase().replace(/[^a-z0-9]/g, '');
    }
    return 'creator';
  }, [authState.user]);

  // Dynamic handle suggestions based on baseName and selected interests
  const suggestions = useMemo(() => {
    const primary = selectedInterests[0] || 'doer';
    const secondary = selectedInterests[1] || 'orb';
    
    return [
      `${baseName}.${primary}`,
      `${secondary}.${baseName}`,
      `infinite.${baseName}`
    ].map(s => s.toLowerCase().replace(/[^a-z0-9_.]/g, ''));
  }, [baseName, selectedInterests]);

  // Handle typing with validation
  const handleInputChange = (e) => {
    const rawVal = e.target.value.toLowerCase().replace(/\s+/g, '');
    setHandle(rawVal);
  };

  // Run validation checks in real time
  useEffect(() => {
    if (!handle) {
      setValidationResult(null);
      return;
    }

    const timer = setTimeout(async () => {
      setIsValidating(true);
      try {
        const result = await checkIdentityAvailability(handle);
        setValidationResult(result);
      } catch (err) {
        setValidationResult({ available: false, reason: 'Failed to complete check.' });
      } finally {
        setIsValidating(false);
      }
    }, 200);

    return () => clearTimeout(timer);
  }, [handle, checkIdentityAvailability]);

  // Simulated establishment progress
  const startEstablishing = () => {
    setStage(5);
    let currentProgress = 0;
    const logs = [
      'Reading personal signal layers...',
      'Mapping creator network parameters...',
      'Calibrating atmospheric parameters...',
      'Initializing Neural Pulse telemetry...',
      'Forging cryptographic Identity signature...',
      'Synchronizing with active Orb presence...',
      'Identity established. Entering the Doer universe...'
    ];

    const interval = setInterval(() => {
      currentProgress += 2.5;
      if (currentProgress >= 100) {
        currentProgress = 100;
        clearInterval(interval);
        
        // Derive Creator Energy based on selected interests
        let energyTag = 'Digital Spark';
        if (selectedInterests.length > 0) {
          const mainInterestObj = interestsList.find(x => x.id === selectedInterests[0]);
          energyTag = mainInterestObj ? mainInterestObj.energy : 'Digital Spark';
          if (selectedInterests.length > 1) {
            energyTag += ` (${selectedInterests.length - 1}+ Layer)`;
          }
        }

        // Complete onboarding
        onEstablishIdentity({
          handle: handle,
          interests: selectedInterests,
          energyTag: energyTag,
          socialMomentum: `${100 + Math.floor(Math.random() * 25)}% Dynamic Kinetic`,
          orbBlurb: `Presence connected with ${selectedInterests.join(', ')} signal layer.`
        });
      }
      setProgress(currentProgress);
      // Select log message based on progress ratio
      const logIndex = Math.min(
        Math.floor((currentProgress / 100) * logs.length),
        logs.length - 1
      );
      setProgressLog(logs[logIndex]);
    }, 50);
  };

  return (
    <div className="onboarding-portal">
      <div className="onboarding-backdrop" />
      
      <div className="onboarding-content">
        {/* Brand Block */}
        <div className="onboarding-brand">
          <h1>DOER × ORB</h1>
          <p>Living Social Universe</p>
        </div>

        {/* Ambient Orb Presence */}
        <div className="orb-presence-widget">
          <div className="orb-glow-layer-a" />
          <div className="orb-glow-layer-b" />
          <div className="orb-core-sphere">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-6 h-6">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 21a9.004 9.004 0 008.716-6.747M12 21a9.004 9.004 0 01-8.716-6.747M12 21c2.485 0 4.5-4.03 4.5-9S14.485 3 12 3m0 18c-2.485 0-4.5-4.03-4.5-9S9.515 3 12 3m0 0a9.004 9.004 0 018.716 6.747M12 3a9.004 9.004 0 00-8.716 6.747" />
            </svg>
          </div>
        </div>

        <AnimatePresence mode="wait">
          {/* STAGE 1: Google Authentication */}
          {stage === 1 && (
            <motion.div
              key="stage1"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.4 }}
              className="onboarding-card"
            >
              <div className="onboarding-card-head">
                <span className="mono-kicker">Secure Gate</span>
                <h2>Begin Onboarding</h2>
                <p>Verify your digital footprint through Google Login to access the immersive creator layers.</p>
              </div>

              <button 
                onClick={onGoogleLogin} 
                className="onboarding-google-btn"
                disabled={authState.isAuthenticating}
              >
                <svg className="google-icon-svg" viewBox="0 0 24 24">
                  <path fill="#EA4335" d="M12 5.04c1.66 0 3.2.57 4.38 1.69l3.27-3.27C17.67 1.54 14.98 1 12 1 7.35 1 3.37 3.67 1.39 7.56l3.89 3.02C6.21 7.58 8.87 5.04 12 5.04z"/>
                  <path fill="#4285F4" d="M23.49 12.27c0-.81-.07-1.59-.2-2.34H12v4.44h6.44c-.28 1.47-1.11 2.71-2.36 3.55l3.66 2.84c2.14-1.97 3.38-4.87 3.38-8.49z"/>
                  <path fill="#FBBC05" d="M5.28 14.78A7.12 7.12 0 0 1 4.9 12c0-.98.17-1.92.47-2.8L1.47 6.18A11.962 11.962 0 0 0 0 12c0 2.12.55 4.12 1.52 5.88l3.76-3.1z"/>
                  <path fill="#34A853" d="M12 23c3.24 0 5.97-1.07 7.96-2.91l-3.66-2.84c-1.01.68-2.31 1.08-4.3 1.08-3.13 0-5.79-2.54-6.73-5.54L1.38 15.83C3.36 19.72 7.33 23 12 23z"/>
                </svg>
                {authState.isAuthenticating ? 'Authorizing Secure Shell...' : 'Continue with Google'}
              </button>

              <p className="onboarding-trust-note">
                Fully sandboxed Google authentication.<br />Your privacy remains guarded inside the ecosystem.
              </p>
            </motion.div>
          )}

          {/* STAGE 2: Welcome (Orb Presence Connected) */}
          {stage === 2 && (
            <motion.div
              key="stage2"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.4 }}
              className="onboarding-card"
            >
              <div className="onboarding-card-head">
                <span className="mono-kicker">Orb Active</span>
                <h2>Presence Connected</h2>
                <p>Welcome to the world core, {authState.user?.name || 'Creator'}.</p>
              </div>

              <div className="flex justify-center my-2">
                <div className="creator-avatar-wrap">
                  <div className="creator-avatar-ring" />
                  {authState.user?.photoUrl ? (
                    <img src={authState.user.photoUrl} alt="Creator avatar" className="creator-avatar" />
                  ) : (
                    <div className="creator-avatar-fallback">
                      {(authState.user?.name || 'C').charAt(0).toUpperCase()}
                    </div>
                  )}
                </div>
              </div>

              <p className="text-center text-sm text-[#a1a1aa] leading-relaxed max-w-[340px] mx-auto">
                "I am Orb, the active awareness of this environment. Let us establish your spatial identity layer."
              </p>

              <button onClick={() => setStage(3)} className="onboarding-btn">
                Establish Identity
                <svg viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4">
                  <path fillRule="evenodd" d="M3 10a.75.75 0 01.75-.75h10.638L10.23 5.29a.75.75 0 111.04-1.08l5.5 5.25a.75.75 0 010 1.08l-5.5 5.25a.75.75 0 11-1.04-1.08l4.158-3.96H3.75A.75.75 0 013 10z" clipRule="evenodd" />
                </svg>
              </button>
            </motion.div>
          )}

          {/* STAGE 3: Interests & Energy Selection */}
          {stage === 3 && (
            <motion.div
              key="stage3"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.4 }}
              className="onboarding-card"
            >
              <div className="onboarding-card-head">
                <span className="mono-kicker">Resonance Tuning</span>
                <h2>Select Interests</h2>
                <p>Calibrate your creator presence. Your choices shape the dynamic energy layers of your environment.</p>
              </div>

              <div className="interest-grid">
                {interestsList.map(item => (
                  <div
                    key={item.id}
                    onClick={() => handleInterestToggle(item.id)}
                    className={`interest-chip ${selectedInterests.includes(item.id) ? 'interest-chip-active' : ''}`}
                  >
                    {item.label}
                  </div>
                ))}
              </div>

              <button
                disabled={selectedInterests.length === 0}
                onClick={() => setStage(4)}
                className="onboarding-btn"
              >
                Tune Resonance ({selectedInterests.length})
                <svg viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4">
                  <path fillRule="evenodd" d="M3 10a.75.75 0 01.75-.75h10.638L10.23 5.29a.75.75 0 111.04-1.08l5.5 5.25a.75.75 0 010 1.08l-5.5 5.25a.75.75 0 11-1.04-1.08l4.158-3.96H3.75A.75.75 0 013 10z" clipRule="evenodd" />
                </svg>
              </button>
            </motion.div>
          )}

          {/* STAGE 4: Identity & Handles Customization */}
          {stage === 4 && (
            <motion.div
              key="stage4"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.4 }}
              className="onboarding-card"
            >
              <div className="onboarding-card-head">
                <span className="mono-kicker">Customization Block</span>
                <h2>Establish Unique Identity</h2>
                <p>Define your handle inside the Doer network. Keep it unique, memorable, and aligned.</p>
              </div>

              <div className="identity-input-wrapper">
                <span className="identity-input-kicker">@</span>
                <input
                  type="text"
                  placeholder="identity_handle"
                  value={handle}
                  onChange={handleInputChange}
                  className={`identity-input ${
                    validationResult 
                      ? validationResult.available 
                        ? 'identity-input-valid' 
                        : 'identity-input-invalid'
                      : ''
                  }`}
                  autoComplete="off"
                  autoFocus
                />
                
                {/* Availability Telemetry feedback */}
                {handle && (
                  <div className="identity-validation-copy">
                    {isValidating ? (
                      <span className="text-[#a1a1aa] animate-pulse">Running telemetry scan...</span>
                    ) : validationResult?.available ? (
                      <span className="identity-validation-copy-success">✓ Identity handle is available inside Doer system</span>
                    ) : (
                      <span className="identity-validation-copy-error">✗ {validationResult?.reason || 'Handle unavailable'}</span>
                    )}
                  </div>
                )}
              </div>

              {/* Handle suggestions block */}
              <div className="suggest-box">
                <span className="suggest-box-title">Orb Suggested Handles</span>
                <div className="suggest-grid">
                  {suggestions.map((suggestion, i) => (
                    <motion.button
                      key={i}
                      whileTap={{ scale: 0.95 }}
                      onClick={() => setHandle(suggestion)}
                      className="suggest-chip"
                    >
                      @{suggestion}
                    </motion.button>
                  ))}
                </div>
              </div>

              <button
                disabled={!handle || isValidating || !validationResult?.available}
                onClick={startEstablishing}
                className="onboarding-btn"
              >
                Calibrate Presence
                <svg viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4">
                  <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.857-9.809a.75.75 0 00-1.214-.882l-3.483 4.79-1.88-1.88a.75.75 0 10-1.06 1.061l2.5 2.5a.75.75 0 001.137-.089l4-5.5z" clipRule="evenodd" />
                </svg>
              </button>
            </motion.div>
          )}

          {/* STAGE 5: Establishing Identity (Full-screen Loading Bar) */}
          {stage === 5 && (
            <motion.div
              key="stage5"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              className="onboarding-card border-[#ff2d55]/30 shadow-[0_0_50px_rgba(255,45,85,0.15)]"
            >
              <div className="onboarding-card-head">
                <span className="mono-kicker text-[#ff2d55] animate-pulse">Initializing Core Shell</span>
                <h2>Establishing Universe Presence</h2>
                <p>Orb is welding your new social presence layer onto the Doer grid. Please hold your telemetry link.</p>
              </div>

              <div className="progress-loader-wrap">
                <div className="progress-track">
                  <div className="progress-fill" style={{ width: `${progress}%` }} />
                </div>
                
                <div className="progress-label-row">
                  <span className="font-mono text-xs truncate max-w-[280px]">{progressLog}</span>
                  <span className="font-mono text-xs">{Math.floor(progress)}%</span>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
