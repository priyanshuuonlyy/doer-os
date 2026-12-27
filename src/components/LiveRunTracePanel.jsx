import { useEffect, useState } from 'react';
import { Activity, CheckCircle2, ExternalLink, Loader2, Search, Sparkles, Telescope } from 'lucide-react';
import { subscribeDoerLive } from '../services/doerLiveBus.js';

/**
 * Transparent glassmorphic live trace panel inside Run (and embeddable anywhere).
 * Shows exactly what Doer is searching, which free APIs responded, and live NASA/research sync.
 */
export default function LiveRunTracePanel({ compact = false }) {
  const [live, setLive] = useState({
    activeQuery: '',
    spaceTopic: '',
    isSearching: false,
    runEvents: [],
    researchResults: [],
    sourceBreakdown: {},
    nasaImages: [],
  });

  useEffect(() => subscribeDoerLive(setLive), []);

  const events = compact ? live.runEvents.slice(0, 5) : live.runEvents.slice(0, 20);
  const sources = Object.entries(live.sourceBreakdown || {});

  return (
    <div
      style={{
        background: 'rgba(6, 11, 22, 0.34)',
        backdropFilter: 'blur(16px)',
        WebkitBackdropFilter: 'blur(16px)',
        border: '1px solid rgba(124, 243, 215, 0.16)',
        borderRadius: 16,
        padding: compact ? '12px 14px' : '18px 20px',
        color: '#eef2f7',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          marginBottom: 10,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {live.isSearching ? (
            <Loader2 size={14} color="#7cf3d7" style={{ animation: 'spin 1s linear infinite' }} />
          ) : (
            <Activity size={14} color="#7cf3d7" />
          )}
          <span style={{ fontSize: 12, fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase', color: '#7cf3d7' }}>
            Live Execution Trace
          </span>
        </div>

        {live.activeQuery ? (
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              fontSize: 11,
              padding: '3px 9px',
              borderRadius: 999,
              background: 'rgba(255,255,255,0.06)',
              border: '1px solid rgba(255,255,255,0.12)',
              color: 'rgba(238,242,247,0.88)',
            }}
          >
            <Search size={11} />
            {live.activeQuery.slice(0, 48)}{live.activeQuery.length > 48 ? '…' : ''}
          </span>
        ) : null}
      </div>

      {sources.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
          {sources.map(([name, count]) => (
            <span
              key={name}
              style={{
                fontSize: 11,
                padding: '2px 8px',
                borderRadius: 999,
                background: 'rgba(0, 229, 170, 0.1)',
                border: '1px solid rgba(0, 229, 170, 0.25)',
                color: '#7cf3d7',
              }}
            >
              {name}: {count}
            </span>
          ))}
          {live.spaceTopic ? (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                fontSize: 11,
                padding: '2px 8px',
                borderRadius: 999,
                background: 'rgba(112, 161, 255, 0.14)',
                border: '1px solid rgba(112, 161, 255, 0.32)',
                color: '#a8c7ff',
              }}
            >
              <Telescope size={11} />
              ZenSpace NASA: {live.spaceTopic}
            </span>
          ) : null}
        </div>
      )}

      {events.length === 0 ? (
        <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.58)' }}>
          Start chatting or researching — live routing, RAG memory lookups, NASA imagery, and free academic API calls will stream here transparently.
        </div>
      ) : (
        <div style={{ display: 'grid', gap: 7, maxHeight: compact ? 180 : 340, overflowY: 'auto' }}>
          {events.map((ev) => (
            <div
              key={ev.id}
              style={{
                display: 'grid',
                gridTemplateColumns: 'auto 1fr auto',
                alignItems: 'center',
                gap: 10,
                fontSize: 12,
                padding: '7px 10px',
                borderRadius: 10,
                background: 'rgba(255, 255, 255, 0.03)',
                border: '1px solid rgba(255, 255, 255, 0.06)',
              }}
            >
              {ev.status === 'running' ? (
                <Loader2 size={13} color="#ffd166" style={{ animation: 'spin 1s linear infinite' }} />
              ) : ev.status === 'cached' ? (
                <Sparkles size={13} color="#c084fc" />
              ) : (
                <CheckCircle2 size={13} color="#00e5aa" />
              )}
              <div style={{ minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <strong style={{ color: '#f8fafc', fontSize: 11.5 }}>{ev.stage}</strong>
                  <span style={{ color: '#7cf3d7', fontSize: 11 }}>· {ev.source}</span>
                </div>
                {ev.detail ? (
                  <div style={{ color: 'rgba(255,255,255,0.68)', fontSize: 11, marginTop: 2, overflowWrap: 'anywhere' }}>
                    {ev.detail}
                  </div>
                ) : null}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                {ev.count !== null && ev.count !== undefined ? (
                  <span style={{ fontSize: 10.5, color: 'rgba(255,255,255,0.62)' }}>{ev.count} hits</span>
                ) : null}
                {ev.url ? (
                  <a href={ev.url} target="_blank" rel="noopener noreferrer" style={{ color: '#7cf3d7' }} title="Open source">
                    <ExternalLink size={12} />
                  </a>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
