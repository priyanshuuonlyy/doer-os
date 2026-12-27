import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  Brain,
  CheckCircle2,
  Cpu,
  Database,
  Download,
  ExternalLink,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Upload,
  Zap,
} from 'lucide-react';
import {
  buildChatMlTrainingJsonl,
  buildLocalFeedbackJsonl,
  fetchAdminHealthMetrics,
  importNotebookModelConfig,
} from '../services/feedbackTelemetry.js';

function formatTimestamp(ts) {
  if (!ts) return 'Not yet recorded';
  try {
    return new Date(ts).toLocaleString();
  } catch {
    return `${ts}`;
  }
}

function formatNumber(n) {
  const num = Number(n || 0);
  return num.toLocaleString();
}

export default function AdminHealthPanel({ onBack }) {
  const [metrics, setMetrics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [bridgeNotice, setBridgeNotice] = useState('');
  const [apiTestStatus, setApiTestStatus] = useState(null);
  const [testingApis, setTestingApis] = useState(false);
  const fileInputRef = useRef(null);

  const handleTestLiveApis = useCallback(async () => {
    setTestingApis(true);
    setApiTestStatus(null);
    const checks = await Promise.allSettled([
      fetch('https://images-api.nasa.gov/search?q=mars&media_type=image&page_size=1')
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
        .then((d) => ({ name: 'NASA Images', ok: true, detail: d?.collection?.items?.[0]?.data?.[0]?.title || 'OK' })),
      fetch('https://api.openalex.org/works?search=neuroscience&per-page=1')
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
        .then((d) => ({ name: 'OpenAlex', ok: true, detail: (d?.results?.[0]?.title || 'OK').slice(0, 60) })),
      fetch('https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=vagus+nerve&format=json&pageSize=1')
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
        .then((d) => ({ name: 'Europe PMC', ok: true, detail: (d?.resultList?.result?.[0]?.title || 'OK').slice(0, 60) })),
      fetch('https://api.spaceflightnewsapi.net/v4/articles/?limit=1')
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
        .then((d) => ({ name: 'Spaceflight News', ok: true, detail: (d?.results?.[0]?.title || 'OK').slice(0, 60) })),
    ]);
    const results = checks.map((c, idx) =>
      c.status === 'fulfilled'
        ? c.value
        : { name: ['NASA Images', 'OpenAlex', 'Europe PMC', 'Spaceflight News'][idx], ok: false, detail: c.reason?.message || 'Failed' },
    );
    setApiTestStatus(results);
    setTestingApis(false);
  }, []);

  const loadMetrics = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const snapshot = await fetchAdminHealthMetrics();
      setMetrics(snapshot);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadMetrics(false);
  }, [loadMetrics]);

  const handleDownloadJsonl = useCallback(() => {
    const content = buildLocalFeedbackJsonl();
    if (!content) return;
    const blob = new Blob([content], { type: 'application/x-ndjson;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'doer_local_feedback_logs.jsonl';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }, []);

  const handleDownloadChatMl = useCallback(() => {
    const { count, jsonl } = buildChatMlTrainingJsonl();
    if (!jsonl) {
      setBridgeNotice('No positively rated interactions or corrections buffered yet. Give Thumbs Up or submit a correction in Chat first.');
      return;
    }
    const blob = new Blob([jsonl], { type: 'application/x-ndjson;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'doer_lora_chatml.jsonl';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setBridgeNotice(`Exported ${count} clean ChatML sample(s) to doer_lora_chatml.jsonl — upload to Doer_AI_Hub/datasets/ or Step 4 in Colab.`);
  }, []);

  const handleNotebookConfigUpload = useCallback(async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await importNotebookModelConfig(parsed);
      if (!res.ok) {
        setBridgeNotice(`Import failed: ${res.error}`);
      } else {
        setBridgeNotice(`Synced adapter "${res.config.activeAdapter}"${res.backendSynced ? ' to backend + browser' : ' to browser'}.`);
        await loadMetrics(true);
      }
    } catch (err) {
      setBridgeNotice(`Invalid JSON file: ${err.message}`);
    } finally {
      event.target.value = '';
    }
  }, [loadMetrics]);

  const handleBackClick = useCallback(() => {
    if (onBack) {
      onBack();
      return;
    }
    if (typeof window !== 'undefined') {
      if (window.location.pathname === '/admin-health') {
        window.history.pushState({}, '', '/');
      }
      window.location.hash = '#/chat';
      window.dispatchEvent(new Event('popstate'));
    }
  }, [onBack]);

  const loraProgressPct = metrics
    ? Math.min(100, Math.round(((metrics.loraSampleCount || 0) / Math.max(1, metrics.loraThreshold || 500)) * 100))
    : 0;

  const tierEntries = metrics?.tierCounts
    ? Object.entries(metrics.tierCounts)
    : [];
  const totalTierCount = tierEntries.reduce((sum, [, c]) => sum + Number(c || 0), 0) || 1;

  return (
    <div
      style={{
        position: 'relative',
        zIndex: 25,
        minHeight: '100dvh',
        padding: '28px 20px 64px',
        color: '#eef2f7',
        fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
      }}
    >
      <div style={{ maxWidth: 1040, margin: '0 auto' }}>
        {/* Header */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 14,
            marginBottom: 24,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <button
              type="button"
              onClick={handleBackClick}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '8px 14px',
                borderRadius: 999,
                border: '1px solid rgba(255,255,255,0.14)',
                background: 'rgba(10, 16, 28, 0.72)',
                color: '#dbe6f5',
                cursor: 'pointer',
                fontSize: 13,
              }}
            >
              <ArrowLeft size={15} />
              <span>Back</span>
            </button>
            <div>
              <div style={{ fontSize: 11, letterSpacing: '0.12em', textTransform: 'uppercase', color: '#7cf3d7' }}>
                Doer OS · Self-Learning Telemetry
              </div>
              <h1 style={{ margin: '2px 0 0', fontSize: 26, fontWeight: 650, letterSpacing: '-0.02em' }}>
                Admin Health Panel
              </h1>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            {metrics && (
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '6px 12px',
                  borderRadius: 999,
                  fontSize: 12,
                  background: metrics.source === 'backend-api' ? 'rgba(0, 229, 170, 0.14)' : 'rgba(255, 193, 7, 0.14)',
                  border: `1px solid ${metrics.source === 'backend-api' ? 'rgba(0, 229, 170, 0.35)' : 'rgba(255, 193, 7, 0.35)'}`,
                  color: metrics.source === 'backend-api' ? '#7cf3d7' : '#ffd166',
                }}
              >
                <Activity size={13} />
                {metrics.source === 'backend-api' ? 'Live Backend API' : 'Local Buffer Mode'}
              </span>
            )}
            <button
              type="button"
              onClick={handleDownloadJsonl}
              disabled={!metrics?.localBufferedCount}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '8px 13px',
                borderRadius: 999,
                border: '1px solid rgba(255,255,255,0.14)',
                background: 'rgba(255,255,255,0.06)',
                color: metrics?.localBufferedCount ? '#eef2f7' : 'rgba(255,255,255,0.4)',
                cursor: metrics?.localBufferedCount ? 'pointer' : 'not-allowed',
                fontSize: 12,
              }}
            >
              <Download size={14} />
              <span>Export JSONL</span>
            </button>
            <button
              type="button"
              onClick={() => loadMetrics(true)}
              disabled={refreshing}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '8px 14px',
                borderRadius: 999,
                border: '1px solid rgba(124,243,215,0.35)',
                background: 'rgba(0, 229, 170, 0.14)',
                color: '#7cf3d7',
                cursor: 'pointer',
                fontSize: 12,
                fontWeight: 600,
              }}
            >
              <RefreshCw size={14} style={refreshing ? { animation: 'spin 1s linear infinite' } : undefined} />
              <span>{refreshing ? 'Refreshing...' : 'Refresh'}</span>
            </button>
          </div>
        </div>

        {loading && !metrics ? (
          <div style={{ padding: 48, textAlign: 'center', color: 'rgba(255,255,255,0.65)' }}>
            Loading system health metrics...
          </div>
        ) : (
          <>
            {/* Top KPI Grid */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                gap: 14,
                marginBottom: 18,
              }}
            >
              <MetricCard
                icon={<Database size={18} color="#7cf3d7" />}
                label="Total Logged Interactions"
                value={formatNumber(metrics?.totalLoggedInteractions)}
                sub={`${formatNumber(metrics?.thumbsUp)} up · ${formatNumber(metrics?.thumbsDown)} down · ${formatNumber(metrics?.correctionsCount)} corrections`}
              />
              <MetricCard
                icon={<Zap size={18} color="#ffd166" />}
                label="Cache Hit Rate"
                value={`${metrics?.cacheHitRate ?? 0}%`}
                sub={`${formatNumber(metrics?.cacheHits)} hits / ${formatNumber((metrics?.cacheHits || 0) + (metrics?.cacheMisses || 0))} lookups`}
              />
              <MetricCard
                icon={<Sparkles size={18} color="#70a1ff" />}
                label="Estimated Tokens Saved"
                value={formatNumber(metrics?.estimatedTokensSaved)}
                sub={`Cache: ${formatNumber(metrics?.cacheTokensSaved)} · Prune: ${formatNumber(metrics?.pruningTokensSaved)}`}
              />
              <MetricCard
                icon={<Brain size={18} color="#c084fc" />}
                label="RAG Memory Snippets"
                value={formatNumber(metrics?.memoryCount)}
                sub={`${formatNumber(metrics?.correctionMemoryCount)} verified user corrections`}
              />
            </div>

            {/* Update Timestamps & LoRA Threshold */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
                gap: 14,
                marginBottom: 18,
              }}
            >
              <div style={panelStyle}>
                <div style={panelHeadStyle}>
                  <Cpu size={16} color="#7cf3d7" />
                  <span>Memory & LoRA Update Pipeline</span>
                </div>
                <div style={{ display: 'grid', gap: 10, fontSize: 13 }}>
                  <RowItem label="Last Memory / RAG Update" value={formatTimestamp(metrics?.lastMemoryUpdateAt)} />
                  <RowItem label="Last LoRA Adapter Update" value={formatTimestamp(metrics?.lastLoraUpdateAt)} />
                  <RowItem label="Active LoRA Adapter" value={metrics?.activeLoraAdapter || 'base-model'} />
                  <RowItem label="Pipeline Status" value={metrics?.loraStatus || 'collecting_samples'} />
                </div>

                <div style={{ marginTop: 14 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'rgba(255,255,255,0.72)', marginBottom: 6 }}>
                    <span>LoRA Readiness Threshold</span>
                    <span>{formatNumber(metrics?.loraSampleCount)} / {formatNumber(metrics?.loraThreshold || 500)} samples ({loraProgressPct}%)</span>
                  </div>
                  <div style={{ height: 8, borderRadius: 999, background: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}>
                    <div
                      style={{
                        width: `${loraProgressPct}%`,
                        height: '100%',
                        borderRadius: 999,
                        background: loraProgressPct >= 100
                          ? 'linear-gradient(90deg, #00e5aa, #34d399)'
                          : 'linear-gradient(90deg, #70a1ff, #00e5aa)',
                        transition: 'width 0.3s ease',
                      }}
                    />
                  </div>
                </div>
              </div>

              <div style={panelStyle}>
                <div style={panelHeadStyle}>
                  <ShieldCheck size={16} color="#00e5aa" />
                  <span>Maintenance & Security Checklist</span>
                </div>
                <div style={{ display: 'grid', gap: 10, fontSize: 13 }}>
                  <CheckRow label="PII & Credential Masking" status={metrics?.safety?.piiMaskingEnabled ? 'Active' : 'Check'} />
                  <CheckRow label="Adapter Rollback Backup Plan" status={metrics?.safety?.rollbackReady ? 'Ready' : 'Pending'} />
                  <CheckRow label="Controlled Scale Mode" status={metrics?.safety?.scaleMode || 'RAG + Cache + Feedback'} />
                  <RowItem
                    label="Feedback Quality Ratio"
                    value={
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, color: '#7cf3d7' }}>
                          <ThumbsUp size={12} /> {formatNumber(metrics?.thumbsUp)}
                        </span>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, color: '#ff8a8a' }}>
                          <ThumbsDown size={12} /> {formatNumber(metrics?.thumbsDown)}
                        </span>
                      </span>
                    }
                  />
                </div>
              </div>
            </div>

            {/* Notebook Self-Learning Bridge (Website <-> Drive Hub <-> Colab) */}
            <div style={{ ...panelStyle, marginBottom: 18, border: '1px solid rgba(124, 243, 215, 0.22)' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 12 }}>
                <div style={{ ...panelHeadStyle, marginBottom: 0 }}>
                  <Sparkles size={16} color="#7cf3d7" />
                  <span>Notebook Self-Learning Bridge</span>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  <a
                    href={metrics?.notebookBridge?.colabUrl || 'https://colab.research.google.com/drive/1wjSKoI2teJ4nWgv8SvPCmF3oGkMyP1Iv'}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={bridgeLinkStyle}
                  >
                    <ExternalLink size={12} /> Open Colab Trainer
                  </a>
                  <a
                    href={metrics?.notebookBridge?.driveHubUrl || 'https://drive.google.com/drive/folders/1ih6SsCU2kKU23hyEPI-moNrfvYLhLipB'}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={bridgeLinkStyle}
                  >
                    <ExternalLink size={12} /> Open Doer_AI_Hub
                  </a>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10, fontSize: 12, marginBottom: 12 }}>
                <RowItem label="Base Model" value={metrics?.notebookBridge?.baseModel || 'Qwen/Qwen2.5-1.5B-Instruct'} />
                <RowItem label="Last Notebook Sync" value={formatTimestamp(metrics?.notebookBridge?.lastNotebookSyncAt)} />
                <RowItem
                  label="Train / Eval Loss"
                  value={
                    metrics?.notebookBridge?.metrics
                      ? `${Number(metrics.notebookBridge.metrics.trainLoss ?? 0).toFixed(3)} / ${Number(metrics.notebookBridge.metrics.evalLoss ?? 0).toFixed(3)}`
                      : 'Awaiting first run'
                  }
                />
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
                <button
                  type="button"
                  onClick={handleDownloadChatMl}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '7px 13px',
                    borderRadius: 999,
                    border: '1px solid rgba(112, 161, 255, 0.35)',
                    background: 'rgba(112, 161, 255, 0.14)',
                    color: '#a8c7ff',
                    cursor: 'pointer',
                    fontSize: 12,
                  }}
                >
                  <Download size={13} />
                  <span>Export ChatML for Colab</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '7px 13px',
                    borderRadius: 999,
                    border: '1px solid rgba(0, 229, 170, 0.38)',
                    background: 'rgba(0, 229, 170, 0.14)',
                    color: '#7cf3d7',
                    cursor: 'pointer',
                    fontSize: 12,
                    fontWeight: 600,
                  }}
                >
                  <Upload size={13} />
                  <span>Import lora_model_config.json</span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json,.json"
                  onChange={handleNotebookConfigUpload}
                  style={{ display: 'none' }}
                />
              </div>

              {bridgeNotice ? (
                <div style={{ marginTop: 10, fontSize: 12, color: '#bdf9ea' }}>
                  {bridgeNotice}
                </div>
              ) : null}
            </div>

            {/* Connected External APIs (NASA + 2027 Free Student Knowledge) */}
            <div style={{ ...panelStyle, marginBottom: 18 }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 12 }}>
                <div style={{ ...panelHeadStyle, marginBottom: 0 }}>
                  <Database size={16} color="#70a1ff" />
                  <span>Connected External APIs (NASA &amp; Open Research)</span>
                </div>
                <button
                  type="button"
                  onClick={handleTestLiveApis}
                  disabled={testingApis}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '6px 12px',
                    borderRadius: 999,
                    border: '1px solid rgba(112, 161, 255, 0.38)',
                    background: 'rgba(112, 161, 255, 0.14)',
                    color: '#a8c7ff',
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: testingApis ? 'not-allowed' : 'pointer',
                  }}
                >
                  <RefreshCw size={13} style={testingApis ? { animation: 'spin 1s linear infinite' } : undefined} />
                  <span>{testingApis ? 'Testing APIs...' : 'Test NASA & APIs Live'}</span>
                </button>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: apiTestStatus ? 12 : 0 }}>
                {[
                  'NASA Image Library',
                  `NASA APOD (${metrics?.externalApis?.nasaKeyMode || 'DEMO_KEY'})`,
                  'Spaceflight News v4',
                  'OpenAlex',
                  'arXiv',
                  'Europe PMC',
                  'PubMed',
                  'Crossref',
                  'Wikipedia',
                  'Open Library',
                  'Free Dictionary',
                  'Wikidata',
                ].map((label) => (
                  <span
                    key={label}
                    style={{
                      fontSize: 11,
                      padding: '4px 9px',
                      borderRadius: 999,
                      background: 'rgba(0, 229, 170, 0.1)',
                      border: '1px solid rgba(0, 229, 170, 0.25)',
                      color: '#bdf9ea',
                    }}
                  >
                    {label}
                  </span>
                ))}
              </div>
              {apiTestStatus ? (
                <div style={{ display: 'grid', gap: 6, fontSize: 12 }}>
                  {apiTestStatus.map((r) => (
                    <div key={r.name} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, padding: '6px 10px', borderRadius: 10, background: 'rgba(255,255,255,0.04)' }}>
                      <span style={{ color: r.ok ? '#7cf3d7' : '#ff8a8a', fontWeight: 600 }}>
                        {r.ok ? 'LIVE' : 'ERR'} · {r.name}
                      </span>
                      <span style={{ color: 'rgba(255,255,255,0.72)', textAlign: 'right' }}>{r.detail}</span>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>

            {/* Route Tier Distribution */}
            <div style={panelStyle}>
              <div style={panelHeadStyle}>
                <Activity size={16} color="#70a1ff" />
                <span>Tiered Routing Breakdown</span>
              </div>
              <div style={{ display: 'grid', gap: 10 }}>
                {tierEntries.map(([tier, count]) => {
                  const pct = Math.round((Number(count || 0) / totalTierCount) * 100);
                  return (
                    <div key={tier} style={{ display: 'grid', gridTemplateColumns: '130px 1fr 70px', alignItems: 'center', gap: 12, fontSize: 12 }}>
                      <span style={{ color: 'rgba(255,255,255,0.82)', fontFamily: 'monospace' }}>{tier}</span>
                      <div style={{ height: 7, borderRadius: 999, background: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}>
                        <div style={{ width: `${pct}%`, height: '100%', background: 'linear-gradient(90deg, #00e5aa, #70a1ff)' }} />
                      </div>
                      <span style={{ textAlign: 'right', color: 'rgba(255,255,255,0.65)' }}>{formatNumber(count)} ({pct}%)</span>
                    </div>
                  );
                })}
              </div>
              <div style={{ marginTop: 14, fontSize: 11, color: 'rgba(255,255,255,0.45)' }}>
                Snapshot generated: {formatTimestamp(metrics?.timestamp)} · Target host: doerweb.web.app
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

const panelStyle = {
  background: 'rgba(8, 13, 24, 0.78)',
  backdropFilter: 'blur(18px)',
  border: '1px solid rgba(255, 255, 255, 0.09)',
  borderRadius: 18,
  padding: 20,
};

const panelHeadStyle = {
  display: 'flex',
  alignItems: 'center',
  gap: 8,
  fontSize: 14,
  fontWeight: 600,
  marginBottom: 14,
  color: '#f2f6fb',
};

const bridgeLinkStyle = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 5,
  padding: '5px 11px',
  borderRadius: 999,
  border: '1px solid rgba(255,255,255,0.14)',
  background: 'rgba(255,255,255,0.05)',
  color: '#dbe6f5',
  fontSize: 11.5,
  textDecoration: 'none',
};

function MetricCard({ icon, label, value, sub }) {
  return (
    <div style={panelStyle}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
        <span style={{ fontSize: 12, color: 'rgba(255,255,255,0.65)' }}>{label}</span>
        {icon}
      </div>
      <div style={{ fontSize: 28, fontWeight: 700, letterSpacing: '-0.02em', marginBottom: 6 }}>
        {value}
      </div>
      <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.52)' }}>{sub}</div>
    </div>
  );
}

function RowItem({ label, value }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, borderBottom: '1px solid rgba(255,255,255,0.06)', paddingBottom: 8 }}>
      <span style={{ color: 'rgba(255,255,255,0.6)' }}>{label}</span>
      <span style={{ color: '#eef2f7', fontWeight: 500, textAlign: 'right' }}>{value}</span>
    </div>
  );
}

function CheckRow({ label, status }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, borderBottom: '1px solid rgba(255,255,255,0.06)', paddingBottom: 8 }}>
      <span style={{ color: 'rgba(255,255,255,0.6)' }}>{label}</span>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: '#7cf3d7', fontWeight: 500, fontSize: 12 }}>
        <CheckCircle2 size={13} />
        {status}
      </span>
    </div>
  );
}
