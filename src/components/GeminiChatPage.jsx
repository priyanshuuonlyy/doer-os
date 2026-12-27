import { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowUp,
  Sparkles,
  Copy,
  RefreshCw,
  ThumbsUp,
  ThumbsDown,
  Globe,
  Lightbulb,
  Code2,
  PenLine,
  ImagePlus,
  Mic,
  MicOff,
  MoreHorizontal,
  Check,
  Plus,
  Share2,
  Menu,
  X,
  ChevronDown,
  Pencil,
  Settings,
  HelpCircle,
  Telescope,
  Loader,
  Clock,
  Sliders,
  Activity,
  MessageSquarePlus,
} from 'lucide-react';
import '../geminiChat.css';
import LiveRunTracePanel from './LiveRunTracePanel.jsx';
import { saveVisualMemoryCardClient } from '../services/freeConnectorsClient.js';
import { dispatchPlayerCommand } from '../services/youtubePlayerBus.js';

/* ═══════════════════════════════════════════════════════════════
   CONSTANTS
   ═══════════════════════════════════════════════════════════════ */

const MODEL_OPTIONS = [
  { id: 'gemini-2.5-flash', name: 'Doer Flash', desc: 'Fast and versatile' },
  { id: 'gpt-4o-mini', name: 'Doer Pro', desc: 'Multimodal and logic' },
  { id: 'deepseek-r1', name: 'Doer Reasoning', desc: 'Deep multi-step logic' },
  { id: 'ollama', name: 'Doer Local (Ollama)', desc: 'Free & private local AI' },
];

const SUGGESTION_CHIPS = [
  { icon: PenLine, label: 'Help me write', sub: 'an essay, email, or story' },
  { icon: Lightbulb, label: 'Give me ideas', sub: 'for a project or hobby' },
  { icon: Code2, label: 'Help me code', sub: 'build, debug, or learn' },
  { icon: Globe, label: 'Explore a topic', sub: 'research anything deeply' },
];

/* ═══════════════════════════════════════════════════════════════
   UTILITIES
   ═══════════════════════════════════════════════════════════════ */

/** Group activity items by relative time buckets */
function groupByTime(items) {
  const now = Date.now();
  const groups = { Today: [], Yesterday: [], 'Previous 7 Days': [], Older: [] };

  items.forEach((item) => {
    const rawTs = item.createdAt || item.timestamp;
    const ts = rawTs ? new Date(rawTs).getTime() : 0;
    const diff = ts ? now - ts : Number.POSITIVE_INFINITY;
    const day = 86400000;
    if (diff < day) groups.Today.push(item);
    else if (diff < day * 2) groups.Yesterday.push(item);
    else if (diff < day * 7) groups['Previous 7 Days'].push(item);
    else groups.Older.push(item);
  });

  return Object.entries(groups).filter(([, v]) => v.length > 0);
}

/** Render markdown: fenced code blocks, headings, lists, blockquotes, bold, italic, inline code, links */
function renderMarkdown(text) {
  if (!text) return null;

  const normalized = `${text}`.replace(/\r\n/g, '\n');
  const codeBlockRegex = /```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g;
  const segments = [];
  let lastIndex = 0;
  let match;

  while ((match = codeBlockRegex.exec(normalized)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ type: 'text', content: normalized.slice(lastIndex, match.index) });
    }
    segments.push({ type: 'code', lang: match[1] || '', content: match[2].replace(/\n$/, '') });
    lastIndex = codeBlockRegex.lastIndex;
  }
  if (lastIndex < normalized.length) {
    segments.push({ type: 'text', content: normalized.slice(lastIndex) });
  }

  const elements = [];

  segments.forEach((segment, segIdx) => {
    if (segment.type === 'code') {
      elements.push(
        <pre key={`pre-${segIdx}`}>
          <button
            type="button"
            className="gemini-code-copy-btn"
            onClick={() => navigator.clipboard?.writeText(segment.content).catch(() => {})}
            title="Copy code"
          >
            Copy
          </button>
          <code>{segment.content}</code>
        </pre>
      );
      return;
    }

    const lines = segment.content.split('\n');
    let listBuffer = [];
    let listType = null;

    const flushList = (keySuffix) => {
      if (listBuffer.length > 0) {
        const ListTag = listType === 'ol' ? 'ol' : 'ul';
        elements.push(
          <ListTag key={`list-${segIdx}-${keySuffix}-${elements.length}`}>
            {listBuffer.map((li, i) => (
              <li key={i}>{parseInline(li)}</li>
            ))}
          </ListTag>
        );
        listBuffer = [];
        listType = null;
      }
    };

    lines.forEach((line, idx) => {
      const trimmed = line.trim();
      const bulletMatch = line.match(/^[\s]*[•\-*]\s+(.+)/);
      const numberedMatch = line.match(/^[\s]*\d+\.\s+(.+)/);
      const headingMatch = line.match(/^(#{1,3})\s+(.+)/);
      const quoteMatch = line.match(/^>\s?(.*)/);

      if (bulletMatch) {
        if (listType === 'ol') flushList(idx);
        listType = 'ul';
        listBuffer.push(bulletMatch[1]);
      } else if (numberedMatch) {
        if (listType === 'ul') flushList(idx);
        listType = 'ol';
        listBuffer.push(numberedMatch[1]);
      } else {
        flushList(idx);
        if (trimmed === '') {
          if (elements.length > 0) {
            elements.push(<br key={`br-${segIdx}-${idx}`} />);
          }
        } else if (/^([-*_]){3,}$/.test(trimmed)) {
          elements.push(<hr key={`hr-${segIdx}-${idx}`} />);
        } else if (headingMatch) {
          const level = headingMatch[1].length;
          const Tag = level === 1 ? 'h3' : level === 2 ? 'h4' : 'h5';
          elements.push(
            <Tag key={`h-${segIdx}-${idx}`} style={{ margin: '10px 0 4px', fontWeight: 600, color: '#fff' }}>
              {parseInline(headingMatch[2])}
            </Tag>
          );
        } else if (quoteMatch) {
          elements.push(
            <blockquote key={`bq-${segIdx}-${idx}`}>{parseInline(quoteMatch[1])}</blockquote>
          );
        } else {
          elements.push(<p key={`p-${segIdx}-${idx}`}>{parseInline(line)}</p>);
        }
      }
    });

    flushList('end');
  });

  return elements;
}

/** Parse inline markdown: **bold**, *italic*, `code`, and safe https?:// links */
function parseInline(text) {
  const parts = [];
  const regex = /(\*\*(.+?)\*\*)|(\*([^*]+?)\*)|(`([^`]+)`)|(\[([^\]]+)\]\((https?:\/\/[^\s)]+)\))/g;
  let lastIndex = 0;
  let match;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    if (match[2]) {
      parts.push(<strong key={match.index}>{match[2]}</strong>);
    } else if (match[4]) {
      parts.push(<em key={match.index}>{match[4]}</em>);
    } else if (match[6]) {
      parts.push(<code key={match.index}>{match[6]}</code>);
    } else if (match[8] && match[9]) {
      parts.push(
        <a key={match.index} href={match[9]} target="_blank" rel="noopener noreferrer">
          {match[8]}
        </a>
      );
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }

  return parts.length > 0 ? parts : text;
}

/** Extract the first code block from text (for canvas) */
function extractCodeBlock(text) {
  const match = text?.match(/```[\w]*\n([\s\S]*?)```/);
  return match ? match[1].trim() : null;
}

/** Get user initials from auth state */
function getUserInitials(authState) {
  const name = authState?.user?.displayName || authState?.user?.email || '';
  if (!name) return 'U';
  const parts = name.trim().split(/\s+/);
  return parts.length >= 2
    ? (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
    : name[0].toUpperCase();
}

/* ═══════════════════════════════════════════════════════════════
   SUB-COMPONENTS
   ═══════════════════════════════════════════════════════════════ */

/* ─── Sparkle Shimmer Bar ─── */
function SparkleLoader() {
  return (
    <div className="gemini-sparkle-loader">
      <div className="gemini-sparkle-bar" />
    </div>
  );
}

/* ─── Thinking Indicator ─── */
function ThinkingIndicator() {
  return (
    <motion.div
      className="gemini-thinking"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -4 }}
    >
      <div className="gemini-thinking-icon">
        <Sparkles size={18} />
      </div>
      <div className="gemini-thinking-dots">
        <span style={{ animationDelay: '0s' }} />
        <span style={{ animationDelay: '0.15s' }} />
        <span style={{ animationDelay: '0.3s' }} />
      </div>
      <SparkleLoader />
    </motion.div>
  );
}

/* ─── Single Message Block ─── */
function MessageBlock({
  message,
  previousUserQuery = '',
  onCopy,
  onOpenCanvas,
  onEdit,
  onRegenerate,
  onFollowUpClick,
  onSubmitFeedback,
  isLatest = false,
  isExecuting = false,
}) {
  const isUser = message.role === 'user';
  const [copied, setCopied] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [correctionOpen, setCorrectionOpen] = useState(false);
  const [correctionText, setCorrectionText] = useState('');
  const [feedbackSaving, setFeedbackSaving] = useState(false);
  const [feedbackNotice, setFeedbackNotice] = useState('');
  const [savedCardIds, setSavedCardIds] = useState({});

  const handleSaveVisualCard = useCallback(async (card, idx) => {
    const key = card.id || `${idx}-${card.imageUrl}`;
    try {
      await saveVisualMemoryCardClient({
        topic: card.title || previousUserQuery || 'Visual research',
        fact: card.description || message.text?.slice(0, 260) || card.title,
        imageUrl: card.imageUrl || '',
        sourceUrl: card.url || '',
        credit: card.credit || card.source || '',
        tags: [card.source].filter(Boolean),
      });
      setSavedCardIds((prev) => ({ ...prev, [key]: true }));
    } catch {
      // Ignore save error in UI
    }
  }, [message.text, previousUserQuery]);

  const inlineVisualCards = useMemo(() => {
    if (isUser) return [];
    if (Array.isArray(message.visualCards) && message.visualCards.length > 0) {
      return message.visualCards.slice(0, 4);
    }
    return [];
  }, [isUser, message.visualCards]);

  const handleCopy = useCallback(() => {
    navigator.clipboard.writeText(message.text).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
    onCopy?.(message.text);
  }, [message.text, onCopy]);

  const sendFeedbackPayload = useCallback(
    async ({ rating, correction = null }) => {
      if (!onSubmitFeedback || isUser) return null;
      setFeedbackSaving(true);
      try {
        const res = await onSubmitFeedback({
          query: message.query || previousUserQuery || '',
          contextUsed: message.contextUsed || [],
          response: message.text || '',
          rating,
          correction,
          routeTier: message.routeTier || 'chat',
          cacheHit: Boolean(message.cacheHit),
          tokensSaved: Number(message.tokensSaved || 0),
        });
        if (correction && res?.memoryIndexed) {
          setFeedbackNotice('Saved · Memory updated');
        } else if (rating === 'up') {
          setFeedbackNotice('Thanks for the feedback');
        } else {
          setFeedbackNotice('Feedback logged');
        }
        return res;
      } finally {
        setFeedbackSaving(false);
      }
    },
    [isUser, message, onSubmitFeedback, previousUserQuery]
  );

  const handleRatingClick = useCallback(
    (nextRating) => {
      const toggled = feedback === nextRating ? null : nextRating;
      setFeedback(toggled);
      if (toggled === 'down') {
        setCorrectionOpen(true);
        setFeedbackNotice('');
        void sendFeedbackPayload({ rating: 'down' });
      } else if (toggled === 'up') {
        setCorrectionOpen(false);
        void sendFeedbackPayload({ rating: 'up' });
      } else {
        setCorrectionOpen(false);
        setFeedbackNotice('');
      }
    },
    [feedback, sendFeedbackPayload]
  );

  const handleCorrectionSubmit = useCallback(
    async (e) => {
      e.preventDefault();
      const trimmed = correctionText.trim();
      if (!trimmed || feedbackSaving) return;
      await sendFeedbackPayload({ rating: feedback || 'down', correction: trimmed });
      setCorrectionOpen(false);
      setCorrectionText('');
    },
    [correctionText, feedback, feedbackSaving, sendFeedbackPayload]
  );

  // Check for code blocks to enable canvas
  const hasCodeBlock = useMemo(
    () => !isUser && /```[\w]*\n[\s\S]*?```/.test(message.text || ''),
    [isUser, message.text]
  );

  const providerBadgeLabel = useMemo(() => {
    if (isUser || !message.provider) return null;
    if (message.provider === 'semantic-cache' || message.cacheHit) {
      return 'Cached · 0 LLM tokens';
    }
    if (String(message.provider).endsWith('local-weights')) {
      return 'Offline fallback';
    }
    return `Live · ${message.provider}`;
  }, [isUser, message.provider, message.cacheHit]);

  return (
    <motion.div
      className={`gemini-msg ${isUser ? 'gemini-msg-user' : 'gemini-msg-ai'}`}
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
    >
      {/* AI Avatar */}
      {!isUser && (
        <div className="gemini-msg-avatar">
          <Sparkles size={18} />
        </div>
      )}

      <div className="gemini-msg-body">
        {/* User bubble */}
        {isUser && (
          <>
            <div className="gemini-msg-user-bubble">
              <p>{message.text}</p>
            </div>
            <button
              className="gemini-msg-edit-btn"
              title="Edit message"
              type="button"
              onClick={() => onEdit?.(message.text)}
            >
              <Pencil size={14} />
            </button>
          </>
        )}

        {/* AI text with markdown rendering */}
        {!isUser && (
          <>
            {providerBadgeLabel && (
              <div style={{ marginBottom: 6 }}>
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    fontSize: 11,
                    letterSpacing: '0.02em',
                    padding: '2px 8px',
                    borderRadius: 999,
                    background: String(message.provider).endsWith('local-weights')
                      ? 'rgba(255, 193, 7, 0.12)'
                      : 'rgba(0, 229, 170, 0.12)',
                    color: String(message.provider).endsWith('local-weights')
                      ? '#ffd166'
                      : '#7cf3d7',
                    border: '1px solid rgba(255,255,255,0.08)',
                  }}
                >
                  {providerBadgeLabel}
                </span>
              </div>
            )}

            <div className="gemini-msg-ai-text">
              {renderMarkdown(message.text)}
            </div>

            {message.imageUrl && (
              <div style={{ marginTop: 10 }}>
                <img
                  src={message.imageUrl}
                  alt="Generated visual"
                  className="gemini-msg-image"
                />
              </div>
            )}

            {inlineVisualCards.length > 0 && (
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                  gap: 10,
                  marginTop: 12,
                }}
              >
                {inlineVisualCards.map((card, cIdx) => {
                  const cardKey = card.id || `${cIdx}-${card.imageUrl}`;
                  const isSaved = Boolean(savedCardIds[cardKey]);
                  return (
                    <div
                      key={cardKey}
                      style={{
                        borderRadius: 12,
                        overflow: 'hidden',
                        border: '1px solid rgba(255,255,255,0.1)',
                        background: 'rgba(10, 16, 28, 0.55)',
                        backdropFilter: 'blur(12px)',
                      }}
                    >
                      {card.imageUrl && (
                        <img
                          src={card.imageUrl}
                          alt={card.title || 'Visual reference'}
                          loading="lazy"
                          style={{
                            width: '100%',
                            height: 140,
                            objectFit: 'cover',
                            display: 'block',
                          }}
                        />
                      )}
                      <div style={{ padding: 10, display: 'grid', gap: 6 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6, alignItems: 'center' }}>
                          <span style={{ fontSize: 10, color: '#7cf3d7', letterSpacing: '0.03em' }}>
                            {card.source || 'Visual Memory'}
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleSaveVisualCard(card, cIdx)}
                            disabled={isSaved}
                            style={{
                              fontSize: 10,
                              padding: '2px 8px',
                              borderRadius: 999,
                              border: '1px solid rgba(124,243,215,0.3)',
                              background: isSaved ? 'rgba(0,229,170,0.2)' : 'rgba(255,255,255,0.05)',
                              color: '#7cf3d7',
                              cursor: isSaved ? 'default' : 'pointer',
                            }}
                          >
                            {isSaved ? 'Saved' : 'Save memory'}
                          </button>
                        </div>
                        <div style={{ fontSize: 12, fontWeight: 600, color: '#f1f5f9', lineHeight: 1.3 }}>
                          {card.title}
                        </div>
                        {card.description && (
                          <div style={{ fontSize: 11, color: 'rgba(226,232,240,0.75)', lineHeight: 1.35 }}>
                            {card.description.slice(0, 140)}
                          </div>
                        )}
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 10, color: 'rgba(148,163,184,0.85)' }}>
                          <span>{card.credit || card.date || ''}</span>
                          {card.url && (
                            <a
                              href={card.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              style={{ color: '#7cf3d7', textDecoration: 'none' }}
                            >
                              Source ↗
                            </a>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {Array.isArray(message.playerCommands) && message.playerCommands.length > 0 && (
              <div style={{ marginTop: 8, display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {message.playerCommands.map((cmd, pIdx) => (
                  <button
                    key={`${cmd.type}-${pIdx}`}
                    type="button"
                    onClick={() => dispatchPlayerCommand(cmd)}
                    style={{
                      fontSize: 11,
                      padding: '4px 10px',
                      borderRadius: 999,
                      border: '1px solid rgba(124,243,215,0.35)',
                      background: 'rgba(0,229,170,0.12)',
                      color: '#7cf3d7',
                      cursor: 'pointer',
                    }}
                  >
                    YouTube: {cmd.type}{cmd.title ? ` · ${cmd.title}` : ''}
                  </button>
                ))}
              </div>
            )}

            {isLatest && !isExecuting && Array.isArray(message.followUps) && message.followUps.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
                {message.followUps.slice(0, 3).map((chip, idx) => (
                  <button
                    key={`${chip}-${idx}`}
                    type="button"
                    onClick={() => onFollowUpClick?.(chip)}
                    style={{
                      fontSize: 12,
                      padding: '5px 10px',
                      borderRadius: 999,
                      background: 'rgba(255, 255, 255, 0.05)',
                      border: '1px solid rgba(255, 255, 255, 0.1)',
                      color: 'rgba(255, 255, 255, 0.85)',
                      cursor: 'pointer',
                    }}
                  >
                    {chip}
                  </button>
                ))}
              </div>
            )}

            {/* Action bar */}
            <div
              className="gemini-msg-actions"
              style={feedback || correctionOpen || feedbackNotice ? { opacity: 1 } : undefined}
            >
              <button
                className={`gemini-action-btn ${feedback === 'up' ? 'active' : ''}`}
                onClick={() => handleRatingClick('up')}
                title="Good response"
                type="button"
              >
                <ThumbsUp size={14} />
              </button>
              <button
                className={`gemini-action-btn ${feedback === 'down' ? 'active' : ''}`}
                onClick={() => handleRatingClick('down')}
                title="Bad response / Suggest correction"
                type="button"
              >
                <ThumbsDown size={14} />
              </button>
              <button
                className={`gemini-action-btn ${correctionOpen ? 'active' : ''}`}
                onClick={() => setCorrectionOpen((prev) => !prev)}
                title="Suggest correction (updates RAG memory)"
                type="button"
              >
                <MessageSquarePlus size={14} />
              </button>
              <button className="gemini-action-btn" onClick={handleCopy} title="Copy" type="button">
                {copied ? <Check size={14} /> : <Copy size={14} />}
              </button>
              <button
                className="gemini-action-btn"
                title="Regenerate"
                type="button"
                onClick={() => onRegenerate?.()}
              >
                <RefreshCw size={14} />
              </button>
              {hasCodeBlock && (
                <button
                  className="gemini-action-btn"
                  title="Open in Canvas"
                  type="button"
                  onClick={() => onOpenCanvas?.(extractCodeBlock(message.text))}
                >
                  <Code2 size={14} />
                </button>
              )}
              <button className="gemini-action-btn" title="More" type="button">
                <MoreHorizontal size={14} />
              </button>
              {feedbackNotice && (
                <span
                  style={{
                    marginLeft: 8,
                    fontSize: 11,
                    color: feedbackNotice.includes('Memory updated') ? '#7cf3d7' : 'rgba(255,255,255,0.6)',
                  }}
                >
                  {feedbackNotice}
                </span>
              )}
            </div>

            {correctionOpen && (
              <form
                onSubmit={handleCorrectionSubmit}
                style={{
                  marginTop: 10,
                  padding: 10,
                  borderRadius: 12,
                  background: 'rgba(10, 16, 28, 0.72)',
                  border: '1px solid rgba(124, 243, 215, 0.22)',
                  display: 'grid',
                  gap: 8,
                }}
              >
                <textarea
                  value={correctionText}
                  onChange={(e) => setCorrectionText(e.target.value)}
                  placeholder="Optional: share the correct answer so Doer learns immediately (PII is auto-masked)..."
                  rows={2}
                  style={{
                    width: '100%',
                    resize: 'vertical',
                    borderRadius: 8,
                    border: '1px solid rgba(255,255,255,0.12)',
                    background: 'rgba(0,0,0,0.35)',
                    color: '#eef2f7',
                    fontSize: 12,
                    padding: '8px 10px',
                    outline: 'none',
                  }}
                />
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                  <button
                    type="button"
                    onClick={() => setCorrectionOpen(false)}
                    style={{
                      padding: '5px 12px',
                      borderRadius: 999,
                      border: '1px solid rgba(255,255,255,0.14)',
                      background: 'transparent',
                      color: 'rgba(255,255,255,0.72)',
                      fontSize: 12,
                      cursor: 'pointer',
                    }}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={!correctionText.trim() || feedbackSaving}
                    style={{
                      padding: '5px 12px',
                      borderRadius: 999,
                      border: '1px solid rgba(0,229,170,0.4)',
                      background: 'rgba(0,229,170,0.16)',
                      color: '#7cf3d7',
                      fontSize: 12,
                      fontWeight: 600,
                      cursor: !correctionText.trim() || feedbackSaving ? 'not-allowed' : 'pointer',
                    }}
                  >
                    {feedbackSaving ? 'Saving...' : 'Save correction'}
                  </button>
                </div>
              </form>
            )}
          </>
        )}
      </div>
    </motion.div>
  );
}

/* ═══════════════════════════════════════════════════════════════
   MAIN COMPONENT
   ═══════════════════════════════════════════════════════════════ */
export default function GeminiChatPage({
  assistantHub,
  commandText,
  setCommandText,
  handleCommandSubmit,
  voiceSearch,
  handleVoiceToggle,
  handleLiveDoerToggle,
  activeModel,
  setActiveModel,
  assistantName,
  stagedImage,
  setStagedImage,
  handleRunImageAnalysis,
  isAnalyzingImage,
  setFaceSwapActive,
  avatarUrl,
  authState,
  identity,
  runAssistantCommand,
  onSubmitFeedback,
  onNewChat,
  isMobile = false,
}) {
  /* ─── State ─── */
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [modelDropdownOpen, setModelDropdownOpen] = useState(false);
  const [canvasOpen, setCanvasOpen] = useState(false);
  const [canvasContent, setCanvasContent] = useState('');
  const [agentSettingsOpen, setAgentSettingsOpen] = useState(false);

  /* ─── Refs ─── */
  const scrollRef = useRef(null);
  const textareaRef = useRef(null);
  const modelPillRef = useRef(null);

  /* ─── Derived data ─── */
  const activity = assistantHub?.activity || [];
  const isExecuting = assistantHub?.isExecuting || false;
  const messages = activity;
  const isZeroState = messages.length === 0 && !isExecuting;

  const userMessages = useMemo(
    () => activity.filter((m) => m.role === 'user'),
    [activity]
  );

  const groupedHistory = useMemo(() => groupByTime(userMessages), [userMessages]);

  const currentModelLabel = useMemo(() => {
    const found = MODEL_OPTIONS.find((m) => m.id === activeModel);
    return found ? found.name : activeModel || 'Gemini 2.5 Flash';
  }, [activeModel]);

  /* ─── Auto-scroll on new messages / thinking ─── */
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTo({
        top: scrollRef.current.scrollHeight,
        behavior: 'smooth',
      });
    }
  }, [messages, isExecuting]);

  /* ─── Auto-resize textarea ─── */
  useEffect(() => {
    const ta = textareaRef.current;
    if (ta) {
      ta.style.height = 'auto';
      ta.style.height = `${Math.min(ta.scrollHeight, 200)}px`;
    }
  }, [commandText]);

  /* ─── Close model dropdown on outside click ─── */
  useEffect(() => {
    if (!modelDropdownOpen) return;

    const handleClickOutside = (e) => {
      if (modelPillRef.current && !modelPillRef.current.contains(e.target)) {
        setModelDropdownOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [modelDropdownOpen]);

  /* ─── Handlers ─── */
  const handleKeyDown = useCallback(
    (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        if (commandText?.trim() && !isExecuting) {
          handleCommandSubmit(e);
        }
      }
    },
    [commandText, isExecuting, handleCommandSubmit]
  );

  const handleSuggestionClick = useCallback(
    (label) => {
      runAssistantCommand?.(label);
    },
    [runAssistantCommand]
  );

  const handleNewChat = useCallback(() => {
    setCommandText?.('');
    setSidebarOpen(false);
    onNewChat?.();
  }, [setCommandText, onNewChat]);

  const handleEditMessage = useCallback(
    (text) => {
      if (!text) return;
      setCommandText?.(text);
      textareaRef.current?.focus();
    },
    [setCommandText]
  );

  const handleRegenerateMessage = useCallback(
    (msgIndex) => {
      if (isExecuting) return;
      for (let i = msgIndex - 1; i >= 0; i -= 1) {
        if (messages[i]?.role === 'user' && messages[i]?.text) {
          runAssistantCommand?.(messages[i].text);
          break;
        }
      }
    },
    [isExecuting, messages, runAssistantCommand]
  );

  const handleResearchToggle = useCallback(() => {
    const current = (commandText || '').trim();
    if (!current) {
      setCommandText?.('Research: ');
    } else if (!/^research\b/i.test(current)) {
      setCommandText?.(`Research ${current}`);
    }
    textareaRef.current?.focus();
  }, [commandText, setCommandText]);

  const handleModelSelect = useCallback(
    (id) => {
      setActiveModel?.(id);
      setModelDropdownOpen(false);
    },
    [setActiveModel]
  );

  const handleOpenCanvas = useCallback((code) => {
    if (code) {
      setCanvasContent(code);
      setCanvasOpen(true);
    }
  }, []);

  const handleAttachClick = useCallback(() => {
    const input = document.getElementById('staged-file-input');
    if (input) input.click();
  }, []);

  const handleRemoveStagedImage = useCallback(() => {
    setStagedImage?.(null);
  }, [setStagedImage]);

  /* ─── User avatar element ─── */
  const userAvatarEl = useMemo(() => {
    const photoURL = avatarUrl || authState?.user?.photoURL;
    if (photoURL) {
      return (
        <img
          src={photoURL}
          alt="User"
          className="gemini-user-avatar"
          style={{ objectFit: 'cover' }}
        />
      );
    }
    return (
      <div className="gemini-user-avatar">
        {getUserInitials(authState)}
      </div>
    );
  }, [avatarUrl, authState]);

  /* ═══════════════════════════════════════════════════════════
     RENDER
     ═══════════════════════════════════════════════════════════ */
  return (
    <div className="gemini-page">
      {/* ════════════════════════════════════════════════════
         1. SIDEBAR
         ════════════════════════════════════════════════════ */}
      <div
        className={`gemini-sidebar-overlay ${sidebarOpen ? 'visible' : ''}`}
        onClick={() => setSidebarOpen(false)}
      />
      <aside className={`gemini-sidebar ${sidebarOpen ? 'open' : ''}`}>
        {/* Sidebar Header */}
        <div className="gemini-sidebar-header">
          <button
            className="gemini-sidebar-new-btn"
            onClick={handleNewChat}
          >
            <Plus size={16} />
            <span>New Chat</span>
          </button>
          <button
            className="gemini-sidebar-close"
            onClick={() => setSidebarOpen(false)}
          >
            <X size={18} />
          </button>
        </div>

        {/* Sidebar Chat List */}
        <div className="gemini-sidebar-list">
          {groupedHistory.length > 0 ? (
            groupedHistory.map(([label, items]) => (
              <div key={label}>
                <div className="gemini-sidebar-section-title">{label}</div>
                {items.map((item) => (
                  <button
                    key={item.id}
                    className="gemini-sidebar-item"
                    onClick={() => {
                      setCommandText(item.text || '');
                      setSidebarOpen(false);
                    }}
                    type="button"
                  >
                    {(item.text || '').slice(0, 42)}
                    {(item.text || '').length > 42 ? '…' : ''}
                  </button>
                ))}
              </div>
            ))
          ) : (
            <div className="gemini-sidebar-section-title" style={{ color: 'rgba(255,255,255,0.25)' }}>
              No recent chats
            </div>
          )}
        </div>

        {/* Sidebar Footer */}
        <div className="gemini-sidebar-footer">
          <button
            className="gemini-sidebar-footer-link"
            type="button"
            onClick={() => {
              setSidebarOpen(false);
              if (typeof window !== 'undefined') {
                window.location.hash = '#/admin-health';
              }
            }}
          >
            <Activity size={14} />
            <span>System Health</span>
          </button>
          <button className="gemini-sidebar-footer-link" type="button">
            <Settings size={14} />
            <span>Settings</span>
          </button>
          <button className="gemini-sidebar-footer-link" type="button">
            <HelpCircle size={14} />
            <span>Help & FAQ</span>
          </button>
        </div>
      </aside>

      {/* ════════════════════════════════════════════════════
         2. TOP BAR
         ════════════════════════════════════════════════════ */}
      {!isMobile && (
        <header className="gemini-topbar">
          {/* Left: hamburger + new chat */}
          <div className="gemini-topbar-left">
            <button
              className="gemini-menu-btn"
              onClick={() => setSidebarOpen(true)}
              title="Open menu"
            >
              <Menu size={20} />
            </button>
            <button
              className="gemini-new-chat-btn"
              onClick={handleNewChat}
              title="New chat"
            >
              <Plus size={18} />
            </button>
          </div>

          {/* Center: model selector pill */}
          <div className="gemini-topbar-center">
            <div
              className="gemini-model-pill"
              ref={modelPillRef}
              onClick={() => setModelDropdownOpen((prev) => !prev)}
            >
              <Sparkles size={14} />
              <span>{currentModelLabel}</span>
              <ChevronDown
                size={14}
                className="chevron"
                style={{
                  transform: modelDropdownOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                }}
              />

              {/* Model Dropdown */}
              <AnimatePresence>
                {modelDropdownOpen && (
                  <motion.div
                    className="gemini-model-dropdown open"
                    initial={{ opacity: 0, y: -8, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -8, scale: 0.96 }}
                    transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                    onClick={(e) => e.stopPropagation()}
                  >
                    {MODEL_OPTIONS.map((model) => (
                      <button
                        key={model.id}
                        className={`gemini-model-option ${activeModel === model.id ? 'active' : ''}`}
                        onClick={() => handleModelSelect(model.id)}
                      >
                        <div className="gemini-model-option-info">
                          <span className="gemini-model-option-name">{model.name}</span>
                          <span className="gemini-model-option-desc">{model.desc}</span>
                        </div>
                        {activeModel === model.id && (
                          <Check size={16} className="gemini-model-check" />
                        )}
                      </button>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>

          {/* Right: Deep Research + Share + Avatar */}
          <div className="gemini-topbar-right">
            <button
              className="gemini-deep-research-btn"
              title="Deep Research"
              type="button"
              onClick={handleResearchToggle}
            >
              <Telescope size={14} />
              <span>Research</span>
            </button>
            {messages.length > 0 && (
              <button className="gemini-share-btn" title="Share conversation">
                <Share2 size={16} />
              </button>
            )}
            {userAvatarEl}
          </div>
        </header>
      )}

      {/* ════════════════════════════════════════════════════
         2.5 MOBILE TOP BAR
         ════════════════════════════════════════════════════ */}
      {isMobile && (
        <header
          className="gemini-topbar gemini-topbar-mobile"
          style={{
            height: '48px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '0 10px',
            borderBottom: 'none',
            background: 'transparent',
            position: 'sticky',
            top: 0,
            zIndex: 40,
            gap: '6px',
          }}
        >
          {/* Left: History & New Chat */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            <button
              aria-label="Chat history"
              onClick={() => setSidebarOpen(true)}
              style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '10px', color: '#fff', width: '34px', height: '34px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
              type="button"
            >
              <Clock size={16} />
            </button>
            <button
              aria-label="New chat"
              onClick={handleNewChat}
              style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '10px', color: '#fff', width: '34px', height: '34px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
              type="button"
            >
              <Plus size={16} />
            </button>
          </div>

          {/* Center: Model Selector Pill */}
          <div
            ref={modelPillRef}
            className="gemini-model-pill"
            onClick={() => setModelDropdownOpen((prev) => !prev)}
            style={{
              background: 'rgba(10, 15, 26, 0.56)',
              border: '1px solid rgba(255,255,255,0.1)',
              height: '32px',
              padding: '0 11px',
              borderRadius: '999px',
              display: 'flex',
              alignItems: 'center',
              gap: '5px',
              fontSize: '12px',
              fontWeight: 500,
              cursor: 'pointer',
              position: 'relative',
              maxWidth: '150px',
            }}
          >
            <Sparkles size={12} style={{ color: '#00e5aa', flexShrink: 0 }} />
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{currentModelLabel}</span>
            <ChevronDown size={12} style={{ flexShrink: 0, transform: modelDropdownOpen ? 'rotate(180deg)' : 'rotate(0deg)', transition: '0.2s' }} />

            <AnimatePresence>
              {modelDropdownOpen && (
                <motion.div
                  className="gemini-model-dropdown open"
                  initial={{ opacity: 0, y: -8, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -8, scale: 0.96 }}
                  transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                  onClick={(e) => e.stopPropagation()}
                  style={{ position: 'absolute', top: '100%', left: '50%', transform: 'translateX(-50%)', zIndex: 150, marginTop: '8px' }}
                >
                  {MODEL_OPTIONS.map((model) => (
                    <button
                      key={model.id}
                      className={`gemini-model-option ${activeModel === model.id ? 'active' : ''}`}
                      onClick={() => handleModelSelect(model.id)}
                      type="button"
                    >
                      <div className="gemini-model-option-info">
                        <span className="gemini-model-option-name">{model.name}</span>
                        <span className="gemini-model-option-desc">{model.desc}</span>
                      </div>
                      {activeModel === model.id && <Check size={15} className="gemini-model-check" />}
                    </button>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Right: Deep Research & Agent Tuning */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            <button
              aria-label="Deep Research"
              onClick={handleResearchToggle}
              style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '10px', color: '#7cf3d7', width: '34px', height: '34px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
              type="button"
            >
              <Telescope size={15} />
            </button>
            <button
              aria-label="Agent settings"
              onClick={() => setAgentSettingsOpen(true)}
              style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '10px', color: '#fff', width: '34px', height: '34px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
              type="button"
            >
              <Sliders size={15} />
            </button>
          </div>
        </header>
      )}

      {/* ════════════════════════════════════════════════════
         3 / 6. MAIN BODY (Zero State OR Message Thread)
         ════════════════════════════════════════════════════ */}
      <div className="gemini-body" ref={scrollRef}>
        <div className="gemini-body-inner">

          <AnimatePresence mode="wait">
            {isZeroState ? (
              /* ── Zero State ── */
              <motion.div
                key="zero"
                className="gemini-zero-state"
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.96 }}
                transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
              >
                <div className="gemini-greeting">
                  <div className="gemini-greeting-icon">
                    <Sparkles size={36} />
                  </div>
                  <h1 className="gemini-greeting-title">
                    Hello, what can I help with?
                  </h1>
                  <p className="gemini-greeting-sub">
                    {assistantName || 'Doer'} is ready to assist
                  </p>
                </div>
              </motion.div>
            ) : (
              /* ── Message Thread ── */
              <motion.div
                key="thread"
                className="gemini-thread"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
              >
                {messages.map((msg, idx) => {
                  let previousUserQuery = '';
                  if (msg.role !== 'user') {
                    for (let j = idx - 1; j >= 0; j -= 1) {
                      if (messages[j]?.role === 'user' && messages[j]?.text) {
                        previousUserQuery = messages[j].text;
                        break;
                      }
                    }
                  }
                  return (
                    <MessageBlock
                      key={msg.id}
                      message={msg}
                      previousUserQuery={previousUserQuery}
                      onOpenCanvas={handleOpenCanvas}
                      onEdit={handleEditMessage}
                      onRegenerate={() => handleRegenerateMessage(idx)}
                      onFollowUpClick={(prompt) => runAssistantCommand?.(prompt)}
                      onSubmitFeedback={onSubmitFeedback}
                      isLatest={idx === messages.length - 1}
                      isExecuting={isExecuting}
                    />
                  );
                })}

                {/* Thinking state */}
                <AnimatePresence>
                  {isExecuting && (
                    <>
                      <ThinkingIndicator />
                      <div style={{ marginTop: 10 }}>
                        <LiveRunTracePanel compact={true} />
                      </div>
                    </>
                  )}
                </AnimatePresence>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* ════════════════════════════════════════════════════
         4 / 5. BOTTOM COMPOSER AREA
         ════════════════════════════════════════════════════ */}
      <div className="gemini-composer-area">
        {/* Suggestion chips — zero state only */}
        {isZeroState && (
          <motion.div
            className="gemini-suggestions"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.15, ease: [0.16, 1, 0.3, 1] }}
          >
            {SUGGESTION_CHIPS.map((s) => (
              <button
                key={s.label}
                className="gemini-suggestion-chip"
                onClick={() => handleSuggestionClick(s.label)}
              >
                <s.icon size={16} className="gemini-chip-icon" />
                <div className="gemini-chip-text">
                  <span className="gemini-chip-label">{s.label}</span>
                  <span className="gemini-chip-sub">{s.sub}</span>
                </div>
              </button>
            ))}
          </motion.div>
        )}

        {/* Staged image preview */}
        <AnimatePresence>
          {stagedImage && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.2 }}
              style={{
                width: '100%',
                maxWidth: 780,
                marginBottom: 10,
                display: 'flex',
                alignItems: 'center',
                gap: 10,
              }}
            >
              <div
                style={{
                  position: 'relative',
                  width: 72,
                  height: 72,
                  borderRadius: 14,
                  overflow: 'hidden',
                  border: '1px solid rgba(255,255,255,0.1)',
                  flexShrink: 0,
                }}
              >
                <img
                  src={stagedImage}
                  alt="Staged"
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
                <button
                  onClick={handleRemoveStagedImage}
                  style={{
                    position: 'absolute',
                    top: 4,
                    right: 4,
                    width: 20,
                    height: 20,
                    borderRadius: '50%',
                    background: 'rgba(0,0,0,0.7)',
                    border: 'none',
                    color: '#fff',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: 0,
                  }}
                >
                  <X size={12} />
                </button>
              </div>
              {isAnalyzingImage && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'rgba(255,255,255,0.5)', fontSize: 13 }}>
                  <Loader size={14} style={{ animation: 'spin 1s linear infinite' }} />
                  <span>Analyzing…</span>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Composer form */}
        <form className="gemini-composer" onSubmit={handleCommandSubmit}>
          <div className="gemini-composer-inner">
            <textarea
              ref={textareaRef}
              className="gemini-composer-input"
              value={commandText || ''}
              onChange={(e) => setCommandText?.(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={stagedImage ? 'Describe this image...' : `Message ${assistantName || 'Doer'}...`}
              rows={1}
            />
            <div className="gemini-composer-actions">
              {/* Attachment */}
              <button
                className="gemini-icon-btn"
                type="button"
                title="Upload image"
                onClick={handleAttachClick}
              >
                <ImagePlus size={18} />
              </button>

              {/* Mic */}
              <button
                className={`gemini-icon-btn ${voiceSearch?.isListening ? 'active' : ''}`}
                type="button"
                title={voiceSearch?.isListening ? 'Stop listening' : 'Use microphone'}
                onClick={handleVoiceToggle}
                style={
                  voiceSearch?.isListening
                    ? { color: '#7cf3d7', background: 'rgba(124,243,215,0.12)' }
                    : undefined
                }
              >
                {voiceSearch?.isListening ? <MicOff size={18} /> : <Mic size={18} />}
              </button>

              {/* Send */}
              <button
                className={`gemini-send-btn ${commandText?.trim() ? 'active' : ''}`}
                type="submit"
                disabled={!commandText?.trim() || isExecuting}
                title="Send"
              >
                {isExecuting ? (
                  <Loader size={18} style={{ animation: 'spin 1s linear infinite' }} />
                ) : (
                  <ArrowUp size={18} />
                )}
              </button>
            </div>
          </div>
        </form>

        {/* Disclaimer */}
        <p className="gemini-disclaimer">
          Responses may be inaccurate. Verify important information.
        </p>
      </div>

      {/* ════════════════════════════════════════════════════
         8. CANVAS PANEL
         ════════════════════════════════════════════════════ */}
      <aside className={`gemini-canvas-panel ${canvasOpen ? 'open' : ''}`}>
        <div className="gemini-canvas-header">
          <span className="gemini-canvas-title">Canvas</span>
          <button
            className="gemini-sidebar-close"
            onClick={() => setCanvasOpen(false)}
          >
            <X size={18} />
          </button>
        </div>
        <div className="gemini-canvas-body">
          <pre className="gemini-canvas-code">{canvasContent}</pre>
        </div>
      </aside>

      {/* ════════════════════════════════════════════════════
         9. AGENT TUNING SHEET (MOBILE)
         ════════════════════════════════════════════════════ */}
      <AnimatePresence>
        {agentSettingsOpen && (
          <>
            <motion.div
              className="gemini-sidebar-overlay visible"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setAgentSettingsOpen(false)}
              style={{ zIndex: 100 }}
            />
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              style={{
                position: 'fixed',
                bottom: 0,
                left: 0,
                width: '100%',
                height: '70dvh',
                background: '#04060c',
                borderTopLeftRadius: '24px',
                borderTopRightRadius: '24px',
                border: '1px solid rgba(255,255,255,0.08)',
                zIndex: 101,
                display: 'flex',
                flexDirection: 'column',
                padding: '16px'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 600 }}>Doer Engine Tuning</h3>
                <button
                  onClick={() => setAgentSettingsOpen(false)}
                  style={{ background: 'rgba(255,255,255,0.1)', border: 'none', color: '#fff', borderRadius: '50%', padding: '6px', cursor: 'pointer' }}
                >
                  <X size={16} />
                </button>
              </div>
              <div style={{ flex: 1, overflowY: 'auto' }}>
                <p style={{ color: '#8f9cae', fontSize: '13px', marginBottom: '16px' }}>
                  Adjust cognitive traits and system parameters for the active engine.
                </p>
                
                <div style={{ marginBottom: '16px' }}>
                  <label style={{ display: 'block', fontSize: '12px', color: '#fff', marginBottom: '8px' }}>Creativity (Temperature)</label>
                  <input type="range" min="0" max="100" defaultValue="70" style={{ width: '100%', accentColor: '#00e5aa' }} />
                </div>
                
                <div style={{ marginBottom: '16px' }}>
                  <label style={{ display: 'block', fontSize: '12px', color: '#fff', marginBottom: '8px' }}>Response Length</label>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button style={{ flex: 1, padding: '8px', background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px', color: '#fff', fontSize: '12px', cursor: 'pointer' }}>Short</button>
                    <button style={{ flex: 1, padding: '8px', background: 'rgba(0,229,170,0.1)', border: '1px solid rgba(0,229,170,0.3)', borderRadius: '8px', color: '#00e5aa', fontSize: '12px', cursor: 'pointer' }}>Balanced</button>
                    <button style={{ flex: 1, padding: '8px', background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px', color: '#fff', fontSize: '12px', cursor: 'pointer' }}>Detailed</button>
                  </div>
                </div>
                
                <div style={{ marginBottom: '16px' }}>
                  <label style={{ display: 'block', fontSize: '12px', color: '#fff', marginBottom: '8px' }}>Role / Persona</label>
                  <select style={{ width: '100%', padding: '10px', background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px', color: '#fff', fontSize: '13px', outline: 'none' }}>
                    <option style={{ background: '#04060c' }}>General Assistant</option>
                    <option style={{ background: '#04060c' }}>Coding Expert</option>
                    <option style={{ background: '#04060c' }}>Copywriter</option>
                    <option style={{ background: '#04060c' }}>Data Analyst</option>
                  </select>
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
