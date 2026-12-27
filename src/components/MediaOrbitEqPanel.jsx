/**
 * Doer OS - Spatial 7-Band Equalizer Panel (Frosted Glass Popover)
 * Real-time WebAudio BiquadFilter + stereo Haas/convolver room ambience for
 * Synth & MP3 streams (with honest indicator when YouTube iframe bypasses DSP).
 */

import React, { useEffect, useRef } from 'react';
import { RotateCcw, SlidersHorizontal, Sparkles, X } from 'lucide-react';
import { useBackgroundAudio } from './BackgroundAudioProvider.jsx';
import { DEFAULT_EQ_STATE, EQ_BANDS, EQ_PRESETS } from '../services/spatialEqEngine.js';

const ORANGE = '#FF5A00';

export default function MediaOrbitEqPanel({ isOpen, onClose, anchorStyle }) {
  const panelRef = useRef(null);
  const audio = useBackgroundAudio() || {};
  const eqState = audio.eqState || DEFAULT_EQ_STATE;
  const isYouTube = audio.activeSource === 'youtube';

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    const onPointerDown = (e) => {
      if (panelRef.current && !panelRef.current.contains(e.target)) {
        if (e.target.closest?.('[data-eq-toggle="true"]')) return;
        onClose?.();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('pointerdown', onPointerDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const gains = Array.isArray(eqState.gains) ? eqState.gains : DEFAULT_EQ_STATE.gains;
  const depth = Number.isFinite(Number(eqState.spatialDepth)) ? Number(eqState.spatialDepth) : 52;
  const enabled = Boolean(eqState.enabled);

  return (
    <div
      ref={panelRef}
      role="dialog"
      aria-label="Spatial Audio Equalizer"
      style={{
        position: 'fixed',
        top: 68,
        right: 24,
        width: 'min(368px, calc(100vw - 24px))',
        borderRadius: 20,
        padding: 16,
        zIndex: 140,
        background: 'rgba(6, 8, 16, 0.91)',
        backdropFilter: 'blur(28px) saturate(160%)',
        WebkitBackdropFilter: 'blur(28px) saturate(160%)',
        border: '1px solid rgba(255, 255, 255, 0.14)',
        boxShadow: '0 22px 58px rgba(0, 0, 0, 0.62), inset 0 1px 0 rgba(255, 255, 255, 0.08)',
        color: '#F8FAFC',
        display: 'flex',
        flexDirection: 'column',
        gap: 14,
        boxSizing: 'border-box',
        ...anchorStyle,
      }}
    >
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
          <span
            style={{
              width: 28,
              height: 28,
              borderRadius: 10,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: enabled ? 'rgba(255, 90, 0, 0.18)' : 'rgba(255, 255, 255, 0.06)',
              border: enabled ? `1px solid rgba(255, 90, 0, 0.55)` : '1px solid rgba(255, 255, 255, 0.1)',
              color: enabled ? ORANGE : '#94A3B8',
              flexShrink: 0,
            }}
          >
            <SlidersHorizontal size={14} />
          </span>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 13, fontWeight: 700, lineHeight: 1.2 }}>Spatial Audio EQ</div>
            <div style={{ fontSize: 10.5, color: isYouTube ? '#FBBF24' : '#7CF3D7', lineHeight: 1.25 }}>
              {isYouTube ? 'Saved for WebAudio · YT bypasses DSP' : 'Live 7-Band DSP · Wide 3D Stage'}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
          <button
            type="button"
            onClick={() => audio.resetEq?.()}
            title="Reset EQ"
            aria-label="Reset equalizer"
            style={{
              width: 26,
              height: 26,
              borderRadius: 8,
              border: '1px solid rgba(255, 255, 255, 0.1)',
              background: 'rgba(255, 255, 255, 0.05)',
              color: '#CBD5E1',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <RotateCcw size={12} />
          </button>
          <button
            type="button"
            role="switch"
            aria-checked={enabled}
            onClick={() => audio.toggleEqEnabled?.()}
            style={{
              padding: '4px 10px',
              borderRadius: 9999,
              fontSize: 10.5,
              fontWeight: 700,
              cursor: 'pointer',
              border: enabled ? `1px solid ${ORANGE}` : '1px solid rgba(255, 255, 255, 0.14)',
              background: enabled ? ORANGE : 'rgba(255, 255, 255, 0.05)',
              color: '#FFFFFF',
            }}
          >
            {enabled ? 'ON' : 'OFF'}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close equalizer"
            style={{
              width: 26,
              height: 26,
              borderRadius: 8,
              border: '1px solid rgba(255, 255, 255, 0.1)',
              background: 'rgba(255, 255, 255, 0.05)',
              color: '#CBD5E1',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <X size={13} />
          </button>
        </div>
      </div>

      {/* Presets */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
        {EQ_PRESETS.map((preset) => {
          const active = eqState.preset === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => audio.applyEqPreset?.(preset.id)}
              style={{
                padding: '4px 10px',
                borderRadius: 9999,
                fontSize: 11,
                fontWeight: 600,
                cursor: 'pointer',
                border: active
                  ? '1px solid rgba(255, 130, 62, 0.7)'
                  : '1px solid rgba(255, 255, 255, 0.1)',
                background: active ? 'rgba(255, 90, 0, 0.2)' : 'rgba(255, 255, 255, 0.04)',
                color: active ? '#FFE4D4' : 'rgba(226, 232, 240, 0.76)',
                boxShadow: active ? '0 0 12px rgba(255, 90, 0, 0.24)' : 'none',
              }}
            >
              {preset.label}
            </button>
          );
        })}
      </div>

      {/* 7-Band Vertical Sliders */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
          gap: 6,
          padding: '10px 6px 8px',
          borderRadius: 14,
          background: 'rgba(255, 255, 255, 0.03)',
          border: '1px solid rgba(255, 255, 255, 0.07)',
          opacity: enabled ? 1 : 0.45,
          transition: 'opacity 180ms ease',
        }}
      >
        {EQ_BANDS.map((band, idx) => {
          const val = Number(gains[idx] ?? 0);
          const pct = ((val + 12) / 24) * 100;
          return (
            <div
              key={band.id}
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 6,
                minWidth: 0,
              }}
            >
              <span
                style={{
                  fontSize: 9.5,
                  fontVariantNumeric: 'tabular-nums',
                  color: Math.abs(val) >= 0.5 ? '#FFBA94' : 'rgba(148, 163, 184, 0.75)',
                }}
              >
                {val > 0 ? `+${val}` : val}
              </span>

              <div
                style={{
                  position: 'relative',
                  width: 24,
                  height: 112,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {/* Track */}
                <div
                  style={{
                    position: 'absolute',
                    width: 4,
                    height: '100%',
                    borderRadius: 9999,
                    background: 'rgba(255, 255, 255, 0.12)',
                    overflow: 'hidden',
                    pointerEvents: 'none',
                  }}
                >
                  <div
                    style={{
                      position: 'absolute',
                      left: 0,
                      right: 0,
                      bottom: 0,
                      height: `${pct}%`,
                      background: `linear-gradient(180deg, #FF9456 0%, ${ORANGE} 100%)`,
                      boxShadow: '0 0 8px rgba(255, 90, 0, 0.55)',
                    }}
                  />
                </div>
                <input
                  type="range"
                  min={-12}
                  max={12}
                  step={0.5}
                  value={val}
                  aria-label={`${band.label} Hz gain`}
                  onChange={(e) => audio.setEqBand?.(idx, Number(e.target.value))}
                  style={{
                    width: 112,
                    height: 24,
                    margin: 0,
                    transform: 'rotate(-90deg)',
                    opacity: 0,
                    cursor: 'pointer',
                  }}
                />
                {/* Thumb indicator */}
                <div
                  style={{
                    position: 'absolute',
                    bottom: `calc(${pct}% - 6px)`,
                    width: 12,
                    height: 12,
                    borderRadius: '50%',
                    background: '#FFFFFF',
                    border: `2px solid ${ORANGE}`,
                    boxShadow: '0 0 10px rgba(255, 90, 0, 0.65)',
                    pointerEvents: 'none',
                  }}
                />
              </div>

              <span style={{ fontSize: 10, fontWeight: 600, color: 'rgba(203, 213, 225, 0.78)' }}>
                {band.label}
              </span>
            </div>
          );
        })}
      </div>

      {/* 3D Spatial Surround Width / Room Immersion Slider */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 11.5 }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontWeight: 600, color: '#E2E8F0' }}>
            <Sparkles size={12} color={ORANGE} />
            3D Spatial Surround (Atmos-Inspired)
          </span>
          <span style={{ fontVariantNumeric: 'tabular-nums', color: '#FFBA94', fontWeight: 600 }}>
            {depth}%
          </span>
        </div>
        <div style={{ position: 'relative', height: 14, display: 'flex', alignItems: 'center' }}>
          <div
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              height: 4,
              borderRadius: 9999,
              background: 'rgba(255, 255, 255, 0.14)',
              overflow: 'hidden',
              pointerEvents: 'none',
            }}
          >
            <div
              style={{
                width: `${depth}%`,
                height: '100%',
                background: `linear-gradient(90deg, ${ORANGE}, #FF9456)`,
                boxShadow: '0 0 10px rgba(255, 90, 0, 0.55)',
              }}
            />
          </div>
          <input
            type="range"
            min={0}
            max={100}
            value={depth}
            aria-label="3D spatial surround width"
            onChange={(e) => audio.setEqSpatialDepth?.(Number(e.target.value))}
            style={{ position: 'relative', width: '100%', height: 14, margin: 0, opacity: 0, cursor: 'pointer' }}
          />
        </div>
      </div>

      {isYouTube ? (
        <p style={{ margin: 0, fontSize: 10.5, lineHeight: 1.35, color: 'rgba(251, 191, 36, 0.85)' }}>
          Note: Browsers block WebAudio DSP on cross-origin YouTube iframes. Switch to a Synth or MP3 track for live 7-band EQ + 3D spatialization.
        </p>
      ) : null}
    </div>
  );
}
