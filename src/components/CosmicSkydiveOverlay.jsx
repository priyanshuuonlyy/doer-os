import { useEffect, useRef, useState } from 'react';
import {
  Hand,
  Lightbulb,
  Mic,
  MicOff,
  Send,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { emitCosmicPulse, getCosmicBus, updateCosmicVoice } from '../services/cosmicNeuralBus.js';
import { DOER_VOICE_PROFILES, getDoerVoiceProfile } from '../services/doerVoiceProfiles.js';
import '../cosmicSkydive.css';

const WARP_SECTORS = [
  { id: 'chat', label: 'Chat' },
  { id: 'research', label: 'Research' },
  { id: 'media', label: 'Media' },
  { id: 'zen', label: 'Zen' },
  { id: 'gesture', label: 'Gesture Lab' },
  { id: 'mars', label: 'ARES-4 Mars' },
];

const BRAINSTORM_STARTERS = [
  'Pitch 3 bold ideas for Doer OS in 2027',
  'Find the biggest blind spot in my project',
  'Flip our assumption on AI study workspaces',
];

function hexToRgbTuple(hex = '#38bdf8') {
  const clean = `${hex}`.replace('#', '');
  if (clean.length !== 6) return '56, 189, 248';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `${r}, ${g}, ${b}`;
}

/**
 * Unified "Doer" Live Voice + Cosmic Skydive + Brainstorm Holographic HUD.
 * Replaces separate LiveVoice / Skydive overlays with one sleek tactical command core,
 * 6 selectable Qwen3-TTS voice personas (with tuned browser voice fallback),
 * hand-gesture tracking, and rapid Brainstorm mode.
 */
function CosmicSkydiveOverlay({
  open = false,
  onClose,
  isListening = false,
  voicePhase = 'idle',
  audioLevel = 0,
  interimTranscript = '',
  finalTranscript = '',
  lastAssistantReply = '',
  lastProvider = '',
  errorMsg = null,
  voiceProfileId = 'doer-core',
  onSelectVoiceProfile,
  brainstormMode = false,
  onToggleBrainstormMode,
  ttsStatus = { qwenConfigured: false, endpointMode: 'browser-fallback' },
  lastTtsEngine = 'browser',
  onToggleListening,
  onInterruptSpeech,
  onSubmitText,
  gestureControlEnabled = false,
  gestureControlStatus = { state: 'off' },
  onToggleGestureControl,
  activeSector = 'chat',
  onWarpSector,
}) {
  const [promptInput, setPromptInput] = useState('');
  const canvasRef = useRef(null);
  const phaseRef = useRef(voicePhase);
  const levelRef = useRef(audioLevel);
  const activeProfile = getDoerVoiceProfile(voiceProfileId);
  const profileRef = useRef(activeProfile);
  const brainstormRef = useRef(brainstormMode);

  phaseRef.current = voicePhase;
  levelRef.current = audioLevel;
  profileRef.current = activeProfile;
  brainstormRef.current = brainstormMode;

  useEffect(() => {
    updateCosmicVoice({ skydiveOpen: Boolean(open) });
    if (open) {
      emitCosmicPulse({ color: profileRef.current.accentRgb, kind: 'skydive-open' });
    }
    return () => {
      updateCosmicVoice({ skydiveOpen: false });
    };
  }, [open]);

  useEffect(() => {
    if (!open || typeof window === 'undefined') {
      return undefined;
    }
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        onClose?.();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open || typeof window === 'undefined') {
      return undefined;
    }
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const cssSize = 340;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(cssSize * dpr);
    canvas.height = Math.round(cssSize * dpr);

    let rafId = 0;
    let smoothLevel = 0;
    let handOffsetX = 0;
    let handOffsetY = 0;
    const startTs = performance.now();

    const drawHudCore = (now) => {
      const t = (now - startTs) / 1000;
      const phase = phaseRef.current;
      const prof = profileRef.current;
      const accentRgb = brainstormRef.current ? '245, 158, 11' : prof.accentRgb || hexToRgbTuple(prof.accentHex);

      const targetLevel = Math.min(1, Math.max(0, (levelRef.current || 0) / 100));
      smoothLevel += (targetLevel - smoothLevel) * 0.18;

      const bus = getCosmicBus();
      const handLive = Boolean(bus.hand.active && Date.now() - bus.hand.updatedAt < 600);
      handOffsetX += ((handLive ? bus.hand.normX * 14 : 0) - handOffsetX) * 0.14;
      handOffsetY += ((handLive ? bus.hand.normY * 14 : 0) - handOffsetY) * 0.14;

      const cx = cssSize * 0.5 + handOffsetX;
      const cy = cssSize * 0.5 + handOffsetY;
      const pulseScale =
        phase === 'speaking'
          ? 1 + smoothLevel * 0.13 + Math.sin(t * 5.8) * 0.025
          : phase === 'listening'
            ? 1 + smoothLevel * 0.12 + Math.sin(t * 3.4) * 0.015
            : phase === 'thinking'
              ? 0.98 + Math.sin(t * 4.8) * 0.02
              : 1 + Math.sin(t * 1.9) * 0.014;
      const coreR = 68 * pulseScale;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cssSize, cssSize);

      // Outer atmospheric reactor halo
      const haloR = coreR * (2.2 + smoothLevel * 0.45);
      const halo = ctx.createRadialGradient(cx, cy, coreR * 0.4, cx, cy, haloR);
      halo.addColorStop(0, `rgba(${accentRgb}, ${0.32 + smoothLevel * 0.24})`);
      halo.addColorStop(0.5, `rgba(${accentRgb}, ${0.10 + smoothLevel * 0.08})`);
      halo.addColorStop(1, `rgba(${accentRgb}, 0)`);
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, cy, haloR, 0, Math.PI * 2);
      ctx.fill();

      // Ring 1: Outer segmented compass degree ring
      const outerR = 148;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(t * (phase === 'thinking' ? 0.45 : 0.1));
      for (let i = 0; i < 60; i += 1) {
        const a = (i / 60) * Math.PI * 2;
        const major = i % 5 === 0;
        const r0 = outerR - (major ? 10 : 5);
        const r1 = outerR;
        ctx.strokeStyle = major
          ? `rgba(${accentRgb}, ${0.42 + smoothLevel * 0.35})`
          : `rgba(${accentRgb}, 0.16)`;
        ctx.lineWidth = major ? 1.5 : 0.9;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
        ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
        ctx.stroke();
      }
      ctx.restore();

      // Ring 2: Counter-rotating tactical dashed telemetry arcs
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-t * (phase === 'speaking' ? 0.8 : phase === 'thinking' ? 1.4 : 0.22));
      ctx.strokeStyle = `rgba(${accentRgb}, ${0.58 + smoothLevel * 0.3})`;
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      for (let s = 0; s < 3; s += 1) {
        const startA = (s * Math.PI * 2) / 3;
        ctx.beginPath();
        ctx.arc(0, 0, 124, startA, startA + 1.05);
        ctx.stroke();
      }
      ctx.restore();

      // Ring 3: Live 36-bar circular voice waveform iris
      ctx.save();
      ctx.translate(cx, cy);
      const barCount = 36;
      const irisR = 96;
      for (let i = 0; i < barCount; i += 1) {
        const a = (i / barCount) * Math.PI * 2 + t * 0.18;
        const wave =
          phase === 'speaking' || phase === 'listening'
            ? (0.28 + 0.72 * Math.abs(Math.sin(t * 6.5 + i * 0.55))) * (0.3 + smoothLevel * 0.95)
            : phase === 'thinking'
              ? 0.22 + 0.35 * (0.5 + 0.5 * Math.sin(t * 5 - i * 0.42))
              : 0.12 + 0.08 * (0.5 + 0.5 * Math.sin(t * 2 + i * 0.4));
        const len = 4 + wave * 20;
        ctx.strokeStyle = `rgba(${accentRgb}, ${0.38 + wave * 0.6})`;
        ctx.lineWidth = 2.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * irisR, Math.sin(a) * irisR);
        ctx.lineTo(Math.cos(a) * (irisR + len), Math.sin(a) * (irisR + len));
        ctx.stroke();
      }
      ctx.restore();

      // Central plasma reactor core sphere
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, coreR, 0, Math.PI * 2);
      ctx.clip();

      const innerGrad = ctx.createRadialGradient(
        cx - coreR * 0.22,
        cy - coreR * 0.24,
        coreR * 0.08,
        cx,
        cy,
        coreR,
      );
      innerGrad.addColorStop(0, '#ffffff');
      innerGrad.addColorStop(0.28, `rgba(${accentRgb}, 0.92)`);
      innerGrad.addColorStop(0.72, `rgba(${accentRgb}, 0.45)`);
      innerGrad.addColorStop(1, 'rgba(6, 12, 26, 0.94)');
      ctx.fillStyle = innerGrad;
      ctx.fillRect(cx - coreR, cy - coreR, coreR * 2, coreR * 2);

      // Orbiting bright filaments inside the core
      const speed = phase === 'thinking' ? 2.8 : phase === 'speaking' ? 2.1 : 0.9;
      for (let k = 0; k < 3; k += 1) {
        const ang = t * (0.7 + k * 0.25) * speed + k * 2.1;
        const px = cx + Math.cos(ang) * coreR * 0.36;
        const py = cy + Math.sin(ang * 1.2) * coreR * 0.34;
        const g = ctx.createRadialGradient(px, py, 0, px, py, coreR * 0.56);
        g.addColorStop(0, 'rgba(255, 255, 255, 0.52)');
        g.addColorStop(1, `rgba(${accentRgb}, 0)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(px, py, coreR * 0.56, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Core rim ring + subtle "DOER" center mark
      ctx.strokeStyle = `rgba(${accentRgb}, 0.9)`;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(cx, cy, coreR, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
      ctx.font = '700 13px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = `rgba(${accentRgb}, 0.95)`;
      ctx.shadowBlur = 12;
      ctx.fillText('DOER', cx, cy);
      ctx.shadowBlur = 0;

      rafId = window.requestAnimationFrame(drawHudCore);
    };

    rafId = window.requestAnimationFrame(drawHudCore);
    return () => window.cancelAnimationFrame(rafId);
  }, [open]);

  if (!open) return null;

  const handleOrbClick = () => {
    emitCosmicPulse({ color: activeProfile.accentRgb, kind: 'orb-tap' });
    if (voicePhase === 'speaking') {
      onInterruptSpeech?.();
    } else {
      onToggleListening?.();
    }
  };

  const handleTextSubmit = async (event) => {
    event.preventDefault();
    const trimmed = promptInput.trim();
    if (!trimmed) return;
    setPromptInput('');
    emitCosmicPulse({ color: activeProfile.accentRgb, kind: 'skydive-text' });
    await onSubmitText?.(trimmed);
  };

  const engineLabel =
    lastTtsEngine === 'qwen3-tts' || ttsStatus?.qwenConfigured
      ? 'QWEN3-TTS · LIVE'
      : 'BROWSER VOICE · QWEN3-TTS READY';

  const phaseLabel =
    voicePhase === 'listening'
      ? `${activeProfile.fullName.toUpperCase()} · LISTENING`
      : voicePhase === 'thinking'
        ? `${brainstormMode ? 'BRAINSTORMING' : 'COMPUTING'}${lastProvider ? ` · ${lastProvider.toUpperCase()}` : ''}`
        : voicePhase === 'speaking'
          ? `${activeProfile.fullName.toUpperCase()} · SPEAKING`
          : brainstormMode
            ? 'BRAINSTORM MODE · SPEAK OR PICK A PROMPT'
            : `${activeProfile.fullName.toUpperCase()} · TAP OR PINCH TO SPEAK`;

  const gestureActiveLabel = gestureControlEnabled
    ? gestureControlStatus?.mode && gestureControlStatus.mode !== 'no-hand'
      ? `GESTURE · ${gestureControlStatus.mode.toUpperCase()}`
      : 'GESTURE · LIVE'
    : 'GESTURE · OFF';

  const effectiveHex = brainstormMode ? '#f59e0b' : activeProfile.accentHex;
  const effectiveRgb = brainstormMode ? '245, 158, 11' : activeProfile.accentRgb;

  return (
    <div
      aria-label="Doer Live Command & Skydive"
      aria-modal="true"
      className="cosmic-skydive-overlay"
      role="dialog"
      style={{
        '--doer-voice-hex': effectiveHex,
        '--doer-voice-rgb': effectiveRgb,
      }}
    >
      {/* Unified Doer Telemetry Top Bar */}
      <div className="cosmic-skydive-topbar">
        <div className="cosmic-skydive-brand">
          <span className="cosmic-skydive-pulse-dot" />
          <span>DOER · Live Neural Command</span>
        </div>

        <div className="cosmic-skydive-nodes">
          <span className={`cosmic-node-pill ${ttsStatus?.qwenConfigured ? 'is-live' : ''}`.trim()}>
            <Volume2 size={11} /> {engineLabel}
          </span>
          <span className={`cosmic-node-pill ${brainstormMode ? 'is-brainstorm-live' : ''}`.trim()}>
            <Lightbulb size={11} /> {brainstormMode ? 'BRAINSTORM ON' : 'TACTICAL MODE'}
          </span>
          <span className={`cosmic-node-pill ${gestureControlEnabled ? 'is-gesture-live' : ''}`.trim()}>
            {gestureActiveLabel}
          </span>
          <span className="cosmic-node-pill is-live">
            SECTOR · {`${activeSector}`.toUpperCase()}
          </span>
        </div>

        <button
          aria-label="Exit Doer Live"
          className="cosmic-skydive-exit-btn"
          onClick={onClose}
          type="button"
        >
          <X size={14} />
          <span>Exit</span>
        </button>
      </div>

      {/* Central Arc-Reactor Holographic Doer Core */}
      <div className="cosmic-skydive-stage">
        <button
          aria-label={voicePhase === 'speaking' ? 'Interrupt Doer voice' : 'Toggle Doer live voice'}
          className="cosmic-sky-orb-btn"
          onClick={handleOrbClick}
          type="button"
        >
          <canvas className="cosmic-sky-orb-canvas" ref={canvasRef} />
        </button>

        <div className="cosmic-skydive-phase-pill">
          <Sparkles size={13} />
          <span>{phaseLabel}</span>
        </div>

        {/* Doer Voice Switcher Strip (Qwen3-TTS personas) */}
        <div className="doer-voice-switcher" role="group" aria-label="Select Doer voice persona">
          {DOER_VOICE_PROFILES.map((prof) => {
            const active = prof.id === activeProfile.id;
            return (
              <button
                key={prof.id}
                aria-pressed={active}
                className={`doer-voice-chip ${active ? 'is-active' : ''}`.trim()}
                onClick={() => onSelectVoiceProfile?.(prof.id)}
                style={{ '--chip-rgb': prof.accentRgb, '--chip-hex': prof.accentHex }}
                title={`${prof.fullName} (${prof.role}) · Qwen3-TTS: ${prof.qwenVoice} — ${prof.tagline}`}
                type="button"
              >
                <span className="doer-voice-chip-dot" />
                <span>{prof.label}</span>
              </button>
            );
          })}
        </div>

        {/* Brainstorm Starter Prompts when Brainstorm Mode is active */}
        {brainstormMode ? (
          <div className="doer-brainstorm-starters">
            {BRAINSTORM_STARTERS.map((starter) => (
              <button
                key={starter}
                className="doer-brainstorm-chip"
                onClick={() => onSubmitText?.(starter)}
                type="button"
              >
                <Lightbulb size={11} />
                <span>{starter}</span>
              </button>
            ))}
          </div>
        ) : null}

        {(interimTranscript || finalTranscript || lastAssistantReply || errorMsg) && (
          <div className="cosmic-skydive-captions" aria-live="polite">
            {errorMsg ? <div className="cosmic-caption-error">{errorMsg}</div> : null}
            {interimTranscript || finalTranscript ? (
              <div className="cosmic-caption-user">
                “{interimTranscript || finalTranscript}”
              </div>
            ) : null}
            {lastAssistantReply ? (
              <div className="cosmic-caption-assistant">{lastAssistantReply}</div>
            ) : null}
          </div>
        )}
      </div>

      {/* Bottom Command & Sector Warp Dock */}
      <div className="cosmic-skydive-dock">
        <div className="cosmic-skydive-dock-row">
          <div className="cosmic-skydive-actions">
            <button
              className={`cosmic-skydive-pill-btn ${isListening ? 'is-sky-active' : ''}`.trim()}
              onClick={onToggleListening}
              type="button"
            >
              {isListening ? <Mic size={14} /> : <MicOff size={14} />}
              <span>{isListening ? 'Doer Listening' : 'Speak to Doer'}</span>
            </button>

            <button
              aria-pressed={brainstormMode}
              className={`cosmic-skydive-pill-btn ${brainstormMode ? 'is-brainstorm-active' : ''}`.trim()}
              onClick={onToggleBrainstormMode}
              type="button"
            >
              <Lightbulb size={14} />
              <span>{brainstormMode ? 'Brainstorm On' : 'Brainstorm'}</span>
            </button>

            {voicePhase === 'speaking' ? (
              <button
                className="cosmic-skydive-pill-btn is-sky-active"
                onClick={onInterruptSpeech}
                type="button"
              >
                <VolumeX size={14} />
                <span>Interrupt</span>
              </button>
            ) : null}

            <button
              className={`cosmic-skydive-pill-btn ${gestureControlEnabled ? 'is-gesture-active' : ''}`.trim()}
              onClick={onToggleGestureControl}
              type="button"
            >
              <Hand size={14} />
              <span>{gestureControlEnabled ? 'Hand Live' : 'Hand Control'}</span>
            </button>
          </div>

          <div className="cosmic-skydive-warps" aria-label="Warp to sector">
            {WARP_SECTORS.map((sector) => (
              <button
                key={sector.id}
                className={`cosmic-warp-chip ${activeSector === sector.id ? 'is-current' : ''}`.trim()}
                onClick={() => {
                  emitCosmicPulse({ color: activeProfile.accentRgb, kind: 'skydive-warp' });
                  onWarpSector?.(sector.id);
                }}
                type="button"
              >
                {sector.label}
              </button>
            ))}
          </div>
        </div>

        <form className="cosmic-skydive-ask-form" onSubmit={handleTextSubmit}>
          <input
            aria-label="Talk or brainstorm with Doer"
            className="cosmic-skydive-ask-input"
            onChange={(e) => setPromptInput(e.target.value)}
            placeholder={
              brainstormMode
                ? 'Pitch a topic for Doer to brainstorm 3 bold angles + 1 twist…'
                : `Speak or type to ${activeProfile.fullName} (e.g. "Warp to media", "Brainstorm ideas")…`
            }
            type="text"
            value={promptInput}
          />
          <button className="cosmic-skydive-pill-btn is-sky-active" type="submit">
            <Send size={13} />
            <span>{brainstormMode ? 'Ideate' : 'Send'}</span>
          </button>
        </form>

        <div className="cosmic-skydive-legend">
          {activeProfile.fullName} ({activeProfile.role} · Qwen3-TTS {activeProfile.qwenVoice}) · Tap/Pinch Core to Talk or Interrupt · Swipe Palm to Warp · Esc to Exit
        </div>
      </div>
    </div>
  );
}

export default CosmicSkydiveOverlay;
