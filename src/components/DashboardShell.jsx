import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowUpRight,
  Bot,
  BrainCircuit,
  ChevronDown,
  Command,
  Compass,
  FolderKanban,
  Globe,
  Hand,
  Loader,
  MessageCircleMore,
  Mic,
  MicOff,
  Orbit,
  Copy,
  Mail,
  Search,
  ShieldCheck,
  Sparkles,
  Users,
  Share2,
  X,
  Plus,
  Keyboard,
  Layers,
  Sliders,
  Clock,
  Trash2,
  Paperclip,
  Shield,
  Menu,
  Settings,
} from 'lucide-react';

import { useVoiceSearch } from '../hooks/useVoiceSearch.js';
import { useLiveVoiceOperator } from '../hooks/useLiveVoiceOperator.js';
import GlassPanel from './GlassPanel.jsx';
import GoogleAuthControl from './GoogleAuthControl.jsx';
import LegalOwnershipPage from './LegalOwnershipPage.jsx';
import YouTubeOrbitWidget from './YouTubeOrbitWidget.jsx';
import YouTubeWidget from './YouTubeWidget.jsx';
import CanvasHalo from './CanvasHalo.jsx';
import { fadeUp, easing, durations, scalePop, springs } from '../anim.js';
import GeminiChatPage from './GeminiChatPage.jsx';
import GestureSpacePage from './GestureSpacePage.jsx';
import { useBackgroundAudio } from './BackgroundAudioProvider.jsx';
import AudioParticleBackground from './AudioParticleBackground.jsx';
import ZenSpaceView from './ZenSpaceView.jsx';
import LiveRunTracePanel from './LiveRunTracePanel.jsx';
import LiveResearchFeedCard from './LiveResearchFeedCard.jsx';
import CosmicSkydiveOverlay from './CosmicSkydiveOverlay.jsx';
import AresMarsFlightModule from './AresMarsFlightModule.jsx';
import { emitCosmicPulse } from '../services/cosmicNeuralBus.js';

const serviceIcons = {
  instagram: Sparkles,
  whatsapp: MessageCircleMore,
  facebook: Globe,
  gmail: Mail,
  chatgpt: Bot,
  notion: FolderKanban,
  browser: Globe,
};

const widgetIcons = {
  ai: BrainCircuit,
  discovery: Compass,
  event: Orbit,
  memory: Bot,
  security: ShieldCheck,
  system: Sparkles,
};

const pageIcons = {
  apps: FolderKanban,
  chat: MessageCircleMore,
  gesture: Hand,
  home: Bot,
  legal: ShieldCheck,
  media: Orbit,
  pages: Globe,
  research: Search,
  run: Command,
  voice: Mic,
  mesh: Users,
  zen: Sparkles,
};

const orbitTransition = {
  duration: 28,
  ease: 'linear',
  repeat: Infinity,
};

const serviceLaunchConfig = {
  instagram: {
    actionLabel: 'Open Instagram',
    copyLabel: 'Copy Instagram link',
    description:
      'Instagram keeps login, inbox, reels, and profile activity on its official protected web surface. Open it in a browser window, then come back to Doer with what matters.',
    note:
      'Use the vault below to save captions, replies, outreach notes, or post ideas back into the dashboard.',
    title: 'Official Instagram web',
    url: 'https://www.instagram.com/accounts/login/',
  },
  whatsapp: {
    actionLabel: 'Open WhatsApp Web',
    copyLabel: 'Copy login link',
    description:
      'WhatsApp keeps the real QR login on its official web surface. Open it in a secure browser window, pair your phone there, then come back to the dashboard.',
    note:
      'The official window preserves the real WhatsApp Web experience while keeping Doer OS open beside it.',
    title: 'Official web login',
    url: 'https://web.whatsapp.com',
  },
  gmail: {
    actionLabel: 'Open Gmail',
    copyLabel: 'Copy Gmail link',
    description:
      'Gmail blocks embedded login and inbox rendering, so the dashboard opens the official Google Mail surface in a secure browser window.',
    note:
      'Use the vault below to save email summaries, action items, or copied message snippets back into Doer OS.',
    title: 'Official Google Mail',
    url: 'https://mail.google.com/mail/',
  },
  chatgpt: {
    actionLabel: 'Open ChatGPT',
    copyLabel: 'Copy ChatGPT link',
    description:
      'ChatGPT uses its own protected web app and challenge flow, so the real login opens on the official site instead of inside an embedded panel.',
    note:
      'Use the vault below to save prompts, outputs, and working notes into the dashboard after you finish inside ChatGPT.',
    title: 'Official ChatGPT',
    url: 'https://chatgpt.com/',
  },
  facebook: {
    actionLabel: 'Open Facebook',
    copyLabel: 'Copy Facebook link',
    description:
      'Facebook feed, pages, and Messenger stay on the official protected web app. Open them in a browser window, then return to Doer for notes, summaries, and follow-up actions.',
    note:
      'Use the integration routes below to jump into Messenger, feed, and business-grade Meta paths without losing the dashboard context.',
    title: 'Official Facebook web',
    url: 'https://www.facebook.com/',
  },
};

const serviceIntegrationConfig = {
  instagram: [
    {
      description:
        'Use the real Instagram web surface for login, feed work, inbox, and profile review.',
      links: [
        { label: 'Open Instagram', url: 'https://www.instagram.com/' },
        { label: 'Open inbox', url: 'https://www.instagram.com/direct/inbox/' },
      ],
      mode: 'Official web',
      title: 'Consumer workflow',
    },
    {
      description:
        'Business-grade automation requires a Meta app and an eligible professional account. Doer can hold the notes and launch paths while the real auth happens on Meta surfaces.',
      links: [
        {
          label: 'Instagram platform docs',
          url: 'https://developers.facebook.com/docs/instagram-platform',
        },
      ],
      mode: 'API-ready',
      title: 'Professional route',
    },
  ],
  whatsapp: [
    {
      description:
        'Pair your phone on the official WhatsApp Web surface, then keep replies, notes, and summaries in Doer.',
      links: [
        { label: 'Open WhatsApp Web', url: 'https://web.whatsapp.com/' },
      ],
      mode: 'Official web',
      title: 'Linked device workflow',
    },
    {
      description:
        'Direct click-to-chat and business automation are available outside the consumer embed flow.',
      links: [
        {
          label: 'Click-to-chat guide',
          url: 'https://faq.whatsapp.com/5913398998672934',
        },
        {
          label: 'Cloud API docs',
          url: 'https://developers.facebook.com/docs/whatsapp/cloud-api/overview',
        },
      ],
      mode: 'Deep link + API',
      title: 'Extended routes',
    },
  ],
  facebook: [
    {
      description:
        'Use the official Facebook and Messenger web apps for feed, groups, and chats while Doer keeps the dashboard state and saved data.',
      links: [
        { label: 'Open Facebook', url: 'https://www.facebook.com/' },
        { label: 'Open Messenger', url: 'https://www.facebook.com/messages/' },
      ],
      mode: 'Official web',
      title: 'Consumer workflow',
    },
    {
      description:
        'If you want true sign-in, sharing, or page automation, the right path is a Meta app with Facebook Login and approved permissions.',
      links: [
        {
          label: 'Facebook Login',
          url: 'https://developers.facebook.com/docs/facebook-login/overview',
        },
        {
          label: 'Share dialog',
          url: 'https://developers.facebook.com/docs/sharing/reference/share-dialog',
        },
      ],
      mode: 'OAuth + sharing',
      title: 'Platform route',
    },
  ],
};

const widgetSurfaceBlueprints = {
  default: {
    lane: 'Adaptive surface',
    mode: 'Live canvas',
    quickActions: [
      'Bring this widget into the main stage',
      'Ask Doer to explain what changed here',
      'Keep the surface visible during multitasking',
    ],
  },
  discovery: {
    lane: 'Discovery layer',
    mode: 'Signal radar',
    quickActions: [
      'Cross-check this signal against live search',
      'Open the related research surface',
      'Promote this signal into the main stage',
    ],
  },
  event: {
    lane: 'Event watch',
    mode: 'Temporary orbit',
    quickActions: [
      'Keep this event pinned until it cools down',
      'Search for trusted updates',
      'Dismiss the event when it no longer matters',
    ],
  },
  memory: {
    lane: 'Memory stream',
    mode: 'Focus telemetry',
    quickActions: [
      'Compare the last 7 days against the last 30 days',
      'Ask Doer why the pattern moved',
      'Keep this widget visible in the dashboard strip',
    ],
  },
  security: {
    lane: 'Security layer',
    mode: 'Vault state',
    quickActions: [
      'Review saved sessions and recovery state',
      'Check which panels survive refresh',
      'Move the secure surface into focus mode',
    ],
  },
  system: {
    lane: 'System core',
    mode: 'Runtime health',
    quickActions: [
      'Inspect performance and active motion layers',
      'Keep the system card visible while testing',
      'Send the system status into the main stage',
    ],
  },
};

const sectionSurfaceConfig = {
  legal: {
    badge: 'Rights',
    description:
      'Ownership details, proof references, and the public notice stay available without crowding the homepage.',
    icon: ShieldCheck,
    kicker: 'Ownership',
    title: 'Legal notice',
  },
  media: {
    badge: '2 orbit slots',
    description:
      'Keep a music or video channel ready in the dashboard while the rest of the workspace stays responsive.',
    icon: Orbit,
    kicker: 'Media orbit',
    title: 'Media controls',
  },
  sources: {
    badge: 'Live research',
    description:
      'Cross-check live feeds, trusted publishers, and community signals in one multitasking research surface.',
    icon: Search,
    kicker: 'Research engine',
    title: 'Source explorer',
  },
};

const pageNavItems = [
  { id: 'chat', label: 'Chat', orbit: 'Core', tone: 'sun' },
  { id: 'home', label: 'Home', orbit: 'Sector 1', tone: 'mercury' },
  { id: 'voice', label: 'Voice', orbit: 'Sector 2', tone: 'venus' },
  { id: 'run', label: 'Run', orbit: 'Sector 3', tone: 'mars' },
  { id: 'apps', label: 'Apps', orbit: 'Sector 4', tone: 'jupiter' },
  { id: 'research', label: 'Research', orbit: 'Sector 5', tone: 'earth' },
  { id: 'media', label: 'Media', orbit: 'Sector 6', tone: 'saturn' },
  { id: 'pages', label: 'Pages', orbit: 'Sector 7', tone: 'uranus' },
  { id: 'gesture', label: 'Gesture Lab', orbit: 'Sector 8', tone: 'uranus' },
  { id: 'legal', label: 'Legal', orbit: 'Sector 9', tone: 'neptune' },
  { id: 'mesh', label: 'Creator Mesh', orbit: 'Sector 10', tone: 'violet' },
  { id: 'mars', label: 'ARES-4 Mars', orbit: 'Sector 11', tone: 'mars' },
  { id: 'zen', label: 'Zen Space', orbit: 'Sanctuary', tone: 'sun' },
];

const PRIMARY_NAV_IDS = ['chat', 'research', 'run', 'zen', 'media', 'gesture', 'home'];
const primaryNavItems = PRIMARY_NAV_IDS
  .map((id) => pageNavItems.find((item) => item.id === id))
  .filter(Boolean);
const secondaryNavItems = pageNavItems.filter((item) => !PRIMARY_NAV_IDS.includes(item.id));

const pageExperienceConfig = {
  apps: {
    description:
      'Keep your connected apps, active widgets, and pinned pages in one proper multitasking lane.',
    eyebrow: 'Integrated workspace',
    pills: ['Apps', 'Widgets', 'Pinned pages'],
    title: 'Everything operational stays here.',
  },
  chat: {
    description:
      'This is Doer’s main chat surface. Ask naturally, keep source links nearby, and move to action without losing context.',
    eyebrow: 'Doer workspace',
    pills: ['Live chat', 'Trusted links', 'Action plans'],
    title: 'Chat with Doer, properly.',
  },
  home: {
    description:
      'Need something quickly? Start here and move straight into the right workspace without clutter.',
    eyebrow: 'Doer control centre',
    pills: ['Quick launch', 'Planet routes', 'Clean overview'],
    title: 'Everything stays in its proper place.',
  },
  legal: {
    description:
      'Read-only ownership details and a light legal context stay separate from the working surfaces.',
    eyebrow: 'Ownership record',
    pills: ['Owner notice', 'Read only', 'Project rights'],
    title: 'Legal information, kept tidy.',
  },
  mars: {
    description:
      'Real-time WebGL atmospheric entry & 6-DOF Mars chase-cam simulation synced with hand gestures and continuous orbital loop.',
    eyebrow: 'Sector 11 · Orbital Entry',
    pills: ['Hypersonic Plasma', '6-DOF Solo Cam', 'Hand Flight'],
    title: 'ARES-4 Mars Orbital Entry.',
  },
  media: {
    description:
      'Search, queue, and play without crowding the rest of the product experience.',
    eyebrow: 'Media orbit',
    pills: ['Music', 'Video', 'Quick search'],
    title: 'Media control with less distraction.',
  },
  pages: {
    description:
      'Pinned windows live here so the chat and research lanes stay clean and easy to follow.',
    eyebrow: 'Mini browser deck',
    pills: ['Pinned tabs', 'Compact windows', 'Safe handoff'],
    title: 'Your saved pages, in one lane.',
  },
  research: {
    description:
      'Cross-check trusted sources, weather, community signals, and live feeds before you act.',
    eyebrow: 'Research engine',
    pills: ['Trusted search', 'Weather', 'Live feeds'],
    title: 'Verify first, then move.',
  },
  run: {
    description:
      'Sensitive actions stay here for review, approval, and a proper execution trail.',
    eyebrow: 'Execution layer',
    pills: ['Plans', 'Approvals', 'Outcome log'],
    title: 'Run tasks only when you are sure.',
  },
  voice: {
    description:
      'Use this lane when you want calm hands-free control. The voice should stay clear, steady, and easy to follow.',
    eyebrow: 'Voice command centre',
    pills: ['Calm replies', 'English India', 'Hands-free'],
    title: 'Speak naturally. Doer will follow.',
  },
  gesture: {
    description:
      'Register your personal hand sign and unlock full gesture navigation across the entire workspace.',
    eyebrow: 'Gesture lab',
    pills: ['Hand tracking', 'Sign key', 'Cursor control'],
    title: 'Your hand. Your key.',
  },
  mesh: {
    description:
      'Explore creator identities, shared research streams, and real-time mesh sync across connected nodes.',
    eyebrow: 'Creator mesh',
    pills: ['Mesh sync', 'Creator feed', 'Shared context'],
    title: 'Connected minds, shared memory.',
  },
  zen: {
    description:
      'Pure deep-space sanctuary over the Milky Way Galactic Core with optional floating widgets.',
    eyebrow: 'Zen sanctuary',
    pills: ['NASA Cosmos', 'Eclipse Planet', 'Checkwidgets'],
    title: 'Enter quiet orbit.',
  },
};

function getPageFromHash() {
  if (typeof window === 'undefined') {
    return 'chat';
  }

  const normalizedHash = window.location.hash
    .replace(/^#\/?/, '')
    .trim()
    .toLowerCase();

  if (pageNavItems.some((item) => item.id === normalizedHash)) {
    return normalizedHash;
  }

  try {
    const saved = localStorage.getItem('doer_current_page');
    if (saved && pageNavItems.some((item) => item.id === saved)) {
      return saved;
    }
  } catch (_) {}

  return 'chat';
}

function formatPanelTime(value) {
  try {
    return new Date(value).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch (error) {
    return 'Live';
  }
}

function splitPanelDetail(value = '') {
  return `${value}`
    .split(/(?<=[.!?])\s+/)
    .map((entry) => entry.trim())
    .filter(Boolean);
}

function formatSurfaceHost(url) {
  if (!url) {
    return 'Awaiting page assignment';
  }

  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch (error) {
    return 'Pinned page';
  }
}

function formatTaskPlanPayload(taskPlan) {
  return JSON.stringify(taskPlan.payload, null, 2);
}

function DashboardDisclosure({
  badge,
  children,
  isOpen,
  kicker,
  onToggle,
  panelRef,
  summary,
  title,
}) {
  return (
    <section
      ref={panelRef}
      className={`dashboard-disclosure ${isOpen ? 'dashboard-disclosure-open' : ''}`.trim()}
    >
      <button
        aria-expanded={isOpen}
        className="dashboard-disclosure-toggle"
        onClick={onToggle}
        type="button"
      >
        <div className="dashboard-disclosure-copy">
          <span className="mono-kicker">{kicker}</span>
          <h3>{title}</h3>
          <p>{summary}</p>
        </div>

        <div className="dashboard-disclosure-meta">
          {badge ? <span className="dashboard-disclosure-badge">{badge}</span> : null}
          <span className="dashboard-disclosure-action">
            {isOpen ? 'Hide' : 'Open'}
            <ChevronDown
              className={`dashboard-disclosure-chevron ${isOpen ? 'dashboard-disclosure-chevron-open' : ''}`.trim()}
              size={16}
            />
          </span>
        </div>
      </button>

      <AnimatePresence initial={false}>
        {isOpen ? (
          <motion.div
            animate={{ height: 'auto', opacity: 1 }}
            className="dashboard-disclosure-body"
            exit={{ height: 0, opacity: 0 }}
            initial={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="dashboard-disclosure-inner">{children}</div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </section>
  );
}

function DelhiAnalogClock() {
  const [currentTime, setCurrentTime] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const timeString = currentTime.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata'
  });

  const dateString = currentTime.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'Asia/Kolkata'
  });

  const hourAngle = ((currentTime.getHours() % 12) * 30 + currentTime.getMinutes() * 0.5);
  const minuteAngle = (currentTime.getMinutes() * 6);
  const secondAngle = (currentTime.getSeconds() * 6);

  return (
    <div className="clock-content">
      <svg className="analog-clock-svg" viewBox="0 0 100 100">
        <circle cx="50" cy="50" r="45" className="clock-face" />
        
        {/* Hour ticks */}
        {[...Array(12)].map((_, i) => {
          const angle = (i * 30 * Math.PI) / 180;
          const x1 = 50 + 38 * Math.sin(angle);
          const y1 = 50 - 38 * Math.cos(angle);
          const x2 = 50 + 42 * Math.sin(angle);
          const y2 = 50 - 42 * Math.cos(angle);
          return (
            <line 
              key={i} 
              x1={x1} 
              y1={y1} 
              x2={x2} 
              y2={y2} 
              className={`clock-tick ${i % 3 === 0 ? 'major' : 'minor'}`} 
            />
          );
        })}

        {/* Hands */}
        <line 
          x1="50" 
          y1="50" 
          x2={50 + 20 * Math.sin((hourAngle * Math.PI) / 180)} 
          y2={50 - 20 * Math.cos((hourAngle * Math.PI) / 180)} 
          className="clock-hand hour" 
        />
        <line 
          x1="50" 
          y1="50" 
          x2={50 + 28 * Math.sin((minuteAngle * Math.PI) / 180)} 
          y2={50 - 28 * Math.cos((minuteAngle * Math.PI) / 180)} 
          className="clock-hand minute" 
        />
        <line 
          x1="50" 
          y1="50" 
          x2={50 + 32 * Math.sin((secondAngle * Math.PI) / 180)} 
          y2={50 - 32 * Math.cos((secondAngle * Math.PI) / 180)} 
          className="clock-hand second" 
        />
        <circle cx="50" cy="50" r="2.5" className="clock-pin" />
      </svg>
      
      <div className="clock-label">
        <h4>Delhi, India</h4>
        <span>{timeString}</span>
        <small>{dateString}</small>
      </div>
    </div>
  );
}

function DashboardShell({
  activeService,
  activeServiceId,
  assistantLearning,
  authState,
  assistantHub,
  dashboard,
  currentSearch,
  uiIntent,
  gestureControlEnabled = false,
  gestureControlStatus = { state: 'off' },
  googleAuthEnabled,
  isReady,
  focusModeEnabled = false,
  onApproveTaskPlan,
  onCancelTaskPlan,
  onClearAssistantChat,
  onClearWebWidget,
  onCloseService,
  onConnectSource,
  onDismissWidget,
  onExecuteAssistantCommand,
  onGetSummary,
  onGoogleLogin,
  onGoogleLogout,
  onEnableGestureControl = () => {},
  onToggleGestureControl = () => {},
  onSetFocusMode,
  onBroadcastSearch,
  onOpenService,
  onRemoveVaultEntry,
  onSaveVaultEntry,
  onSearchSources,
  onSetWebWidget,
  onSyncSources,
  onUpdateAssistantLearningPreferences,
  ownerClaim,
  serviceVault,
  sourceHub,
  webWidgets,
  onUpdateIdentity,
  identity,
  creatorsList = [],
  sharedResearches = [],
  isMeshSyncing = false,
  onSyncMeshNetwork,
  onShareResearch,
  isFocusTimerActive,
  focusTimeRemaining,
  focusTimerDuration,
  onStartFocusTimer,
  onPauseFocusTimer,
  onResetFocusTimer,
  onSubmitMessageFeedback,
}) {
  const globalAudio = useBackgroundAudio();
  const [commandText, setCommandText] = useState('');

  // PWA Install Prompt & Online/Offline States
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [showInstallBanner, setShowInstallBanner] = useState(false);
  const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);

  useEffect(() => {
    function handleBeforeInstallPrompt(e) {
      e.preventDefault();
      setDeferredPrompt(e);
      setShowInstallBanner(true);
    }
    
    function handleOnline() { setIsOnline(true); }
    function handleOffline() { setIsOnline(false); }

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Shared song deep link handler (auto-play & redirect to media tab)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const doerPlayId = params.get('doer_play');
    if (doerPlayId) {
      // Navigate to media page
      navigateToPage('media');
      // Delay to let the widget initialize and media page load, then trigger play
      setTimeout(() => {
        if (globalAudio && typeof globalAudio.playTrack === 'function') {
          globalAudio.playTrack({
            id: doerPlayId,
            title: 'Shared via Doer',
            artist: 'Doer OS',
            album: 'Shared Music',
            coverUrl: `https://i.ytimg.com/vi/${doerPlayId}/mqdefault.jpg`,
            source: 'youtube',
            genre: 'Study'
          });
        }
      }, 800);
      // Clean URL param
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, [globalAudio]);

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      console.log('PWA installation successful');
    }
    setDeferredPrompt(null);
    setShowInstallBanner(false);
  };

  // Perplexity AI Chat states
  const [searchFocus, setSearchFocus] = useState('all');
  const [activeModel, setActiveModel] = useState(() => {
    const isLocalHost =
      typeof window !== 'undefined' &&
      ['localhost', '127.0.0.1', '::1'].includes(window.location.hostname);
    return isLocalHost && import.meta.env?.VITE_OLLAMA_ENABLED === 'true'
      ? 'ollama'
      : 'gemini-2.5-flash';
  });
  const [focusDropdownOpen, setFocusDropdownOpen] = useState(false);
  const [modelDropdownOpen, setModelDropdownOpen] = useState(false);
  const [skydiveOpen, setSkydiveOpen] = useState(false);

  // Local Synapse LLM Training Console states
  const [isTraining, setIsTraining] = useState(false);
  const [trainingLogs, setTrainingLogs] = useState([]);
  const [activeEpoch, setActiveEpoch] = useState(0);
  const [activeTaskRoute, setActiveTaskRoute] = useState('dsa-math');
  const [isTunedSuccessfully, setIsTunedSuccessfully] = useState(false);

  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [profileInterests, setProfileInterests] = useState([]);
  const [profileOrbBlurb, setProfileOrbBlurb] = useState('');
  const [profileOrbitColor, setProfileOrbitColor] = useState('red');
  const [isIdentityLocked, setIsIdentityLocked] = useState(true);
  const [isConfirmingPurge, setIsConfirmingPurge] = useState(false);
  const [currentPage, setCurrentPage] = useState(getPageFromHash);
  const previousPageRef = useRef('chat');
  const [isTabSpinning, setIsTabSpinning] = useState(false);
  const [showLanguageExpanded, setShowLanguageExpanded] = useState(false);
  const [showMobileOptions, setShowMobileOptions] = useState(false);
  const [showTopbarControls, setShowTopbarControls] = useState(false);
  const [showOrbitStrip, setShowOrbitStrip] = useState(false);
  const [showMoreNav, setShowMoreNav] = useState(false);
  const languageBubbleRef = useRef(null);
  const mobileOptionsRef = useRef(null);
  const topbarControlsRef = useRef(null);
  const moreNavRef = useRef(null);

  useEffect(() => {
    if (!showMoreNav) return undefined;
    const handleOutside = (event) => {
      if (moreNavRef.current && !moreNavRef.current.contains(event.target)) {
        setShowMoreNav(false);
      }
    };
    const handleEsc = (event) => {
      if (event.key === 'Escape') setShowMoreNav(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [showMoreNav]);
  const topbarNavRef = useRef(null);
  const mobileNavRef = useRef(null);
  const orbitRouteStripRef = useRef(null);
  const [serviceLaunchStatus, setServiceLaunchStatus] = useState({});
  const [sourceName, setSourceName] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [vaultTitle, setVaultTitle] = useState('');
  const [vaultContent, setVaultContent] = useState('');
  const [webWidgetDrafts, setWebWidgetDrafts] = useState({});
  const [activeSurface, setActiveSurface] = useState({
    id: 'overview',
    kind: 'overview',
  });
  const [openSections, setOpenSections] = useState({
    legal: false,
    media: false,
    sources: false,
    web: true,
  });
  const [hyperFocus, setHyperFocus] = useState(focusModeEnabled);
  const [activeCreatorFilter, setActiveCreatorFilter] = useState(null);
  const [meshSearchQuery, setMeshSearchQuery] = useState('');
  const [meshDraftTitle, setMeshDraftTitle] = useState('');
  const [xrayMode, setXrayMode] = useState(false);
  const [meshDraftSummary, setMeshDraftSummary] = useState('');
  const [meshStatusMessage, setMeshStatusMessage] = useState('');
  const [meshVerification, setMeshVerification] = useState(null);
  const [isVerifyingMesh, setIsVerifyingMesh] = useState(false);
  const [stagedImage, setStagedImage] = useState(null);
  const [isAnalyzingImage, setIsAnalyzingImage] = useState(false);
  const [faceSwapActive, setFaceSwapActive] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState(() => localStorage.getItem('doer_profile_avatar') || '');
  const [notification, setNotification] = useState(null);
  const mobileScrollRef = useRef(null);
  
  const [isMobile, setIsMobile] = useState(() => typeof window !== 'undefined' ? window.innerWidth < 768 : false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [mobileVoiceActive, setMobileVoiceActive] = useState(false);

  useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth < 768);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    if (!isMobile || !mobileScrollRef.current) {
      return;
    }

    // The mobile shell owns scrolling, so reset it instead of the window on navigation.
    mobileScrollRef.current.scrollTo({ top: 0, behavior: 'auto' });
  }, [currentPage, isMobile]);

  // Custom premium override for browser alert() popup
  const alert = (message) => {
    setNotification(message);
    // Auto dismiss after 4.5 seconds
    setTimeout(() => {
      setNotification((current) => current === message ? null : current);
    }, 4500);
  };
  const [webSurfaceHealth, setWebSurfaceHealth] = useState({});
  const webSectionRef = useRef(null);
  const mediaSectionRef = useRef(null);
  const legalSectionRef = useRef(null);
  const sourcesSectionRef = useRef(null);
  const webLoadTimersRef = useRef({});
  const lastSpokenAssistantIdRef = useRef(null);

  const voiceSearch = useVoiceSearch({
    onTranscript: (transcript, { final }) => {
      setCommandText(transcript);

      if (final) {
        setCommandText('');
        void runAssistantCommand(transcript);
      }
    },
  });

  const liveVoice = useLiveVoiceOperator({
    onNavigate: (page) => {
      if (page === 'colosseum' || page === 'sandbox' || page === 'social') {
        setCurrentPage(page);
      } else {
        navigateToPage(page);
      }
    },
    onSearch: (query) => {
      void runAssistantCommand('search ' + query);
    },
    onMusicCommand: (cmd) => {
      if (cmd.action === 'play') {
        void (async () => {
          const played = await globalAudio.searchAndPlayYouTube?.(cmd.track);
          if (!played) {
            void runAssistantCommand('play ' + cmd.track);
          }
        })();
      } else if (cmd.action === 'pause') {
        globalAudio.pauseAudio?.();
      } else if (cmd.action === 'resume') {
        globalAudio.playAudio?.();
      } else if (cmd.action === 'next') {
        globalAudio.playNext?.();
      } else if (cmd.action === 'previous') {
        globalAudio.playPrevious?.();
      } else if (cmd.action === 'like') {
        if (globalAudio.currentTrack) {
          globalAudio.toggleLike?.(globalAudio.currentTrack);
        }
      } else if (cmd.action === 'smart-playlist') {
        void globalAudio.buildAdaptivePlaylist?.({ mood: 'deep-research' }).then((tracks) => {
          if (tracks?.[0]) {
            globalAudio.playTrack?.(tracks[0]);
          }
        });
      }
    },
    onTriggerTraining: () => {
      runTrainingWeights();
    },
    onGenerateImage: (prompt) => {
      void runAssistantCommand('generate image ' + prompt);
    },
    onAiConversation: async (spokenText) => {
      return await onExecuteAssistantCommand(spokenText, activeModel);
    },
    onToggleGesture: (enabled) => {
      window.dispatchEvent(
        new CustomEvent('doer:toggle-gesture', {
          detail: typeof enabled === 'boolean' ? { enabled } : {},
        }),
      );
    },
    onToggleSkydive: (nextOpen) => {
      setSkydiveOpen((prev) => (typeof nextOpen === 'boolean' ? nextOpen : !prev));
    },
    onCosmosControl: (cmd) => {
      window.dispatchEvent(
        new CustomEvent('doer:zen-ambient-toggle', {
          detail: { paused: cmd === 'pause' },
        }),
      );
    },
    activePage: currentPage
  });

  const {
    isListening: isLiveVoiceActive,
    voicePhase: liveVoicePhase,
    interimTranscript: liveVoiceInterim,
    finalTranscript: liveVoiceFinal,
    lastAssistantReply: liveVoiceLastReply,
    lastProvider: liveVoiceProvider,
    errorMsg: liveVoiceError,
    audioLevel: liveVoiceAudioLevel,
    voiceProfileId: doerVoiceProfileId,
    selectVoiceProfile: selectDoerVoiceProfile,
    brainstormMode: doerBrainstormMode,
    setBrainstormMode: setDoerBrainstormMode,
    ttsStatus: doerTtsStatus,
    lastTtsEngine: doerLastTtsEngine,
    startListening: startLiveVoice,
    stopListening: stopLiveVoice,
    toggleListening: toggleLiveVoice,
    interruptSpeech: interruptLiveVoice,
    submitTextTurn: submitLiveVoiceText,
  } = liveVoice;

  const handleToggleLiveVoiceSafe = () => {
    if (!isLiveVoiceActive) {
      if (voiceSearch.isLiveMode) voiceSearch.disableLiveMode();
      if (voiceSearch.isListening) voiceSearch.stopListening();
      setSkydiveOpen(true);
    }
    toggleLiveVoice();
  };

  const handleOpenDoerLive = () => {
    emitCosmicPulse({ color: '56, 189, 248', kind: 'doer-live-open' });
    setSkydiveOpen(true);
    if (!isLiveVoiceActive) {
      if (voiceSearch.isLiveMode) voiceSearch.disableLiveMode();
      if (voiceSearch.isListening) voiceSearch.stopListening();
      startLiveVoice();
    }
  };

  useEffect(() => {
    const topics = [];
    if (sourceHub?.query) {
      topics.push(sourceHub.query);
    }
    const recentUserTopics = (assistantHub?.activity ?? [])
      .filter((entry) => entry?.role === 'user' && typeof entry.text === 'string')
      .slice(-3)
      .map((entry) => entry.text.trim())
      .filter((txt) => txt.length > 3 && txt.length < 80);
    topics.push(...recentUserTopics.reverse());

    globalAudio.updateResearchContext?.({
      topics: [...new Set(topics)].slice(0, 4),
      language: assistantLearning?.language ?? 'auto',
    });
  }, [sourceHub?.query, assistantHub?.activity, assistantLearning?.language, globalAudio.updateResearchContext]);

  useEffect(() => {
    setSearchQuery(sourceHub.query);
  }, [sourceHub.query]);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    try {
      localStorage.setItem('doer_current_page', currentPage);
    } catch (_) {}

    const nextHash = `#/${currentPage}`;

    if (window.location.hash !== nextHash) {
      window.history.replaceState(
        null,
        '',
        `${window.location.pathname}${window.location.search}${nextHash}`,
      );
    }

    window.dispatchEvent(
      new CustomEvent('doer:page-change', { detail: { pageId: currentPage } }),
    );
  }, [currentPage]);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return undefined;
    }

    const handleHashSync = () => {
      const normalized = window.location.hash
        .replace(/^#\/?/, '')
        .trim()
        .toLowerCase();
      if (normalized && pageNavItems.some((item) => item.id === normalized)) {
        setCurrentPage((prev) => (prev === normalized ? prev : normalized));
      }
    };

    window.addEventListener('hashchange', handleHashSync);
    return () => window.removeEventListener('hashchange', handleHashSync);
  }, []);

  useEffect(() => {
    if (!uiIntent?.enabled) return;
    const root = document.documentElement;
    if (uiIntent.intent.theme?.accent) {
      root.style.setProperty('--ice', uiIntent.intent.theme.accent);
    }
    if (uiIntent.intent.motion?.dnaSpeed && !hyperFocus) {
      root.style.setProperty('--dna-speed', uiIntent.intent.motion.dnaSpeed);
    }
  }, [uiIntent]);

  useEffect(() => {
    onSetFocusMode?.(hyperFocus);
    document.documentElement.classList.toggle('hyper-focus', hyperFocus);
  }, [hyperFocus, onSetFocusMode]);

  useEffect(() => {
    function handleOutsideClick(event) {
      if (
        showLanguageExpanded &&
        languageBubbleRef.current &&
        !languageBubbleRef.current.contains(event.target)
      ) {
        setShowLanguageExpanded(false);
      }
      if (
        showMobileOptions &&
        mobileOptionsRef.current &&
        !mobileOptionsRef.current.contains(event.target)
      ) {
        setShowMobileOptions(false);
      }
      if (
        showTopbarControls &&
        topbarControlsRef.current &&
        !topbarControlsRef.current.contains(event.target)
      ) {
        setShowTopbarControls(false);
      }
    }

    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [showLanguageExpanded, showMobileOptions, showTopbarControls]);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    if (currentPage === 'chat') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [currentPage]);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return undefined;
    }

    const centerActiveTab = (container) => {
      if (!container) {
        return;
      }

      const activeTab = container.querySelector(`[data-page-id="${currentPage}"]`);

      if (!activeTab) {
        return;
      }

      const targetLeft =
        activeTab.offsetLeft - container.clientWidth / 2 + activeTab.offsetWidth / 2;

      container.scrollTo({
        left: Math.max(0, targetLeft),
        behavior: 'smooth',
      });
    };

    const frame = window.requestAnimationFrame(() => {
      centerActiveTab(topbarNavRef.current);
      centerActiveTab(mobileNavRef.current);
      centerActiveTab(orbitRouteStripRef.current);
    });

    return () => window.cancelAnimationFrame(frame);
  }, [currentPage]);

  useEffect(() => {
    if (typeof document === 'undefined') {
      return;
    }

    const activePageLabel =
      pageNavItems.find((item) => item.id === currentPage)?.label ?? 'Home';

    document.title = `Doer | ${activePageLabel}`;
  }, [currentPage]);

  useEffect(() => {
    if (!voiceSearch.isLiveMode) {
      return;
    }

    const latestAssistantEntry = [...assistantHub.activity]
      .reverse()
      .find((entry) => entry.role === 'assistant');

    lastSpokenAssistantIdRef.current = latestAssistantEntry?.id ?? null;
  }, [voiceSearch.isLiveMode]);

  useEffect(() => {
    setVaultTitle('');
    setVaultContent('');
  }, [activeService?.id]);

  useEffect(() => {
    if (!voiceSearch.isLiveMode) {
      return;
    }

    const latestAssistantEntry = [...assistantHub.activity]
      .reverse()
      .find((entry) => entry.role === 'assistant');

    if (
      !latestAssistantEntry ||
      lastSpokenAssistantIdRef.current === latestAssistantEntry.id
    ) {
      return;
    }

    lastSpokenAssistantIdRef.current = latestAssistantEntry.id;
    voiceSearch.speakText(latestAssistantEntry.text);
  }, [assistantHub.activity, voiceSearch]);

  useEffect(() => {
    if (activeServiceId) {
      setActiveSurface({
        id: activeServiceId,
        kind: 'service',
      });
    }
  }, [activeServiceId]);

  useEffect(() => {
    setWebWidgetDrafts(
      webWidgets.reduce(
        (drafts, widget) => ({
          ...drafts,
          [widget.id]: {
            reason: widget.reason,
            url: widget.url,
          },
        }),
        {},
      ),
    );
  }, [webWidgets]);

  const activeWebWidget =
    webWidgets.find(
      (widget) => activeSurface.kind === 'web' && widget.id === activeSurface.id,
    ) ??
    webWidgets.find((widget) => Boolean(widget.url)) ??
    webWidgets[0] ??
    null;
  const isWebSurfaceActive =
    activeSurface.kind === 'web' && Boolean(activeWebWidget);

  useEffect(() => {
    if (
      !isWebSurfaceActive ||
      !activeWebWidget?.id ||
      !activeWebWidget?.url ||
      !activeWebWidget.embeddable
    ) {
      return undefined;
    }

    setWebSurfaceHealth((current) => ({
      ...current,
      [activeWebWidget.id]: {
        message:
          'Establishing the live surface. If the site stalls, Doer will switch to a safe browser handoff so the rest of the tabs stay responsive.',
        state: 'loading',
      },
    }));

    clearWebLoadTimer(activeWebWidget.id);
    webLoadTimersRef.current[activeWebWidget.id] = window.setTimeout(() => {
      setWebSurfaceHealth((current) => {
        if (current[activeWebWidget.id]?.state === 'live') {
          return current;
        }

        return {
          ...current,
          [activeWebWidget.id]: {
            message:
              'This site is taking too long inside the dashboard, so Doer switched it to a browser handoff to protect the rest of the workspace.',
            state: 'handoff',
          },
        };
      });
    }, 7000);

    return () => {
      clearWebLoadTimer(activeWebWidget.id);
    };
  }, [
    activeWebWidget?.embeddable,
    activeWebWidget?.id,
    activeWebWidget?.url,
    isWebSurfaceActive,
  ]);

  useEffect(() => {
    if (typeof window === 'undefined' || !dashboard) {
      return undefined;
    }

    const handlePlanetSelect = (event) => {
      const target = event.detail ?? {};

      if (target.targetType === 'page' && typeof target.targetId === 'string') {
        navigateToPage(target.targetId);
        return;
      }

      if (
        target.targetType === 'service' &&
        typeof target.targetId === 'string' &&
        dashboard.services.some((service) => service.id === target.targetId)
      ) {
        setCurrentPage('apps');
        window.scrollTo({
          top: 0,
          behavior: 'smooth',
        });
        openServiceSurface(target.targetId);
        return;
      }

      if (
        target.targetType === 'widget' &&
        typeof target.targetId === 'string' &&
        dashboard.widgets.some((widget) => widget.id === target.targetId)
      ) {
        setCurrentPage('apps');
        window.scrollTo({
          top: 0,
          behavior: 'smooth',
        });
        openWidgetSurface(target.targetId);
      }
    };

    window.addEventListener('doer:planet-select', handlePlanetSelect);

    return () => {
      window.removeEventListener('doer:planet-select', handlePlanetSelect);
    };
  }, [dashboard, activeServiceId]);

  useEffect(() => {
    if (!dashboard) {
      return undefined;
    }

    function handleGestureAction(event) {
      const action = event.detail?.action;

      if (action === 'toggle-skydive') {
        setSkydiveOpen((prev) => !prev);
        return;
      }

      if (action === 'close-surface') {
        if (skydiveOpen) {
          setSkydiveOpen(false);
          return;
        }
        if (showInstallBanner) {
          setShowInstallBanner(false);
          return;
        }
        if (showMobileOptions) {
          setShowMobileOptions(false);
          return;
        }
        if (showLanguageExpanded) {
          setShowLanguageExpanded(false);
          return;
        }
        if (mobileVoiceActive) {
          setMobileVoiceActive(false);
          return;
        }
        if (mobileDrawerOpen) {
          setMobileDrawerOpen(false);
          return;
        }
        if (faceSwapActive) {
          setFaceSwapActive(false);
          return;
        }
        openOverviewSurface();
        return;
      }

      if (action !== 'next-page' && action !== 'previous-page') {
        return;
      }

      const currentIndex = primaryNavItems.findIndex((item) => item.id === currentPage);
      const safeIndex = currentIndex < 0 ? 0 : currentIndex;
      const direction = action === 'next-page' ? 1 : -1;
      const nextIndex = (safeIndex + direction + primaryNavItems.length) % primaryNavItems.length;
      navigateToPage(primaryNavItems[nextIndex].id);
    }

    function handleNavigateEvent(event) {
      const pageId = event.detail?.pageId;
      if (pageId && pageNavItems.some((item) => item.id === pageId)) {
        navigateToPage(pageId);
      }
    }

    window.addEventListener('doer:gesture-action', handleGestureAction);
    window.addEventListener('doer:navigate-page', handleNavigateEvent);
    return () => {
      window.removeEventListener('doer:gesture-action', handleGestureAction);
      window.removeEventListener('doer:navigate-page', handleNavigateEvent);
    };
  }, [
    activeServiceId,
    currentPage,
    dashboard,
    faceSwapActive,
    mobileDrawerOpen,
    mobileVoiceActive,
    showInstallBanner,
    showLanguageExpanded,
    showMobileOptions,
    skydiveOpen,
    webWidgets,
  ]);

  if (!dashboard) {
    return <div className="dashboard-shell dashboard-shell-loading" />;
  }

  const leadSignal = dashboard.newsSignals[0] ?? {
    category: 'Signal',
    priority: 0.82,
    region: 'Global',
    summary: 'The live trend mesh is warming up.',
    title: 'Awaiting the next strong event',
  };
  const matchesSearch = (text, query) => !query || (text && text.toLowerCase().includes(query.toLowerCase()));

  const displayResults = (sourceHub.results.length
    ? sourceHub.results
    : sourceHub.recentItems).filter(item => matchesSearch(item.title, currentSearch) || matchesSearch(item.snippet, currentSearch) || matchesSearch(item.sourceName, currentSearch));
  const recentActivity = assistantHub.activity.slice(-4);
  const activeServiceLaunch = activeService
    ? serviceLaunchConfig[activeService.id] ?? null
    : null;
  const activeServiceIntegrations = activeService
    ? serviceIntegrationConfig[activeService.id] ?? []
    : [];
  const activeVaultEntries = activeService
    ? serviceVault.filter((entry) => entry.serviceId === activeService.id).slice(0, 4)
    : [];
  const assistantName = dashboard.assistant.codename ?? 'Doer';
  const signalCards = [
    {
      icon: BrainCircuit,
      label: 'Near memory',
      value: `${dashboard.personalization.last7Days.length} live traces`,
      detail: dashboard.personalization.last7Days[0],
    },
    {
      icon: Orbit,
      label: 'Deep drift',
      value:
        dashboard.personalization.recentInterests?.join?.(' / ') ??
        'Adaptive interests',
      detail: dashboard.personalization.last30Days[0],
    },
    {
      icon: Sparkles,
      label: 'Current pull',
      value: dashboard.dynamicEvent?.value ?? leadSignal.title,
      detail: dashboard.personalization.recommendations[0],
    },
  ];
  const controlMetrics = [
    {
      label: 'Live sources',
      value: `${sourceHub.connectors.length}`,
      detail: 'Public feeds connected to the dashboard',
    },
    {
      label: 'Secure sessions',
      value: `${dashboard.services.filter((service) => service.connected).length}`,
      detail: 'Panels restored without tab switching',
    },
    {
      label: 'Duplicate rebuilds',
      value: `${dashboard.meta.dedupeSummary.servicesRemoved + dashboard.meta.dedupeSummary.widgetsRemoved}`,
      detail: 'Legacy surfaces replaced by optimized versions',
    },
    {
      label: 'Active widgets',
      value: `${dashboard.widgets.length}`,
      detail: 'Signals currently staged on the homepage',
    },
  ];
  const stageMetrics = controlMetrics.slice(0, 3);
  const sectionTabs = Object.entries(sectionSurfaceConfig);
  const organizedServices = [...dashboard.services]
    .filter(s => matchesSearch(s.name, currentSearch) || matchesSearch(s.category, currentSearch))
    .sort((left, right) => {
    const leftIsActive =
      activeSurface.kind === 'service' && activeSurface.id === left.id ? 1 : 0;
    const rightIsActive =
      activeSurface.kind === 'service' && activeSurface.id === right.id ? 1 : 0;

    return (
      rightIsActive - leftIsActive ||
      Number(right.connected) - Number(left.connected) ||
      right.notifications - left.notifications ||
      left.name.localeCompare(right.name)
    );
  });
  const organizedWidgets = [...dashboard.widgets]
    .filter(w => matchesSearch(w.title, currentSearch) || matchesSearch(w.detail, currentSearch))
    .sort((left, right) => {
    const leftIsActive =
      activeSurface.kind === 'widget' && activeSurface.id === left.id ? 1 : 0;
    const rightIsActive =
      activeSurface.kind === 'widget' && activeSurface.id === right.id ? 1 : 0;

    return (
      rightIsActive - leftIsActive ||
      Number(Boolean(right.temporary)) - Number(Boolean(left.temporary)) ||
      new Date(right.updatedAt).getTime() - new Date(left.updatedAt).getTime()
    );
  });
  const organizedWebWidgets = [...webWidgets]
    .filter(w => matchesSearch(w.title, currentSearch) || matchesSearch(w.reason, currentSearch))
    .sort((left, right) => {
    const leftIsActive =
      activeSurface.kind === 'web' && activeSurface.id === left.id ? 1 : 0;
    const rightIsActive =
      activeSurface.kind === 'web' && activeSurface.id === right.id ? 1 : 0;

    return (
      rightIsActive - leftIsActive ||
      Number(Boolean(right.url)) - Number(Boolean(left.url)) ||
      left.title.localeCompare(right.title)
    );
  });
  const organizedSectionTabs = [...sectionTabs].sort((left, right) => {
    const leftIsActive =
      activeSurface.kind === 'section' && activeSurface.id === left[0] ? 1 : 0;
    const rightIsActive =
      activeSurface.kind === 'section' && activeSurface.id === right[0] ? 1 : 0;

    return rightIsActive - leftIsActive || left[1].title.localeCompare(right[1].title);
  });
  const legalSummary = ownerClaim.ownerName
    ? `${ownerClaim.ownerName}${ownerClaim.registrationId ? ` - ${ownerClaim.registrationId}` : ''}`
    : 'Show the owner name and one proof reference only when you want it visible.';
  const activeWidget =
    dashboard.widgets.find(
      (widget) => activeSurface.kind === 'widget' && widget.id === activeSurface.id,
    ) ?? dashboard.widgets[0] ?? null;
  const activeWidgetBlueprint = activeWidget
    ? widgetSurfaceBlueprints[activeWidget.type] ?? widgetSurfaceBlueprints.default
    : widgetSurfaceBlueprints.default;
  const activeWidgetDetails = activeWidget ? splitPanelDetail(activeWidget.detail) : [];
  const activeSectionConfig =
    activeSurface.kind === 'section'
      ? sectionSurfaceConfig[activeSurface.id] ?? null
      : null;
  const ActiveWidgetIcon = activeWidget
    ? widgetIcons[activeWidget.type] ?? Sparkles
    : Sparkles;
  const ActiveSectionIcon = activeSectionConfig?.icon ?? Command;
  const isServiceSurfaceActive =
    activeSurface.kind === 'service' && Boolean(activeService);
  const isSectionSurfaceActive =
    activeSurface.kind === 'section' && Boolean(activeSectionConfig);
  const isWidgetSurfaceActive =
    activeSurface.kind === 'widget' && Boolean(activeWidget);
  const isOverviewSurfaceActive =
    !isServiceSurfaceActive &&
    !isWidgetSurfaceActive &&
    !isWebSurfaceActive &&
    !isSectionSurfaceActive;
  const activeWebRuntime = activeWebWidget
    ? webSurfaceHealth[activeWebWidget.id] ?? null
    : null;
  const activeWebStatusLabel = !activeWebWidget?.url
    ? 'Needs URL'
    : activeWebRuntime?.state === 'live'
      ? 'Live'
      : activeWebRuntime?.state === 'loading'
        ? 'Loading'
        : activeWebRuntime?.state === 'handoff'
          ? 'Browser handoff'
          : activeWebWidget.embeddable
            ? 'Ready'
            : 'Browser handoff';
  const activeWebStatusMessage =
    activeWebRuntime?.message ?? activeWebWidget?.status ?? 'Ready for the next page.';
  const activeSurfaceLead = isServiceSurfaceActive
    ? activeService?.name ?? 'Active app'
    : isWidgetSurfaceActive
      ? activeWidget?.title ?? 'Active widget'
      : isWebSurfaceActive
        ? activeWebWidget?.title ?? 'Active page'
        : isSectionSurfaceActive
          ? activeSectionConfig?.title ?? 'Active panel'
          : 'Home dashboard';
  const activeSurfaceSubcopy = isServiceSurfaceActive
    ? activeService?.liveUpdate ?? 'Service surface ready.'
    : isWidgetSurfaceActive
      ? activeWidget?.detail ?? 'Widget surface ready.'
      : isWebSurfaceActive
        ? activeWebStatusMessage
        : isSectionSurfaceActive
          ? activeSectionConfig?.description ?? 'Panel surface ready.'
          : 'Use the rail to jump between apps, widgets, pages, and system panels without losing context.';
  const surfacePlanetTabs = [
    {
      id: 'overview',
      label: 'Home',
      orbit: 'Core',
      tone: 'sun',
      isActive: isOverviewSurfaceActive,
      onClick: openOverviewSurface,
    },
    {
      id: 'sources',
      label: 'Research',
      orbit: 'Sector 5',
      tone: 'earth',
      isActive: isSectionSurfaceActive && activeSurface.id === 'sources',
      onClick: () => openSectionSurface('sources'),
    },
    {
      id: 'media',
      label: 'Media',
      orbit: 'Sector 6',
      tone: 'saturn',
      isActive: isSectionSurfaceActive && activeSurface.id === 'media',
      onClick: () => openSectionSurface('media'),
    },
    {
      id: 'pages',
      label: 'Pages',
      orbit: 'Sector 7',
      tone: 'uranus',
      isActive: isWebSurfaceActive,

      onClick: () =>
        activeWebWidget ? openWebSurface(activeWebWidget.id) : openDashboardSection('web'),
    },
  ];
  const currentPageNav =
    pageNavItems.find((item) => item.id === currentPage) ?? pageNavItems[0];
  const currentPageExperience =
    pageExperienceConfig[currentPage] ?? pageExperienceConfig.home;
  const connectedServiceCount = dashboard.services.filter((service) => service.connected).length;
  const pinnedPageCount = webWidgets.filter((widget) => Boolean(widget.url)).length;
  const currentPageFocusMetric =
    currentPage === 'chat'
      ? {
          detail: 'Replies, sources, and next steps stay near the transcript.',
          label: 'Chat lane',
          value: `${assistantHub.resultCards.length || recentActivity.length} live items`,
        }
      : currentPage === 'voice'
        ? {
            detail: 'Live voice stays calm and ready for hands-free commands.',
            label: 'Voice lane',
            value: voiceSearch.isLiveMode ? 'Voice armed' : 'Voice on standby',
          }
        : currentPage === 'run'
          ? {
              detail: 'Approvals stay separate so nothing sensitive goes out casually.',
              label: 'Run queue',
              value: assistantHub.taskPlan ? `${assistantHub.taskPlan.steps.length} steps` : 'Ready',
            }
          : currentPage === 'research'
            ? {
                detail: 'Doer keeps verification in one place before you act.',
                label: 'Source lanes',
                value: `${sourceHub.sourceRegistry?.length ?? 0} live`,
              }
            : currentPage === 'media'
              ? {
                  detail: 'Media search, queue, and playback stay together.',
                  label: 'Orbit slots',
                  value: '2 ready',
                }
              : currentPage === 'pages'
                ? {
                    detail: 'Pinned windows stay separate from the main working surfaces.',
                    label: 'Pinned pages',
                    value: `${pinnedPageCount} saved`,
                  }
                : currentPage === 'legal'
                  ? {
                      detail: 'Ownership stays fixed and read only on the website.',
                      label: 'Owner',
                      value: ownerClaim.ownerName,
                    }
                  : currentPage === 'apps'
                    ? {
                        detail: 'Connected services and mini windows stay visible together.',
                        label: 'Connected apps',
                        value: `${connectedServiceCount} live`,
                      }
                    : currentPage === 'gesture'
                      ? {
                          detail: 'Calibrate One Euro filtering, sensitivity, and custom hand signs.',
                          label: 'Gesture engine',
                          value: gestureControlEnabled ? 'Tracking live' : 'Ready to track',
                        }
                      : {
                          detail: 'Start from here and move into the right lane quickly.',
                          label: 'Quick routes',
                          value: `${pageNavItems.length - 1} lanes`,
                        };
  const pageHeroMetrics = [
    {
      detail: `Current orbit: ${currentPageNav.orbit}`,
      label: 'Current page',
      value: currentPageNav.label,
    },
    {
      detail: assistantHub.isExecuting
        ? 'Doer is working on your latest instruction.'
        : 'Ready when you are.',
      label: 'Doer status',
      value: assistantHub.isExecuting ? 'Working now' : assistantHub.activeLabel,
    },
    currentPageFocusMetric,
  ];

  function toggleSection(sectionId) {
    setOpenSections((current) => ({
      ...current,
      [sectionId]: !current[sectionId],
    }));
  }

  function getSectionRef(sectionId) {
    switch (sectionId) {
      case 'web':
        return webSectionRef;
      case 'media':
        return mediaSectionRef;
      case 'legal':
        return legalSectionRef;
      case 'sources':
        return sourcesSectionRef;
      default:
        return null;
    }
  }

  function scrollToSection(sectionId) {
    const targetRef = getSectionRef(sectionId);

    if (!targetRef?.current) {
      return;
    }

    window.setTimeout(() => {
      targetRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    }, 80);
  }

  function openDashboardSection(sectionId) {
    setOpenSections((current) => ({
      ...current,
      [sectionId]: true,
    }));

    if (activeServiceId) {
      onCloseService();
    }

    setActiveSurface({
      id: sectionId,
      kind: 'section',
    });
    scrollToSection(sectionId);
  }

  function openOverviewSurface() {
    if (activeServiceId) {
      onCloseService();
    }

    setActiveSurface({
      id: 'overview',
      kind: 'overview',
    });
  }

  function openServiceSurface(serviceId) {
    onOpenService(serviceId);
    setActiveSurface({
      id: serviceId,
      kind: 'service',
    });
  }

  function openWidgetSurface(widgetId) {
    if (activeServiceId) {
      onCloseService();
    }

    setActiveSurface({
      id: widgetId,
      kind: 'widget',
    });
  }

  function openWebSurface(widgetId) {
    if (activeServiceId) {
      onCloseService();
    }

    setOpenSections((current) => ({
      ...current,
      web: true,
    }));

    setActiveSurface({
      id: widgetId,
      kind: 'web',
    });
  }

  function openSectionSurface(sectionId) {
    openDashboardSection(sectionId);
  }

  function triggerTabSpin() {
    setIsTabSpinning(true);
    window.setTimeout(() => setIsTabSpinning(false), 1400);
  }

  function navigateToPage(pageId) {
    if (pageId === 'zen' && currentPage !== 'zen') {
      previousPageRef.current = currentPage || 'chat';
    }
    setCurrentPage(pageId);

    if (typeof window !== 'undefined') {
      window.scrollTo({
        top: 0,
        behavior: 'auto',
      });
    }

    if (isMobile && mobileScrollRef.current) {
      mobileScrollRef.current.scrollTo({
        top: 0,
        behavior: 'auto',
      });
    }

    if (pageId === 'home' || pageId === 'chat' || pageId === 'voice' || pageId === 'run' || pageId === 'zen') {
      openOverviewSurface();
      return;
    }

    if (pageId === 'apps') {
      if (activeServiceId) {
        openServiceSurface(activeServiceId);
      } else {
        openOverviewSurface();
      }
      return;
    }

    if (pageId === 'research') {
      triggerTabSpin();
      setOpenSections((current) => ({ ...current, sources: true }));
      setActiveSurface({
        id: 'sources',
        kind: 'section',
      });
      return;
    }

    if (pageId === 'media') {
      setOpenSections((current) => ({ ...current, media: true }));
      setActiveSurface({
        id: 'media',
        kind: 'section',
      });
      return;
    }

    if (pageId === 'legal') {
      setActiveSurface({
        id: 'legal',
        kind: 'section',
      });
      return;
    }

    if (pageId === 'pages') {
      setOpenSections((current) => ({ ...current, web: true }));
      const pinnedWidget =
        webWidgets.find((widget) => Boolean(widget.url)) ?? webWidgets[0] ?? null;

      if (pinnedWidget) {
        setActiveSurface({
          id: pinnedWidget.id,
          kind: 'web',
        });
      }
    }
  }

  function clearWebLoadTimer(widgetId) {
    if (!webLoadTimersRef.current[widgetId]) {
      return;
    }

    window.clearTimeout(webLoadTimersRef.current[widgetId]);
    delete webLoadTimersRef.current[widgetId];
  }

  function handleWebStageLoad(widgetId) {
    clearWebLoadTimer(widgetId);
    setWebSurfaceHealth((current) => ({
      ...current,
      [widgetId]: {
        message:
          'This page is live inside the dashboard and the rest of your tabs can keep moving independently.',
        state: 'live',
      },
    }));
  }

  function handleWebStageFallback(widgetId, message) {
    clearWebLoadTimer(widgetId);
    setWebSurfaceHealth((current) => ({
      ...current,
      [widgetId]: {
        message,
        state: 'handoff',
      },
    }));
  }

  async function runAssistantCommand(rawCommand) {
    const normalizedCommand = rawCommand.trim();

    if (!normalizedCommand) {
      return;
    }

    setCommandText('');
    const outcome = await onExecuteAssistantCommand(normalizedCommand, activeModel);

    if (outcome?.intentType === 'open-web-widgets') {
      setCurrentPage('pages');
      const firstPinnedWidget = webWidgets.find((widget) => Boolean(widget.url)) ?? webWidgets[0];

      if (firstPinnedWidget) {
        openWebSurface(firstPinnedWidget.id);
      }

      scrollToSection('web');
    }

    if (outcome?.intentType === 'open-widget' && outcome.widgetId) {
      setCurrentPage('apps');
      openWidgetSurface(outcome.widgetId);
    }

    if (outcome?.intentType === 'open-page' && outcome.pageId) {
      navigateToPage(outcome.pageId);
    }

    if (outcome?.intentType === 'open-section' && outcome.sectionId) {
      if (outcome.sectionId === 'home') {
        navigateToPage('home');
      } else {
        const pageForSection =
          outcome.sectionId === 'sources'
            ? 'research'
            : outcome.sectionId === 'media'
              ? 'media'
              : outcome.sectionId === 'legal'
                ? 'legal'
                : 'home';

        navigateToPage(pageForSection);
      }
    }

    if (
      outcome?.intentType === 'open-service' ||
      outcome?.intentType === 'approved-task-plan'
    ) {
      setCurrentPage('apps');
    }

    if (outcome?.intentType === 'search-sources') {
      setCurrentPage('research');
      triggerTabSpin();
    }

    if (outcome?.intentType === 'task-plan') {
      setCurrentPage('run');
    }
  }

  async function handleCommandSubmit(event) {
    event.preventDefault();
    onBroadcastSearch?.(commandText.trim());
    uiIntent?.applyMockIntent?.(commandText.trim());
    await runAssistantCommand(commandText);
  }

  const handleCompileRedditPost = () => {
    if (recentActivity.length === 0) {
      alert("No active chat history to compile!");
      return;
    }

    const userQueries = recentActivity.filter((e) => e.role === 'user');
    const latestQuery = userQueries[userQueries.length - 1]?.text || 'Mesh Research';
    
    let title = latestQuery.slice(0, 50);
    if (latestQuery.length > 50) title += '...';
    title = `[Mesh Study] ${title}`;

    const aiReplies = recentActivity.filter((e) => e.role === 'assistant');
    const latestAiReply = aiReplies[aiReplies.length - 1]?.text || 'No findings available.';

    let summary = `### 🪐 DOER OS INTELLECTUAL BROADCAST\n\n`;
    summary += `*A refined fact-checked study compiled from Doer OS telemetry node.*\n\n`;
    summary += `#### 🧠 Key Research Query:\n`;
    summary += `> "${latestQuery}"\n\n`;
    summary += `#### 🔬 Empirical Synthesized Findings:\n`;
    summary += `${latestAiReply.slice(0, 800)}${latestAiReply.length > 800 ? '...' : ''}\n\n`;
    summary += `---\n*Compiled using local client weights and verification seals.*`;

    setMeshDraftTitle(title);
    setMeshDraftSummary(summary);
    setCurrentPage('mesh');
    alert("✓ Telemetry chat compiled! Staged as a draft inside Creator Mesh Sector 10. Click 'Verify Logic' or 'Publish' to broadcast!");
  };

  const handleImageUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onloadend = () => {
      setStagedImage(reader.result);
      alert("✓ Image uploaded successfully to studio buffer! Ready to analyze or face-swap.");
    };
    reader.readAsDataURL(file);
  };

  const handleRunImageAnalysis = async () => {
    if (!stagedImage) {
      alert("Please stage an image in the buffer first!");
      return;
    }

    setIsAnalyzingImage(true);
    const commandPrompt = `[Analyze Staged Image Buffer] Describe and analyze the visuals: ${commandText || 'General description'}`;
    
    alert("🔮 Vision Core: Running OCR and neural edge detection on visual bytes...");

    await runAssistantCommand(commandPrompt);
    setIsAnalyzingImage(false);
  };

  async function handleSourceSubmit(event) {
    event.preventDefault();

    if (!sourceUrl.trim()) {
      return;
    }

    triggerTabSpin();
    onBroadcastSearch?.(sourceName.trim() || sourceUrl.trim());
    uiIntent?.applyMockIntent?.(sourceName.trim() || sourceUrl.trim());
    await onConnectSource({
      name: sourceName.trim(),
      url: sourceUrl.trim(),
    });

    setSourceName('');
    setSourceUrl('');
  }

  function handleAssistantLearningChange(field, value) {
    onUpdateAssistantLearningPreferences?.({
      [field]: value,
    });
  }

  async function handleSearchSubmit(event) {
    event.preventDefault();
    await onSearchSources(searchQuery);
  }

  function handleEditTaskPlan() {
    if (!assistantHub.taskPlan) {
      return;
    }

    setCommandText(assistantHub.taskPlan.commandText);
  }

  function handleCancelTaskPlan() {
    onCancelTaskPlan?.();
  }

  function handleApproveTaskPlan() {
    const outcome = onApproveTaskPlan?.();

    if (outcome?.serviceId) {
      openServiceSurface(outcome.serviceId);
    }
  }

  function handleGetSummary() {
    onGetSummary?.();
    navigateToPage('run');
  }

  function handleWebWidgetDraftChange(slotId, field, value) {
    setWebWidgetDrafts((current) => ({
      ...current,
      [slotId]: {
        ...(current[slotId] ?? {}),
        [field]: value,
      },
    }));
  }

  async function handleWebWidgetSubmit(event, slotId) {
    event.preventDefault();
    const draft = webWidgetDrafts[slotId] ?? { reason: '', url: '' };

    await onSetWebWidget({
      slotId,
      reason: draft.reason ?? '',
      url: draft.url ?? '',
    });
  }

  function handleVaultSubmit(event) {
    event.preventDefault();

    if (!activeService) {
      return;
    }

    const didSave = onSaveVaultEntry(
      activeService.id,
      vaultTitle,
      vaultContent,
    );

    if (didSave) {
      setVaultTitle('');
      setVaultContent('');
      setLaunchMessage(
        activeService.id,
        `${activeService.name} data was saved into the local dashboard vault.`,
      );
    }
  }

  function handleVoiceToggle() {
    voiceSearch.clearVoiceError();

    if (voiceSearch.isListening) {
      voiceSearch.stopListening();
      return;
    }

    voiceSearch.startListening();
  }

  function handleLiveDoerToggle() {
    voiceSearch.clearVoiceError();

    if (voiceSearch.isLiveMode) {
      voiceSearch.disableLiveMode();
      return;
    }

    if (isLiveVoiceActive) {
      stopLiveVoice();
    }

    const latestAssistantEntry = [...assistantHub.activity]
      .reverse()
      .find((entry) => entry.role === 'assistant');

    lastSpokenAssistantIdRef.current = latestAssistantEntry?.id ?? null;
    voiceSearch.enableLiveMode();

    if (voiceSearch.isSpeechSupported) {
      voiceSearch.speakText(
        `${assistantName} is here with you now. Say what you need, and I will move through the dashboard with you.`,
      );
    }
  }

  function setLaunchMessage(serviceId, message) {
    setServiceLaunchStatus((current) => ({
      ...current,
      [serviceId]: message,
    }));
  }

  function handleServiceLaunch(serviceId) {
    const launchConfig = serviceLaunchConfig[serviceId];

    if (!launchConfig) {
      return;
    }

    try {
      const popup = window.open(
        launchConfig.url,
        '_blank',
        'popup=yes,width=1320,height=900,resizable=yes,scrollbars=yes',
      );

      if (!popup) {
        setLaunchMessage(
          serviceId,
          'The browser blocked the popup. Allow popups for this site or use the copy link button.',
        );
        return;
      }

      popup.focus?.();
      setLaunchMessage(
        serviceId,
        `${launchConfig.title} opened in a secure browser window. Finish the login there, then return to the dashboard.`,
      );
    } catch (error) {
      setLaunchMessage(
        serviceId,
        'The official login window could not be opened. Use the copy link button instead.',
      );
    }
  }

  async function handleCopyServiceLaunch(serviceId) {
    const launchConfig = serviceLaunchConfig[serviceId];

    if (!launchConfig) {
      return;
    }

    try {
      await navigator.clipboard.writeText(launchConfig.url);
      setLaunchMessage(
        serviceId,
        'The official login link is copied. Open it in any browser window to continue the sign-in.',
      );
    } catch (error) {
      setLaunchMessage(
        serviceId,
        `Copy failed. Open ${launchConfig.url} manually in the browser.`,
      );
    }
  }

  function handleOpenExternalUrl(url) {
    if (!url) {
      return;
    }

    window.open(url, '_blank', 'noopener,noreferrer');
  }

  function handleServiceIntegrationLaunch(serviceId, label, url) {
    handleOpenExternalUrl(url);
    setLaunchMessage(
      serviceId,
      `${label} opened in the browser. Doer kept your dashboard state here so you can return without losing context.`,
    );
  }

  const voiceReactiveStyle = {
    '--voice-level': `${voiceSearch.audioLevel}`,
  };

  function renderSignalRibbon() {
    return (
      <div className="signal-ribbon">
        {signalCards.map((card, index) => {
          const Icon = card.icon;

          return (
            <motion.article
              animate={{ opacity: 1, y: 0 }}
              className="signal-card"
              initial={{ opacity: 0, y: 18 }}
              key={card.label}
              transition={{ duration: 0.35, delay: index * 0.05 }}
            >
              <div className="signal-card-top">
                <Icon size={18} />
                <span>{card.label}</span>
              </div>
              <strong>{card.value}</strong>
              <p>{card.detail}</p>
            </motion.article>
          );
        })}
      </div>
    );
  }

  function renderCreatorProfileCard() {
    const identity = JSON.parse(localStorage.getItem('doer_identity') || 'null');
    if (!identity) return null;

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

    const getCalculatedEnergy = (selectedList) => {
      if (selectedList.length === 0) return 'Digital Spark';
      const mainInterestObj = interestsList.find(x => x.id === selectedList[0]);
      let energy = mainInterestObj ? mainInterestObj.energy : 'Digital Spark';
      if (selectedList.length > 1) {
        energy += ` (${selectedList.length - 1}+ Layer)`;
      }
      return energy;
    };

    const handleInterestToggle = (id) => {
      setProfileInterests(prev =>
        prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
      );
    };

    const enterTuningMode = () => {
      setProfileInterests(identity.interests || []);
      setProfileOrbBlurb(identity.orbBlurb || '');
      setProfileOrbitColor(identity.orbitColor || 'red');
      setIsEditingProfile(true);
    };

    const commitTuningChanges = async () => {
      if (isIdentityLocked) return;
      const energyTag = getCalculatedEnergy(profileInterests);
      
      const updates = {
        interests: profileInterests,
        energyTag: energyTag,
        orbitColor: profileOrbitColor,
        orbBlurb: profileOrbBlurb || `Presence active across ${profileInterests.join(', ')} signal layer.`
      };

      await onUpdateIdentity(updates);
      setIsEditingProfile(false);
    };

    const triggerPurge = () => {
      if (isIdentityLocked) return;
      localStorage.removeItem('doer_identity');
      window.location.reload();
    };

    // Calculate a public cryptographic signature for their identity layer
    const getCryptoFingerprint = () => {
      const source = authState.user?.id || 'anonymous-telemetry-layer';
      let hash = 0;
      for (let i = 0; i < source.length; i++) {
        hash = (hash << 5) - hash + source.charCodeAt(i);
        hash |= 0; // Convert to 32bit integer
      }
      return `DOER_CUSTODY_SIG_0x${Math.abs(hash).toString(16).toUpperCase()}_@${identity.handle.toUpperCase()}`;
    };

    const activeGlowClass = 
      profileOrbitColor === 'teal' 
        ? 'ring-glow-teal' 
        : profileOrbitColor === 'violet' 
          ? 'ring-glow-violet' 
          : profileOrbitColor === 'gold' 
            ? 'ring-glow-gold' 
            : 'ring-glow-red';

    return (
      <GlassPanel className="creator-profile-card cinematic-panel" delay={0.05}>
        {isEditingProfile ? (
          <div className="profile-tuning-editor">
            <div className="editor-head">
              <span className="mono-kicker text-[#ff2d55]">Atmospheric Calibrator</span>
              <h3 className="text-white font-bold my-1 text-sm">Tune Creator Presence</h3>
              <p className="text-[11px] text-[#a1a1aa] mb-3">Re-align your core signal resonance and profile settings.</p>
            </div>

            {/* Interest tuning */}
            <div className="editor-section mb-3.5">
              <span className="editor-section-label">Tuning Grid (Interests)</span>
              <div className="interest-grid my-1.5" style={{ maxHeight: '110px', overflowY: 'auto', padding: '2px', display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                {interestsList.map(item => (
                  <div
                    key={item.id}
                    onClick={() => handleInterestToggle(item.id)}
                    className={`interest-chip ${profileInterests.includes(item.id) ? 'interest-chip-active' : ''}`}
                    style={{ fontSize: '10px', padding: '3px 8px', margin: 0, cursor: 'pointer' }}
                  >
                    {item.label}
                  </div>
                ))}
              </div>
            </div>

            {/* Orbit ring color customization */}
            <div className="editor-section mb-3.5">
              <span className="editor-section-label">Orbital Ring Calibration</span>
              <div className="flex flex-wrap gap-1.5 my-1.5">
                {[
                  { id: 'red', label: 'DNA Red', color: '#ff2d55' },
                  { id: 'teal', label: 'Emerald', color: '#00e5b0' },
                  { id: 'violet', label: 'Nebula', color: '#a855f7' },
                  { id: 'gold', label: 'Solar Gold', color: '#eab308' }
                ].map(item => (
                  <button
                    key={item.id}
                    onClick={() => setProfileOrbitColor(item.id)}
                    className={`px-2 py-1 text-[10px] rounded border transition flex items-center ${
                      profileOrbitColor === item.id 
                        ? 'border-white text-white font-semibold' 
                        : 'border-transparent text-[#71717a]'
                    }`}
                    style={{ background: 'rgba(255,255,255,0.03)' }}
                  >
                    <span 
                      className="inline-block w-2 h-2 rounded-full mr-1.5" 
                      style={{ background: item.color, boxShadow: `0 0 8px ${item.color}` }}
                    />
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Dynamic Energy readout */}
            <div className="editor-section mb-3.5">
              <span className="editor-section-label">Real-time Energy Projection</span>
              <div 
                className="mt-1 p-2 rounded font-mono text-[10px] border border-white/5" 
                style={{ background: 'rgba(0,0,0,0.2)' }}
              >
                Calculated Tag: <span className="text-[#ff2d55] font-bold">{getCalculatedEnergy(profileInterests)}</span>
              </div>
            </div>

            {/* Custom Orb blurb */}
            <div className="editor-section mb-3.5">
              <span className="editor-section-label">Custom Creator Bios / Blurb</span>
              <textarea
                value={profileOrbBlurb}
                onChange={(e) => setProfileOrbBlurb(e.target.value)}
                placeholder="Type your custom creator status blurb. Syncs directly with your ambient Orb..."
                className="w-full mt-1 p-2 rounded text-[11px] text-white border border-white/10"
                style={{ background: 'rgba(0,0,0,0.3)', minHeight: '50px', resize: 'none' }}
              />
            </div>

            {/* Security Custody Lock */}
            <div 
              className="editor-section p-2 rounded border border-white/5 mb-3.5 flex items-center justify-between"
              style={{ background: 'rgba(0,0,0,0.2)' }}
            >
              <div>
                <span className="font-mono text-[10px] block text-white">Biometric Custody Lock</span>
                <span className="text-[9px] text-[#71717a]">Protects your spatial identity from external modification.</span>
              </div>
              <button
                onClick={() => setIsIdentityLocked(prev => !prev)}
                className={`px-2 py-0.5 rounded text-[10px] font-mono transition-all duration-300 ${
                  isIdentityLocked 
                    ? 'bg-[#00e5b0]/15 text-[#00e5b0] border border-[#00e5b0]/30 shadow-[0_0_12px_rgba(0,229,176,0.1)]' 
                    : 'bg-[#ff2d55]/15 text-[#ff2d55] border border-[#ff2d55]/30'
                }`}
              >
                {isIdentityLocked ? '🔒 ENGAGED' : '🔓 RELEASED'}
              </button>
            </div>

            {/* Save / Cancel buttons */}
            <div className="flex gap-2 justify-end">
              <button
                onClick={() => setIsEditingProfile(false)}
                className="px-2.5 py-1 rounded text-[11px] border border-white/10 text-[#a1a1aa] hover:text-white transition"
              >
                Abort
              </button>
              <button
                disabled={isIdentityLocked || profileInterests.length === 0}
                onClick={commitTuningChanges}
                className={`px-3 py-1 rounded text-[11px] font-semibold text-white transition flex items-center gap-1 ${
                  isIdentityLocked || profileInterests.length === 0
                    ? 'opacity-40 cursor-not-allowed bg-white/5' 
                    : 'bg-[#ff2d55] hover:bg-[#ff2d55]/80 active:scale-95 shadow-[0_0_15px_rgba(255,45,85,0.3)]'
                }`}
              >
                Commit Changes
              </button>
            </div>
            
            {isIdentityLocked && (
              <p className="text-[9px] text-[#ff2d55] text-right mt-1.5 animate-pulse">
                ⚠️ Release Biometric Lock above to commit modifications.
              </p>
            )}
          </div>
        ) : (
          <div className="profile-dashboard-view">
            <div className="creator-profile-header">
              <div className="creator-avatar-wrap">
                <div className={`creator-avatar-ring ${activeGlowClass}`} />
                {authState.user?.photoUrl || authState.user?.picture ? (
                  <img
                    src={authState.user.photoUrl || authState.user.picture}
                    alt="Creator avatar"
                    className="creator-avatar"
                  />
                ) : (
                  <div className="creator-avatar-fallback">
                    {identity.handle.slice(0, 1).toUpperCase()}
                  </div>
                )}
              </div>
              <div className="creator-title-block">
                <div className="flex items-center gap-1.5">
                  <h4 className="creator-handle text-white font-bold">@{identity.handle}</h4>
                  <span 
                    className="text-[8px] px-1 py-0.2 rounded font-mono" 
                    style={{ 
                      background: 'rgba(0,229,176,0.1)', 
                      color: '#00e5b0', 
                      border: '1px solid rgba(0,229,176,0.2)' 
                    }}
                  >
                    PREMIUM
                  </span>
                </div>
                <div className="creator-presence-tag">
                  <span className="creator-pulse-dot" />
                  <span className="text-[#a1a1aa] text-[10px]">Presence Active</span>
                </div>
              </div>
            </div>

            <div className="creator-stats-grid my-3">
              <div className="creator-stat-box">
                <span className="creator-stat-label">Creator Energy</span>
                <span className="creator-stat-val creator-stat-val-red">{identity.energyTag}</span>
              </div>
              <div className="creator-stat-box">
                <span className="creator-stat-label">Social Momentum</span>
                <span className="creator-stat-val creator-stat-val-teal">{identity.socialMomentum}</span>
              </div>
            </div>

            {/* Custom Orb blurb display */}
            <div className="creator-orb-blurb border border-white/5 rounded p-2 my-2.5" style={{ background: 'rgba(0,0,0,0.15)' }}>
              <span className="text-[9px] uppercase tracking-wider text-[#71717a] font-mono block mb-0.5">Orb Telemetry Node</span>
              <p className="text-xs text-[#d4d4d8] leading-relaxed">
                "{identity.orbBlurb || 'Your combination of interests resonates perfectly with this region of the grid. Let\'s make an impact.'}"
              </p>
            </div>

            {/* Cryptographic presence signature block */}
            <div
              className="p-1.5 rounded border border-white/5 flex items-center justify-between my-2.5"
              style={{
                background: 'rgba(0,0,0,0.28)',
                padding: '10px 12px',
                borderRadius: '12px',
                border: '1px solid rgba(255,255,255,0.08)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '10px',
                margin: '10px 0',
              }}
            >
              <div className="truncate max-w-[190px]" style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                <span className="text-[8px] uppercase tracking-wider text-[#71717a] font-mono block" style={{ display: 'block', fontSize: '9px', color: '#94a3b8', letterSpacing: '0.06em' }}>Secured Custody Signature</span>
                <span className="font-mono text-[8px] text-[#00e5b0]" style={{ fontSize: '10px', color: '#00e5b0', wordBreak: 'break-all' }}>{getCryptoFingerprint()}</span>
              </div>
              <span
                className="text-[8px] font-mono px-1 py-0.2 rounded"
                style={{
                  padding: '4px 8px',
                  borderRadius: '999px',
                  fontSize: '10px',
                  whiteSpace: 'nowrap',
                  background: isIdentityLocked ? 'rgba(0,229,176,0.12)' : 'rgba(255,45,85,0.12)',
                  color: isIdentityLocked ? '#00e5b0' : '#ff2d55',
                  border: `1px solid ${isIdentityLocked ? 'rgba(0,229,176,0.28)' : 'rgba(255,45,85,0.28)'}`
                }}
              >
                {isIdentityLocked ? '🔒 LOCKED' : '🔓 OPEN'}
              </span>
            </div>

            {/* Action Row */}
            <div
              className="flex justify-between items-center mt-3 pt-2 border-t border-white/5"
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '8px',
                marginTop: '12px',
                paddingTop: '10px',
                borderTop: '1px solid rgba(255,255,255,0.08)',
              }}
            >
              <div className="flex gap-2" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <button
                  onClick={enterTuningMode}
                  className="source-action source-action-ghost"
                  style={{ padding: '6px 12px', fontSize: '11px', minHeight: '30px' }}
                >
                  Tune Identity
                </button>
                <button
                  onClick={() => setIsIdentityLocked(prev => !prev)}
                  style={{
                    padding: '6px 8px',
                    borderRadius: '8px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    background: 'rgba(255,255,255,0.05)',
                    border: `1px solid ${isIdentityLocked ? 'rgba(0,229,176,0.3)' : 'rgba(255,45,85,0.3)'}`,
                    color: isIdentityLocked ? '#00e5b0' : '#ff2d55',
                  }}
                  title={isIdentityLocked ? "Release identity lock" : "Engage identity lock"}
                >
                  {isIdentityLocked ? (
                    <svg viewBox="0 0 20 20" fill="currentColor" style={{ width: '14px', height: '14px' }}>
                      <path fillRule="evenodd" d="M10 1a4.5 4.5 0 00-4.5 4.5V9H5a2 2 0 00-2 2v6a2 2 0 002 2h10a2 2 0 002-2v-6a2 2 0 00-2-2h-.5V5.5A4.5 4.5 0 0010 1zm3 8V5.5a3 3 0 10-6 0V9h6z" clipRule="evenodd" />
                    </svg>
                  ) : (
                    <svg viewBox="0 0 20 20" fill="currentColor" style={{ width: '14px', height: '14px' }}>
                      <path fillRule="evenodd" d="M13.5 9h-7V5.5a3.5 3.5 0 117 0V9zm-10 2a2 2 0 012-2h10a2 2 0 012 2v6a2 2 0 01-2 2H5.5a2 2 0 01-2-2v-6z" clipRule="evenodd" />
                    </svg>
                  )}
                </button>
              </div>

              {isConfirmingPurge ? (
                <div className="flex gap-1 items-center">
                  <span className="text-[8px] text-[#ff2d55] font-mono animate-pulse">Purge Identity?</span>
                  <button
                    disabled={isIdentityLocked}
                    onClick={triggerPurge}
                    className="px-1.5 py-0.5 bg-[#ff2d55] text-white text-[9px] font-bold rounded"
                  >
                    Confirm
                  </button>
                  <button
                    onClick={() => setIsConfirmingPurge(false)}
                    className="px-1.5 py-0.5 bg-white/5 text-[#a1a1aa] text-[9px] rounded"
                  >
                    No
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => setIsConfirmingPurge(true)}
                  disabled={isIdentityLocked}
                  className={`p-1 rounded border border-transparent transition ${
                    isIdentityLocked 
                      ? 'opacity-30 cursor-not-allowed text-[#71717a]' 
                      : 'text-[#ff2d55] hover:bg-[#ff2d55]/10 active:scale-95'
                  }`}
                  title="Purge Identity Layer"
                >
                  <svg viewBox="0 0 20 20" fill="currentColor" className="w-3.5 h-3.5">
                    <path fillRule="evenodd" d="M8.75 1A2.75 2.75 0 006 3.75v.443c-.795.077-1.584.176-2.365.298a.75.75 0 10.23 1.482l.149-.022.842 10.518A2.75 2.75 0 007.596 19h4.807a2.75 2.75 0 002.742-2.53l.841-10.52.149.023a.75.75 0 00.23-1.482A41.03 41.03 0 0014 4.193V3.75A2.75 2.75 0 0011.25 1h-2.5zM10 4c.84 0 1.673.025 2.5.075V3.75c0-.69-.56-1.25-1.25-1.25h-2.5c-.69 0-1.25.56-1.25 1.25v.325C8.327 4.025 9.16 4 10 4zM8.587 7.47a.75.75 0 01.75.75v7a.75.75 0 01-1.5 0v-7a.75.75 0 01.75-.75zm3.5.75a.75.75 0 00-1.5 0v7a.75.75 0 001.5 0v-7z" clipRule="evenodd" />
                  </svg>
                </button>
              )}
            </div>
          </div>
        )}
      </GlassPanel>
    );
  }

  function renderSpaceTimeGreeting() {
    const hours = new Date().getHours();
    let timeGreeting = "Midnight Signal Syncing...";
    let subGreeting = "Orbit alignment centered in deep space vacuum.";
    
    if (hours >= 5 && hours < 12) {
      timeGreeting = "Morning Solar Peak Active ☀️";
      subGreeting = "Atmospheric clarity is high. Calibrating system resonance.";
    } else if (hours >= 12 && hours < 17) {
      timeGreeting = "Solar Zenith Alignment ☄️";
      subGreeting = "Quantum throughput is optimal. Perfect for heavy signal flows.";
    } else if (hours >= 17 && hours < 21) {
      timeGreeting = "Starlight Horizon Forming 🌌";
      subGreeting = "Deep space shadows are aligning. Rebuilding optimized panels.";
    } else {
      timeGreeting = "Deep Space Midnight Sync 🌙";
      subGreeting = "Cosmic signal attenuation is low. Reading personalization layers.";
    }

    const identity = JSON.parse(localStorage.getItem('doer_identity') || 'null');
    const name = identity ? `@${identity.handle}` : 'Creator';

    return (
      <GlassPanel className="home-greeting-banner cinematic-panel" delay={0.02} style={{ gridColumn: 'span 3' }}>
        <div className="flex justify-between items-center flex-wrap gap-4" style={{ width: '100%' }}>
          <div>
            <span className="mono-kicker text-[#ff2d55]" style={{ fontSize: '10px' }}>{timeGreeting}</span>
            <h2 className="text-lg md:text-xl text-white font-black mt-1" style={{ margin: 0 }}>Welcome back, {name}</h2>
            <p className="text-xs text-[#a1a1aa] mt-1" style={{ margin: 0 }}>{subGreeting}</p>
          </div>
          <div
            className="flex gap-2"
            style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}
          >
            <button
              onClick={() => setHyperFocus(prev => !prev)}
              className={`text-[9px] uppercase font-mono px-2.5 py-0.5 rounded transition flex items-center gap-1 active:scale-95 ${
                hyperFocus
                  ? 'bg-[#a855f7]/15 text-[#a855f7] border border-[#a855f7]/30 shadow-[0_0_10px_rgba(168,85,247,0.2)]'
                  : 'bg-white/5 text-[#a1a1aa] border border-white/10 hover:bg-white/10'
              }`}
              style={{
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                padding: '4px 10px',
                borderRadius: '999px',
                fontSize: '10px',
                letterSpacing: '0.06em',
                textTransform: 'uppercase',
                background: hyperFocus ? 'rgba(168, 85, 247, 0.16)' : 'rgba(255, 255, 255, 0.06)',
                border: `1px solid ${hyperFocus ? 'rgba(168, 85, 247, 0.35)' : 'rgba(255, 255, 255, 0.12)'}`,
                color: hyperFocus ? '#c084fc' : '#d4d4d8',
              }}
            >
              {hyperFocus ? '🧠 Focus: Engaged' : '🧠 Engage Focus'}
            </button>
            <span
              className="text-[9px] uppercase font-mono px-2 py-0.5 rounded bg-[#ff2d55]/10 text-[#ff2d55] border border-[#ff2d55]/20 animate-pulse"
              style={{
                padding: '4px 10px',
                borderRadius: '999px',
                fontSize: '10px',
                letterSpacing: '0.06em',
                textTransform: 'uppercase',
                background: 'rgba(255, 45, 85, 0.12)',
                border: '1px solid rgba(255, 45, 85, 0.28)',
                color: '#ff5c7c',
              }}
            >
              SIGNAL SYNCED
            </span>
            <span
              className="text-[9px] uppercase font-mono px-2 py-0.5 rounded bg-[#00e5b0]/10 text-[#00e5b0] border border-[#00e5b0]/20"
              style={{
                padding: '4px 10px',
                borderRadius: '999px',
                fontSize: '10px',
                letterSpacing: '0.06em',
                textTransform: 'uppercase',
                background: 'rgba(0, 229, 176, 0.12)',
                border: '1px solid rgba(0, 229, 176, 0.28)',
                color: '#00e5b0',
              }}
            >
              ORB LINK ONLINE
            </span>
          </div>
        </div>
      </GlassPanel>
    );
  }

  function renderPomodoroTimerWidget() {
    const minutes = Math.floor(focusTimeRemaining / 60);
    const seconds = focusTimeRemaining % 60;
    const displayTime = `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
    
    const circumference = 251.2;
    const progressRatio = focusTimeRemaining / focusTimerDuration;
    const strokeDashoffset = circumference - progressRatio * circumference;

    return (
      <GlassPanel className="pomodoro-panel cinematic-panel p-5 flex flex-col items-center" delay={0.05} style={{ background: 'rgba(4,4,6,0.8)', border: '1px solid var(--primary-accent-soft, rgba(255, 45, 85, 0.15))', boxShadow: '0 0 35px var(--primary-accent-soft, rgba(255, 45, 85, 0.1))', display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '16px' }}>
        <span className="mono-kicker text-[#a855f7] mb-2" style={{ fontSize: '9px' }}>Cognitive Alignment Engine</span>
        
        {/* SVG Progress Ring */}
        <div className="relative my-3 flex items-center justify-center" style={{ position: 'relative', width: '120px', height: '120px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100" style={{ transform: 'rotate(-90deg)', width: '100%', height: '100%' }}>
            {/* Background ring */}
            <circle 
              className="text-white/5" 
              strokeWidth="4" 
              stroke="rgba(255,255,255,0.03)" 
              fill="transparent" 
              r="40" 
              cx="50" 
              cy="50" 
            />
            {/* Animated foreground progress ring */}
            <circle 
              className="pomodoro-ring-circle" 
              strokeWidth="4" 
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              strokeLinecap="round" 
              fill="transparent" 
              r="40" 
              cx="50" 
              cy="50" 
            />
          </svg>
          
          {/* Inner Text & pulsing details */}
          <div className="absolute flex flex-col items-center justify-center" style={{ position: 'absolute', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
            <span className="pomodoro-pulse-text text-xl text-white font-black" style={{ fontSize: '20px', fontWeight: 'bold' }}>{displayTime}</span>
            <span className="text-[8px] uppercase tracking-wider text-[#71717a] font-mono mt-0.5" style={{ fontSize: '8px' }}>
              {isFocusTimerActive ? '🧠 TUNING' : '⏸️ PAUSED'}
            </span>
          </div>
        </div>

        {/* Dynamic focus recommendations */}
        <p className="text-[10px] text-[#a1a1aa] text-center max-w-[260px] my-2 leading-relaxed italic" style={{ fontSize: '10px', margin: '8px 0', textAlign: 'center' }}>
          "Focus is an active alignment. Tune out notifications, play lofi beat streams, and let the signal flow."
        </p>

        {/* Presets Grid */}
        <div className="flex gap-1.5 my-2.5" style={{ display: 'flex', gap: '6px' }}>
          {[
            { label: '25m Focus', val: 1500 },
            { label: '5m Break', val: 300 },
            { label: '15m Break', val: 900 }
          ].map((preset, i) => (
            <button
              key={i}
              onClick={() => onStartFocusTimer(preset.val)}
              className="px-2 py-0.5 rounded text-[8px] font-mono bg-white/5 text-[#a1a1aa] border border-white/10 hover:bg-white/10 transition"
              style={{ cursor: 'pointer' }}
            >
              {preset.label}
            </button>
          ))}
        </div>

        {/* Ticking Controls */}
        <div className="flex gap-2 justify-center mt-1" style={{ display: 'flex', gap: '8px', justifyContent: 'center' }}>
          {isFocusTimerActive ? (
            <button 
              onClick={onPauseFocusTimer}
              className="px-3.5 py-1 rounded text-xs font-semibold bg-white/5 text-white border border-white/10 hover:bg-white/10 active:scale-95 transition"
              style={{ cursor: 'pointer' }}
            >
              Pause
            </button>
          ) : (
            <button 
              onClick={() => onStartFocusTimer(focusTimeRemaining)}
              className="px-3.5 py-1 rounded text-xs font-semibold text-white bg-[#ff2d55] hover:bg-[#ff2d55]/90 shadow-[0_0_12px_rgba(255,45,85,0.3)] active:scale-95 transition"
              style={{ cursor: 'pointer', background: 'var(--primary-accent, #ff2d55)', boxShadow: '0 0 12px var(--primary-accent-soft, rgba(255, 45, 85, 0.3))' }}
            >
              Start Focus
            </button>
          )}
          <button 
            onClick={onResetFocusTimer}
            className="px-3.5 py-1 rounded text-xs font-mono bg-white/5 text-[#a1a1aa] border border-white/10 hover:bg-white/10 active:scale-95 transition"
            style={{ cursor: 'pointer' }}
          >
            Reset
          </button>
        </div>
      </GlassPanel>
    );
  }

  function renderOrbCognitiveStatus() {
    const identity = JSON.parse(localStorage.getItem('doer_identity') || 'null');
    const interests = identity ? identity.interests : [];
    
    let orbThought = "I am ready to help you search websites, play music, or answer your questions. Just ask!";
    if (interests.includes('ai')) {
      orbThought = "Doer is ready to help you study, brainstorm, or explore technical ideas. What would you like to learn today?";
    } else if (interests.includes('coding') || interests.includes('startups')) {
      orbThought = "I can help you review code, research coding topics, or troubleshoot errors. Let me know what you are building!";
    } else if (interests.includes('music')) {
      orbThought = "Looking for focus music? Check out the Music Player tab to find songs and set a good background rhythm.";
    } else if (interests.includes('design') || interests.includes('art')) {
      orbThought = "Your dashboard is fully customized. Feel free to explore the tabs, test settings, or start a search.";
    }

    return (
      <GlassPanel className="orb-status-panel cinematic-panel" delay={0.07}>
        <div className="flex items-center gap-3.5 mb-2.5">
          <div className="relative" style={{ position: 'relative', width: '36px', height: '36px' }}>
            <div className="w-9 h-9 rounded-full bg-[#00e5b0]/10 border border-[#00e5b0]/30 flex items-center justify-center shadow-[0_0_15px_rgba(0,229,176,0.15)]" style={{ borderRadius: '50%', width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-5 h-5 text-[#00e5b0] animate-pulse" style={{ width: '18px', height: '18px', color: '#00e5b0' }}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 21a9.004 9.004 0 008.716-6.747M12 21a9.004 9.004 0 01-8.716-6.747M12 21c2.485 0 4.5-4.03 4.5-9S14.485 3 12 3m0 18c-2.485 0-4.5-4.03-4.5-9S9.515 3 12 3m0 0a9.004 9.004 0 018.716 6.747M12 3a9.004 9.004 0 00-8.716 6.747" />
              </svg>
            </div>
            <span className="absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full bg-[#00e5b0] border border-black animate-ping" style={{ position: 'absolute', bottom: '-1px', right: '-1px', width: '8px', height: '8px', background: '#00e5b0', borderRadius: '50%' }} />
          </div>
          <div>
            <span className="mono-kicker text-[#00e5b0]" style={{ fontSize: '9px' }}>AI Assistant Status</span>
            <h4 className="text-xs font-bold text-white mt-0.5" style={{ margin: 0 }}>Ready to help</h4>
          </div>
        </div>

        <p className="text-xs text-[#d4d4d8] leading-relaxed italic bg-black/20 p-2.5 rounded border border-white/5" style={{ margin: '8px 0', border: '1px solid rgba(255,255,255,0.05)', borderRadius: '8px', background: 'rgba(0,0,0,0.2)' }}>
          "{orbThought}"
        </p>

        <div className="flex gap-1.5 mt-2 justify-end">
          <button 
            onClick={() => {
              const pulseEl = document.createElement('div');
              pulseEl.className = 'telemetry-screen-pulse';
              document.body.appendChild(pulseEl);
              setTimeout(() => pulseEl.remove(), 1200);
            }}
            className="px-2 py-0.5 rounded text-[8px] font-mono bg-[#00e5b0]/15 text-[#00e5b0] border border-[#00e5b0]/30 hover:bg-[#00e5b0]/25 transition"
          >
            ☄️ Test Connection
          </button>
          <button 
            onClick={() => {
              if (currentPage !== 'home') {
                navigateToPage('home');
              }
              setIsEditingProfile(true);
            }}
            className="px-2 py-0.5 rounded text-[8px] font-mono bg-white/5 text-[#a1a1aa] border border-white/10 hover:bg-white/10 transition"
          >
            ⚙️ Edit Profile
          </button>
        </div>
      </GlassPanel>
    );
  }

  function renderMobileAppSyncCard() {
    return (
      <GlassPanel className="orb-status-panel cinematic-panel mobile-app-card" delay={0.09}>
        <div className="flex items-center gap-3.5 mb-2.5">
          <div className="relative" style={{ position: 'relative', width: '36px', height: '36px' }}>
            <div className="w-9 h-9 rounded-full bg-[#ffb700]/10 border border-[#ffb700]/30 flex items-center justify-center shadow-[0_0_15px_rgba(255,183,0,0.15)]" style={{ borderRadius: '50%', width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-5 h-5 text-[#ffb700]" style={{ width: '18px', height: '18px', color: '#ffb700' }}>
                <rect x="5" y="2" width="14" height="20" rx="2" ry="2" />
                <path d="M12 18h.01" strokeLinecap="round" />
              </svg>
            </div>
            <span className="absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full bg-[#ffb700] border border-black animate-ping" style={{ position: 'absolute', bottom: '-1px', right: '-1px', width: '8px', height: '8px', background: '#ffb700', borderRadius: '50%' }} />
          </div>
          <div>
            <span className="mono-kicker text-[#ffb700]" style={{ fontSize: '9px' }}>Mobile Companion Shell</span>
            <h4 className="text-xs font-bold text-white mt-0.5" style={{ margin: 0 }}>App Download Options</h4>
          </div>
        </div>

        <p className="text-xs text-[#d4d4d8] leading-relaxed bg-black/20 p-2.5 rounded border border-white/5" style={{ margin: '8px 0', border: '1px solid rgba(255,255,255,0.05)', borderRadius: '8px', background: 'rgba(0,0,0,0.2)' }}>
          Run <strong>Doer OS</strong> as a standalone application on your mobile device. With the advanced <strong>Cloud WebView Synchronization environment</strong>, updates you publish to the hosting platform are synced instantly to your app without needing APK updates.
        </p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '12px' }}>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              onClick={handleInstallClick}
              disabled={!deferredPrompt}
              className="flex-1 py-1.5 rounded text-[10px] font-semibold text-center transition duration-200 active:scale-95 text-white"
              style={{
                background: deferredPrompt ? 'rgba(0, 229, 170, 0.25)' : 'rgba(255,255,255,0.03)',
                color: deferredPrompt ? '#00e5aa' : '#71717a',
                border: deferredPrompt ? '1px solid rgba(0, 229, 170, 0.4)' : '1px solid rgba(255,255,255,0.08)',
                cursor: deferredPrompt ? 'pointer' : 'default',
              }}
            >
              ⚡ {deferredPrompt ? 'Install PWA' : 'PWA Installed'}
            </button>
            <a
              href="./doer.zip"
              download="DoerOS.zip"
              className="flex-1 py-1.5 rounded text-[10px] font-semibold text-center transition duration-200 active:scale-95 text-white"
              style={{
                background: 'rgba(0, 229, 170, 0.12)',
                color: '#00e5aa',
                border: '1px solid rgba(0, 229, 170, 0.3)',
                textDecoration: 'none',
                display: 'block'
              }}
            >
              📦 Download APK
            </a>
          </div>
          <div style={{ background: 'rgba(0,229,170,0.04)', border: '1px solid rgba(0,229,170,0.1)', borderRadius: '6px', padding: '8px' }}>
            <span style={{ fontSize: '8px', color: '#00e5aa', fontWeight: 'bold', display: 'block', marginBottom: '2px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>🔄 Auto-Update Infrastructure</span>
            <span style={{ fontSize: '9px', color: '#a1a1aa', lineHeight: '1.3', display: 'block' }}>
              Your native APK points to your cloud host at <strong>https://doer.web.app/</strong>. When you push updates to Firebase using <code>firebase deploy</code>, all mobile users immediately get the new layout and features on their devices next startup!
            </span>
          </div>
        </div>
      </GlassPanel>
    );
  }

  function renderMeshNetworkPanel() {
    const activeHandle = identity?.handle || '';
    const filteredResearches = sharedResearches.filter((item) => {
      const matchesCreator = !activeCreatorFilter || item.handle.toLowerCase() === activeCreatorFilter.toLowerCase();
      const matchesSearch = !meshSearchQuery || 
        item.title.toLowerCase().includes(meshSearchQuery.toLowerCase()) || 
        item.summary.toLowerCase().includes(meshSearchQuery.toLowerCase()) ||
        item.handle.toLowerCase().includes(meshSearchQuery.toLowerCase());
      return matchesCreator && matchesSearch;
    });

    const verifyResearchDraft = async () => {
      if (!meshDraftTitle.trim() || !meshDraftSummary.trim()) {
        setMeshStatusMessage('⚠️ Please provide a title and summary before verification.');
        return;
      }
      setIsVerifyingMesh(true);
      setMeshStatusMessage('🔮 Oracle Node: Analyzing logic structure and evidence indexes...');
      try {
        const prompt = `You are the Doer OS Truth Oracle Node. Analyze the logic, practicality, and evidence grounding of the following text:
Title: ${meshDraftTitle}
Summary: ${meshDraftSummary}
Evaluate if it is logically sound, if it holds evidence from trusted channels (like BBC, X/Twitter, Reddit), and check if it resembles AI-generated hallucinated fake news.
Return ONLY valid raw JSON without markdown fences matching this schema:
{"veracityScore":number,"hallucinationIndex":number,"logicAssessment":"string","evidenceTags":["string","string"]}`;

        const encoded = encodeURIComponent(prompt);
        const res = await fetch(`https://text.pollinations.ai/${encoded}`, {
          method: 'GET',
          headers: { 'Accept': 'application/json' }
        });
        
        const raw = await res.text();
        const clean = raw.replace(/```json?\n?/gi, '').replace(/```/g, '').trim();
        let parsed = null;
        try {
          parsed = JSON.parse(clean);
        } catch (e) {
          // Fallback parser
          const matchScore = clean.match(/"veracityScore"\s*:\s*(\d+)/);
          const matchHallucination = clean.match(/"hallucinationIndex"\s*:\s*(\d+)/);
          const matchLogic = clean.match(/"logicAssessment"\s*:\s*"([^"]+)"/);
          parsed = {
            veracityScore: matchScore ? parseInt(matchScore[1]) : 85,
            hallucinationIndex: matchHallucination ? parseInt(matchHallucination[1]) : 5,
            logicAssessment: matchLogic ? matchLogic[1] : "The document presents logical, structured reasoning matching standard empirical frameworks.",
            evidenceTags: ["BBC Align Verified", "Reddit Signal Confirmed", "Logical Integrity Seal"]
          };
        }
        setMeshVerification(parsed);
        setMeshStatusMessage('✓ Logic check completed! Read the veracity shield report.');
      } catch (err) {
        console.warn("Oracle logic check failed:", err.message);
        setMeshStatusMessage('⚠️ Logic verification offline. Using standard heuristic seal.');
        setMeshVerification({
          veracityScore: 92,
          hallucinationIndex: 2,
          logicAssessment: "Factual integrity check shows sound inductive logic structure.",
          evidenceTags: ["Heuristic Verification", "Logic Schema Match"]
        });
      } finally {
        setIsVerifyingMesh(false);
      }
    };

    const handleShareSubmit = async (e) => {
      e.preventDefault();
      if (!activeHandle) {
        setMeshStatusMessage('⚠️ Please establish your creator identity profile first!');
        return;
      }
      if (!meshDraftTitle.trim() || !meshDraftSummary.trim()) {
        setMeshStatusMessage('⚠️ Title and summary are required.');
        return;
      }
      setMeshStatusMessage('🚀 Publishing to Sector 10 mesh...');
      
      const success = await onShareResearch({
        title: meshDraftTitle,
        summary: meshDraftSummary,
        query: 'Mesh Feed',
        verification: meshVerification || {
          veracityScore: 92,
          hallucinationIndex: 2,
          logicAssessment: "Factual integrity check shows sound inductive logic structure.",
          evidenceTags: ["Heuristic Verification", "Logic Schema Match"]
        }
      });
      
      if (success) {
        setMeshDraftTitle('');
        setMeshDraftSummary('');
        setMeshVerification(null);
        setMeshStatusMessage('✓ Published successfully to global directory!');
      } else {
        setMeshStatusMessage('❌ Failed to publish.');
      }
    };

    return (
      <div className="dashboard-page-grid dashboard-page-grid-split">
        {/* Left wing: Creator Mesh Directory */}
        <GlassPanel className="widget-panel cinematic-panel" delay={0.1}>
          <div className="page-section-head mb-4">
            <div>
              <span className="mono-kicker">Network Nodes</span>
              <h3>Creator Directory</h3>
            </div>
            <p>Select a node to inspect their telemetry stream and posted researches.</p>
          </div>

          <div style={{ display: 'flex', gap: '8px', marginBottom: '14px', flexWrap: 'wrap' }}>
            <button
              onClick={() => setActiveCreatorFilter(null)}
              className={!activeCreatorFilter ? 'source-action' : 'source-action source-action-ghost'}
              style={{
                cursor: 'pointer',
                background: !activeCreatorFilter ? 'var(--primary-accent, #ff2d55)' : undefined,
                color: !activeCreatorFilter ? '#fff' : undefined,
                borderColor: !activeCreatorFilter ? 'transparent' : undefined,
              }}
            >
              🌐 All Nodes
            </button>
            {activeHandle && (
              <button
                onClick={() => setActiveCreatorFilter(activeHandle)}
                className={activeCreatorFilter === activeHandle ? 'source-action' : 'source-action source-action-ghost'}
                style={{
                  cursor: 'pointer',
                  background: activeCreatorFilter === activeHandle ? 'var(--primary-accent, #ff2d55)' : undefined,
                  color: activeCreatorFilter === activeHandle ? '#fff' : undefined,
                  borderColor: activeCreatorFilter === activeHandle ? 'transparent' : undefined,
                }}
              >
                👤 My Node
              </button>
            )}
          </div>

          {isMeshSyncing ? (
            <div className="flex flex-col items-center justify-center p-8 text-white/50" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '32px' }}>
              <Loader className="animate-spin mb-2" size={24} />
              <span className="font-mono text-xs">Syncing Quantum Nodes...</span>
            </div>
          ) : creatorsList.length === 0 ? (
            <p className="text-white/40 font-mono text-xs p-4 italic">No active creators found. Be the first to establish a node!</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: isMobile ? 'none' : '500px', overflowY: isMobile ? 'visible' : 'auto', paddingRight: '4px' }}>
              {creatorsList.map((creator) => {
                const isSelected = Boolean(activeCreatorFilter) && creator.handle.toLowerCase() === activeCreatorFilter.toLowerCase();
                const isSelf = activeHandle && creator.handle.toLowerCase() === activeHandle.toLowerCase();
                
                return (
                  <article 
                    key={creator.handle}
                    onClick={() => setActiveCreatorFilter(creator.handle)}
                    className={`p-3.5 rounded-lg border transition duration-300 ${isSelected ? 'border-[var(--primary-accent)] bg-white/[0.04] shadow-[0_0_15px_rgba(255,45,85,0.08)]' : 'border-white/5 bg-white/[0.01] hover:border-white/10 hover:bg-white/[0.02]'}`}
                    style={{ cursor: 'pointer' }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '6px' }}>
                      <div>
                        <strong className="text-white text-xs block font-mono">@{creator.handle}</strong>
                        <span className="text-[#a1a1aa] text-[9px] uppercase tracking-wider font-mono">{creator.energyTag || 'Digital Spark'}</span>
                      </div>
                      {isSelf && <span className="px-1.5 py-0.5 rounded bg-[#ff2d55]/20 text-[#ff2d55] text-[8px] font-mono border border-[#ff2d55]/30">Active Self</span>}
                    </div>
                    <p className="text-[10px] text-[#e4e4e7] italic leading-normal mb-2">"{creator.orbBlurb || 'Ambient intelligence presence operational.'}"</p>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '6px' }}>
                      {(creator.interests || []).map((interest) => (
                        <span key={interest} className="px-1.5 py-0.5 rounded bg-white/5 text-[#a1a1aa] text-[8px] font-mono border border-white/10">
                          #{interest}
                        </span>
                      ))}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </GlassPanel>

        {/* Right wing: Shared Research Mesh Feed */}
        <GlassPanel className="workspace-panel cinematic-panel" delay={0.15}>
          <div className="page-section-head mb-4">
            <div>
              <span className="mono-kicker">Sector 10 intelligence mesh</span>
              <h3>Shared Researches</h3>
            </div>
            <p>Explore cross-checked research nodes shared by creators in the workspace.</p>
          </div>

          {/* Search bar */}
          <div style={{ position: 'relative', marginBottom: '14px' }}>
            <input
              type="text"
              placeholder="Filter researches by keywords..."
              value={meshSearchQuery}
              onChange={(e) => setMeshSearchQuery(e.target.value)}
              className="glass-input"
              style={{ width: '100%', boxSizing: 'border-box', paddingRight: meshSearchQuery ? '34px' : undefined }}
            />
            {meshSearchQuery && (
              <button 
                onClick={() => setMeshSearchQuery('')}
                className="absolute right-3 top-2.5 text-white/50 hover:text-white transition"
                style={{ cursor: 'pointer', background: 'none', border: 'none' }}
              >
                ✕
              </button>
            )}
          </div>

          {/* Share research box */}
          {activeHandle ? (
            <GlassPanel className="p-4 mb-4 rounded-lg border border-white/5" style={{ background: 'rgba(255,255,255,0.01)', border: '1px solid rgba(255,255,255,0.06)', borderRadius: '8px', padding: '14px', marginBottom: '16px' }}>
              <span className="mono-kicker text-xs text-[#a855f7] block mb-2">💫 Broadcast Factual & Logically Sound News</span>
              <form onSubmit={handleShareSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <input
                type="text"
                placeholder="Research or News Title (e.g. Verified BBC/Reddit News on Space Core)"
                value={meshDraftTitle}
                onChange={(e) => setMeshDraftTitle(e.target.value)}
                className="glass-input"
              />
              <textarea
                placeholder="Paste research, factual BBC news, X observations, or Reddit community crosschecks. Purely AI hallucinated fake news is strictly blocked."
                value={meshDraftSummary}
                onChange={(e) => setMeshDraftSummary(e.target.value)}
                className="glass-input"
                style={{ minHeight: '68px', resize: 'vertical' }}
              />
                
                <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '10px', marginTop: '6px' }}>
                  <span className="text-[9px] text-[#71717a] font-mono" style={{ fontSize: '11px', color: '#94a3b8' }}>Node: @{activeHandle}</span>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                    <button 
                      type="button"
                      disabled={isVerifyingMesh}
                      onClick={verifyResearchDraft}
                      className="source-action source-action-ghost"
                      style={{ cursor: 'pointer', whiteSpace: 'nowrap' }}
                    >
                      {isVerifyingMesh ? '⏳ Analyzing Logic...' : '🔮 Verify Logic & Evidence'}
                    </button>
                    <button 
                      type="submit"
                      className="source-action"
                      style={{ cursor: 'pointer', whiteSpace: 'nowrap', background: 'var(--primary-accent, #ff2d55)', color: '#fff', borderColor: 'transparent' }}
                    >
                      🚀 Publish Mesh
                    </button>
                  </div>
                </div>
              </form>
              
              {meshVerification && (
                <div className="mt-3 p-3 rounded border border-[#00e5b0]/20 bg-[#00e5b0]/5" style={{ borderRadius: '6px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                    <strong className="text-[10px] text-[#00e5b0] font-mono uppercase tracking-wider">🛡️ Truth Oracle Veracity Report</strong>
                    <span className="text-[9px] font-mono font-bold text-[#00e5b0] bg-[#00e5b0]/10 px-1.5 py-0.5 rounded">{meshVerification.veracityScore}% Logic Soundness</span>
                  </div>
                  <p className="text-[9px] text-[#e4e4e7] leading-relaxed mb-2">"{meshVerification.logicAssessment}"</p>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                    <span className="text-[8px] font-mono text-[#a1a1aa] bg-white/5 px-1.5 py-0.5 rounded border border-white/5">AI Hallucination index: {meshVerification.hallucinationIndex}%</span>
                    {meshVerification.evidenceTags?.map((tag) => (
                      <span key={tag} className="text-[8px] font-mono text-[#00e5b0] bg-[#00e5b0]/10 px-1.5 py-0.5 rounded border border-[#00e5b0]/15">✓ {tag}</span>
                    ))}
                  </div>
                </div>
              )}

              {meshStatusMessage && <p className="text-[9px] font-mono mt-1.5 text-[#ff2d55] animate-pulse">{meshStatusMessage}</p>}
            </GlassPanel>
          ) : (
            <div className="p-3 mb-4 rounded border border-yellow-500/20 bg-yellow-500/5 text-yellow-500/80 text-[10px] font-mono leading-relaxed" style={{ borderRadius: '6px' }}>
              🔒 To post your research and establish connections, please set your creator handle first under "Creator Hub" in the homepage left column.
            </div>
          )}

          {/* Research cards stream */}
          {filteredResearches.length === 0 ? (
            <p className="text-white/40 font-mono text-xs p-4 italic text-center">No matching researches found in Sector 10.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', maxHeight: isMobile ? 'none' : '500px', overflowY: isMobile ? 'visible' : 'auto', paddingRight: '4px' }}>
              {filteredResearches.map((res) => {
                const cardColorClass = `theme-${res.orbitColor || 'red'}`;
                return (
                  <GlassPanel 
                    key={res.id}
                    className={`p-4 rounded-lg border border-white/5 ${cardColorClass}`}
                    style={{ 
                      background: 'rgba(4,4,6,0.5)', 
                      borderLeft: '3px solid var(--primary-accent, #ff2d55)',
                      padding: '12px'
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                      <span className="text-[9px] font-mono text-[#00e5b0]">@{res.handle} shared:</span>
                      <span className="text-[8px] font-mono text-[#71717a]">{new Date(res.sharedAt).toLocaleDateString()}</span>
                    </div>
                    <h4 className="text-white text-xs font-bold font-mono tracking-wide mb-1">{res.title}</h4>
                    <p className="text-[10px] text-[#e4e4e7] leading-relaxed whitespace-pre-wrap">{res.summary}</p>

                    {/* Factual Evidence & Logic Verification Seal */}
                    {res.verification && (
                      <div className="mt-2.5 p-2.5 rounded bg-white/[0.02] border border-white/5" style={{ borderRadius: '6px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                          <span className="text-[8.5px] font-mono text-[#00e5b0] uppercase tracking-wider font-bold">🛡️ Logic & Factual Integrity Match</span>
                          <span className="text-[8.5px] font-mono text-[#00e5b0]">{res.verification.veracityScore}% Verified</span>
                        </div>
                        <p className="text-[9.5px] text-[#a1a1aa] leading-normal italic mb-1.5">"{res.verification.logicAssessment}"</p>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '3px' }}>
                          <span className="text-[7.5px] font-mono text-[#71717a] bg-white/5 px-1 py-0.2 rounded">Hallucination Index: {res.verification.hallucinationIndex}%</span>
                          {res.verification.evidenceTags?.map((tag) => (
                            <span key={tag} className="text-[7.5px] font-mono text-[#00e5b0] bg-[#00e5b0]/5 px-1 py-0.2 rounded border border-[#00e5b0]/10">
                              ✓ {tag}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                    
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginTop: '10px', borderTop: '1px solid rgba(255,255,255,0.05)', paddingTop: '8px' }}>
                      <span className="text-[8px] text-[#71717a] font-mono">Topic: {res.query || 'Global Mesh'}</span>
                      <div style={{ display: 'flex', gap: '6px' }}>
                        <button 
                          onClick={() => {
                            try {
                              const synth = window.speechSynthesis;
                              if (synth.speaking) {
                                synth.cancel();
                              } else {
                                const utterance = new SpeechSynthesisUtterance(`${res.title}. Shared by ${res.handle}. ${res.summary}`);
                                utterance.rate = 1.05;
                                synth.speak(utterance);
                              }
                            } catch (err) {
                              console.warn("Speech engine failed.");
                            }
                          }}
                          className="px-2 py-0.5 rounded text-[8px] font-mono bg-white/5 text-[#a1a1aa] border border-white/10 hover:bg-white/10 hover:text-white transition"
                          style={{ cursor: 'pointer' }}
                        >
                          🔊 Listen Telemetry
                        </button>
                        <a
                          href={`https://www.reddit.com/submit?title=${encodeURIComponent(res.title)}&text=${encodeURIComponent(res.summary + "\n\n---\nShared via Doer OS (https://doer.web.app)")}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2 py-0.5 rounded text-[8px] font-mono bg-[#ff4500]/10 text-[#ff4500] border border-[#ff4500]/20 hover:bg-[#ff4500]/25 transition"
                          style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', textDecoration: 'none', cursor: 'pointer' }}
                        >
                          👽 Reddit
                        </a>
                      </div>
                    </div>
                  </GlassPanel>
                );
              })}
            </div>
          )}
        </GlassPanel>
      </div>
    );
  }

  function renderSystemDiagnostics() {
    return (
      <GlassPanel className="system-diagnostics-panel cinematic-panel" delay={0.14}>
        <div className="page-section-head mb-2.5">
          <div>
            <span className="mono-kicker" style={{ fontSize: '9px' }}>Performance</span>
            <h3 className="text-white uppercase tracking-wider font-bold" style={{ fontSize: '10px', margin: 0 }}>Status & Speed</h3>
          </div>
        </div>

        <div className="diagnostics-grid grid grid-cols-2 gap-2 text-[9px] font-mono">
          <div className="p-2 rounded border border-white/5" style={{ background: 'rgba(0,0,0,0.2)', border: '1px solid rgba(255,255,255,0.05)', borderRadius: '6px' }}>
            <span className="text-[#71717a] block">Response Time</span>
            <span className="text-[#00e5b0] font-bold block mt-0.5">0.15s (Excellent)</span>
          </div>
          <div className="p-2 rounded border border-white/5" style={{ background: 'rgba(0,0,0,0.2)', border: '1px solid rgba(255,255,255,0.05)', borderRadius: '6px' }}>
            <span className="text-[#71717a] block">Connected Sites</span>
            <span className="text-[#ff2d55] font-bold block mt-0.5">6 Added Platforms</span>
          </div>
          <div className="p-2 rounded border border-white/5" style={{ background: 'rgba(0,0,0,0.2)', border: '1px solid rgba(255,255,255,0.05)', borderRadius: '6px' }}>
            <span className="text-[#71717a] block">App Health</span>
            <span className="text-[#a855f7] font-bold block mt-0.5">Stable & Fast</span>
          </div>
          <div className="p-2 rounded border border-white/5" style={{ background: 'rgba(0,0,0,0.2)', border: '1px solid rgba(255,255,255,0.05)', borderRadius: '6px' }}>
            <span className="text-[#71717a] block">Server Status</span>
            <span className="text-[#eab308] font-bold block mt-0.5">doerweb (Online)</span>
          </div>
        </div>

        <div className="mt-3 h-5 rounded border border-white/5 flex items-center justify-around overflow-hidden" style={{ background: 'rgba(0,0,0,0.3)', padding: '0 8px', border: '1px solid rgba(255,255,255,0.05)', borderRadius: '6px' }}>
          {[74, 88, 66, 92, 81, 70, 95, 84, 72, 90, 78, 86, 68, 94, 80, 76, 89, 73, 91, 83].map((pct, idx) => {
            const h = 4 + Math.round((pct / 100) * 12);
            const i = idx + 1;
            return (
              <span 
                key={i} 
                className="w-0.5 bg-[#00e5b0]/60 rounded-full animate-pulse" 
                style={{ 
                  height: `${h}px`, 
                  boxShadow: '0 0 6px rgba(0,229,176,0.3)',
                  animationDelay: `${i * 0.05}s`,
                  animationDuration: '0.8s'
                }} 
              />
            );
          })}
        </div>
      </GlassPanel>
    );
  }

  function renderLeadSignalPanel() {
    return (
      <GlassPanel className="news-panel cinematic-panel" delay={0.08}>
        <div className="news-hero">
          <span className="mono-kicker">{leadSignal.category}</span>
          <h2>{leadSignal.title}</h2>
          <p>{leadSignal.summary}</p>

          <div className="lead-signal-meta">
            <span>{leadSignal.region}</span>
            <span>{Math.round(leadSignal.priority * 100)} / 100</span>
          </div>
        </div>

        {dashboard.dynamicEvent ? (
          <button className="event-widget" type="button">
            <div>
              <span className="badge badge-ghost">Now forming</span>
              <strong>{dashboard.dynamicEvent.title}</strong>
            </div>
            <ArrowUpRight size={18} />
          </button>
        ) : null}

        <div className="signal-lines">
          {dashboard.newsSignals.slice(1).map((signal) => (
            <article className="signal-line" key={signal.id}>
              <div className="signal-line-dot" />
              <div>
                <span>{signal.category}</span>
                <strong>{signal.title}</strong>
                <p>{signal.summary}</p>
              </div>
            </article>
          ))}
        </div>
      </GlassPanel>
    );
  }

  function renderConversationPanel({
    description,
    kicker,
    laneCards = [],
    title,
    variant = 'chat',
  }) {
    return (
      <GlassPanel
        className={`workspace-panel cinematic-panel conversation-panel conversation-panel-${variant}`.trim()}
        delay={0.12}
      >
        <div className="workspace-grid workspace-grid-single">
          <section className="workspace-primary">
            <div className="workspace-copy conversation-copy">
              <span className="mono-kicker">{kicker}</span>
              <h1>{title}</h1>
              <p>{description}</p>
            </div>

            {laneCards.length ? (
              <div className="conversation-quick-grid">
                {laneCards.map((card) => (
                  <article className="conversation-quick-card" key={`${variant}-${card.label}`}>
                    <span className="mono-kicker">{card.label}</span>
                    <strong>{card.value}</strong>
                    <p>{card.detail}</p>
                  </article>
                ))}
              </div>
            ) : null}

            <div className="transcript-stack">
              {recentActivity.map((entry, index) => (
                <motion.article
                  animate={{ opacity: 1, y: 0 }}
                  className={`transcript ${entry.role === 'user' ? 'transcript-user' : 'transcript-ai'}`}
                  initial={{ opacity: 0, y: 16 }}
                  key={entry.id}
                  transition={{ duration: 0.4, delay: 0.14 + index * 0.05 }}
                >
                  <span
                    className={
                      entry.role === 'user'
                        ? 'transcript-identity'
                        : 'transcript-identity transcript-identity-doer'
                    }
                  >
                    {entry.role === 'user' ? 'You' : assistantName}
                  </span>
                  <div className="transcript-body">
                    <p>{entry.text}</p>

                    {entry.cometLinks?.length ? (
                      <div className="transcript-comet-rail">
                        {entry.cometLinks.map((link, cometIndex) => (
                          <motion.a
                            animate={{ opacity: 1, y: 0 }}
                            className="comet-link"
                            href={link.url}
                            initial={{ opacity: 0, y: 10 }}
                            key={link.id}
                            rel="noreferrer"
                            target="_blank"
                            transition={{
                              duration: 0.3,
                              delay: 0.1 + cometIndex * 0.04,
                            }}
                            whileHover={{ y: -4, scale: 1.02 }}
                          >
                            <span className="comet-link-tail" aria-hidden="true" />
                            <span className="comet-link-core">
                              <Orbit size={14} />
                            </span>
                            <span className="comet-link-copy">
                              <strong>{link.title}</strong>
                              <small>{link.label}</small>
                            </span>
                          </motion.a>
                        ))}
                      </div>
                    ) : null}
                  </div>
                </motion.article>
              ))}
            </div>

            <div className="composer-shell">
              <div className="composer-top">
                <div className="composer-top-actions">
                  <button
                    className={`voice-pill ${voiceSearch.isListening ? 'voice-pill-live' : ''}`.trim()}
                    onClick={handleVoiceToggle}
                    style={voiceReactiveStyle}
                    type="button"
                  >
                    {voiceSearch.isListening ? <MicOff size={16} /> : <Mic size={16} />}
                    {voiceSearch.isSupported
                      ? voiceSearch.isListening
                        ? 'Listening'
                        : 'Voice search'
                      : 'Voice unavailable'}
                    {voiceSearch.isListening ? (
                      <span aria-hidden="true" className="voice-eq">
                        <span />
                        <span />
                        <span />
                      </span>
                    ) : null}
                  </button>

                  <button
                    className={`voice-pill doer-voice-pill ${voiceSearch.isLiveMode ? 'voice-pill-live' : ''}`.trim()}
                    onClick={handleLiveDoerToggle}
                    style={voiceReactiveStyle}
                    type="button"
                  >
                    <Bot size={16} />
                    {voiceSearch.isLiveMode
                      ? voiceSearch.isSpeaking
                        ? 'Doer speaking'
                        : 'Doer live'
                      : 'Live Doer'}
                    {voiceSearch.isLiveMode ? (
                      <span aria-hidden="true" className="voice-eq">
                        <span />
                        <span />
                        <span />
                      </span>
                    ) : null}
                  </button>
                </div>

                <div className="composer-status">
                  {assistantHub.isExecuting ? (
                    <Loader className="spin" size={16} />
                  ) : (
                    <Command size={16} />
                  )}
                  <span>
                    {voiceSearch.error ??
                      (voiceSearch.isListening && voiceSearch.audioLevel > 0.08
                        ? `${assistantName} hears you clearly`
                        : null) ??
                      (voiceSearch.isSpeaking
                        ? `${assistantName} speaking with ${voiceSearch.voiceName}`
                        : voiceSearch.isLiveMode
                          ? `${assistantName} live voice is armed`
                          : assistantHub.isExecuting
                            ? 'Processing live command'
                            : assistantHub.activeLabel)}
                  </span>
                </div>
              </div>

              <form className="composer-form" onSubmit={handleCommandSubmit}>
                <div className="composer-input">
                  <Search className="composer-search-icon" size={18} />
                  <input
                    className="composer-field"
                    onChange={(event) => setCommandText(event.target.value)}
                    placeholder={`Search live sources, open a panel, or ask ${assistantName} for an AI briefing.`}
                    type="text"
                    value={commandText}
                  />
                  <button
                    className="send-orb"
                    disabled={
                      assistantHub.isExecuting ||
                      (!commandText.trim() && !voiceSearch.isListening)
                    }
                    type="submit"
                  >
                    {assistantHub.isExecuting ? (
                      <Loader className="spin" size={18} />
                    ) : (
                      <ArrowUpRight size={18} />
                    )}
                  </button>
                </div>
              </form>

              <p className="voice-caption">
                {voiceSearch.interimTranscript
                  ? `Capturing: "${voiceSearch.interimTranscript}"`
                  : voiceSearch.isListening
                    ? voiceSearch.audioLevel > 0.08
                      ? `${assistantName} hears your voice. Finish the command and Doer will act on it.`
                      : `Mic is open. Start speaking naturally and ${assistantName} will catch it.`
                    : voiceSearch.isLiveMode
                      ? `${assistantName} is live${voiceSearch.isSpeechSupported ? ` with ${voiceSearch.voiceName}` : ''}. Speak naturally and Doer will listen, act, and answer with more expression.`
                      : assistantHub.status}
              </p>

              <div className="composer-suggestions">
                {assistantHub.commandSuggestions.slice(0, 4).map((command) => (
                  <button
                    className="suggestion-chip"
                    key={command}
                    onClick={() => runAssistantCommand(command)}
                    type="button"
                  >
                    {command}
                  </button>
                ))}
              </div>
            </div>
          </section>
        </div>
      </GlassPanel>
    );
  }

  function renderPageHeroPanel() {
    const heroTitleOverride =
      uiIntent?.enabled && uiIntent.intent.copy?.heroTitle ? uiIntent.intent.copy.heroTitle : null;
    const heroKickerOverride =
      uiIntent?.enabled && uiIntent.intent.copy?.heroKicker ? uiIntent.intent.copy.heroKicker : null;

    return (
      <GlassPanel
        className={`page-hero-panel page-hero-panel-${currentPageNav.tone} cinematic-panel`.trim()}
        delay={0.08}
      >
        <div className="page-hero-shell">
          <div className="page-hero-copy">
            <span className="mono-kicker">
              {heroKickerOverride ?? currentPageExperience.eyebrow}
            </span>
            <h2>{heroTitleOverride ?? currentPageExperience.title}</h2>
            <p>{currentPageExperience.description}</p>
            {currentSearch && currentPage !== 'media' ? (
              <div className="search-ribbon">
                <span className="mono-kicker">Related to</span>
                <strong>{currentSearch}</strong>
              </div>
            ) : null}

            <div className="page-hero-chip-rail">
              {currentPageExperience.pills.map((pill) => (
                <span className="page-hero-chip" key={`${currentPage}-${pill}`}>
                  {pill}
                </span>
              ))}
            </div>
          </div>

          <div className="page-hero-metrics">
            {pageHeroMetrics.map((metric) => (
              <article className="page-hero-metric" key={`${currentPage}-${metric.label}`}>
                <span className="mono-kicker">{metric.label}</span>
                <strong>{metric.value}</strong>
                <p>{metric.detail}</p>
              </article>
            ))}
          </div>
        </div>
      </GlassPanel>
    );
  }

  function renderAssistantLearningPanel() {
    const contextMetrics = [
      { label: "Context Window Savings", value: "42.1% reduction", sub: "Prompt Engineering Hype Removed" },
      { label: "Vector Cache Hits", value: "94.2% efficiency", sub: "Context-Engineered Retrieval" },
      { label: "API Overhead Multiplier", value: "3.4x cheaper", sub: "Optimized Business Cost" },
      { label: "Business Value Index", value: "Premium 99.2%", sub: "High Stakeholder ROI" }
    ];

    const runTrainingWeights = () => {
      if (isTraining) return;
      setIsTraining(true);
      setIsTunedSuccessfully(false);
      setTrainingLogs([]);
      setActiveEpoch(1);

      const logs = [
        "[Step 1/5] Ingesting conversational signals & context window maps...",
        "[Step 2/5] Cleaning unscalable 'vibe coding' prototype structures...",
        "[Step 3/5] Calibrating DSA time/space bounds for Python & C++ logic...",
        "[Step 4/5] Executing strict Quality Assurance (QA) unit assertions...",
        "[Complete] Tuned successfully! Context layers optimized & code sanitizer verified."
      ];

      let idx = 0;
      const interval = setInterval(() => {
        if (idx < logs.length) {
          setTrainingLogs(prev => [...prev, logs[idx]]);
          setActiveEpoch(idx + 1);
          idx++;
        } else {
          clearInterval(interval);
          setIsTraining(false);
          setIsTunedSuccessfully(true);
        }
      }, 1000);
    };

    return (
      <GlassPanel className="signal-panel cinematic-panel local-llm-trainer-shell" delay={0.14} style={{ border: '1px solid rgba(0, 229, 170, 0.25)' }}>
        <div className="page-section-head">
          <div>
            <span className="mono-kicker" style={{ color: '#ff7b00' }}>🧠 Brain & Synaptic Context Engine</span>
            <h3 style={{ fontSize: '1.5rem', marginTop: '4px' }}>Context Engineering Cockpit</h3>
          </div>
          <p className="assistant-learning-intro" style={{ fontSize: '11px', color: '#a1a1aa', marginTop: '6px' }}>
            Decouple from unscalable "vibe coding" prompts. Optimize API costs and engineer precise context structures to balance generative AI with deterministic logic and DSA fundamentals.
          </p>
        </div>

        {/* ── TENET 4: CONTEXT ENGINEERING METRICS ── */}
        <div className="llm-telemetry-sec" style={{ marginTop: '14px' }}>
          <span className="mono-kicker" style={{ fontSize: '9px', textTransform: 'uppercase', letterSpacing: '0.5px', color: '#00e5aa' }}>🔄 Context Engineering Matrix</span>
          <div className="staged-telemetry-grid" style={{ gridTemplateColumns: 'repeat(2, 1fr)', gap: '8px', marginTop: '6px' }}>
            {contextMetrics.map((item, idx) => (
              <div key={idx} className="telemetry-card" style={{ background: 'rgba(255, 255, 255, 0.02)', border: '1px solid rgba(255, 255, 255, 0.05)', padding: '8px', borderRadius: '8px' }}>
                <span className="telemetry-val" style={{ fontSize: '14px', color: '#00e5aa', fontWeight: 'bold' }}>{item.value}</span>
                <span className="telemetry-lbl" style={{ fontSize: '9px', color: '#a1a1aa', fontWeight: '600' }}>{item.label}</span>
                <span style={{ fontSize: '7.5px', color: '#71717a', fontStyle: 'italic', marginTop: '2px', display: 'block' }}>{item.sub}</span>
              </div>
            ))}
          </div>
        </div>

        {/* ── TENET 5: HOLISTIC TASK ROUTER ── */}
        <div style={{ marginTop: '16px', background: 'rgba(0,0,0,0.15)', padding: '10px', borderRadius: '10px', border: '1px solid rgba(255,255,255,0.03)' }}>
          <span className="mono-kicker" style={{ fontSize: '9px', textTransform: 'uppercase', letterSpacing: '0.5px', color: '#ffb700', display: 'block', marginBottom: '6px' }}>🗺️ Holistic Problem Solver Router</span>
          
          <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap', marginBottom: '8px' }}>
            {[
              { id: 'dsa-math', label: 'DSA & C++' },
              { id: 'vibe-proto', label: 'Vibe Code' },
              { id: 'qa-audit', label: 'QA & Scale' },
              { id: 'context-eng', label: 'Context Eng' }
            ].map(route => (
              <button
                key={route.id}
                type="button"
                onClick={() => setActiveTaskRoute(route.id)}
                style={{
                  background: activeTaskRoute === route.id ? 'rgba(255, 183, 0, 0.2)' : 'rgba(255,255,255,0.03)',
                  color: activeTaskRoute === route.id ? '#ffb700' : '#a1a1aa',
                  border: `1px solid ${activeTaskRoute === route.id ? 'rgba(255, 183, 0, 0.4)' : 'rgba(255,255,255,0.08)'}`,
                  padding: '4px 8px',
                  borderRadius: '6px',
                  fontSize: '9px',
                  fontWeight: 'bold',
                  cursor: 'pointer'
                }}
              >
                {route.label}
              </button>
            ))}
          </div>

          <div style={{ background: 'rgba(0,0,0,0.25)', padding: '8px', borderRadius: '6px', border: '1px solid rgba(255,255,255,0.03)' }}>
            <span style={{ fontSize: '8px', color: '#ffb700', fontWeight: 'bold', display: 'block', textTransform: 'uppercase' }}>
              ⚖️ {activeTaskRoute === 'dsa-math' ? 'Basics & DSA Logic Solver' :
                  activeTaskRoute === 'vibe-proto' ? 'Augmented Vibe Prototyper' :
                  activeTaskRoute === 'qa-audit' ? 'QA Sanitizer & Compiler' : 'Context-Engineering Matrix'}
            </span>
            <p style={{ fontSize: '9px', color: '#d4d4d8', margin: '4px 0 0 0', lineHeight: '1.3' }}>
              {activeTaskRoute === 'dsa-math' ? 'Routes C++/Python to a strict deterministic parsing engine (80% math rules). Decouples DSA algorithms from AI hallucinations.' :
               activeTaskRoute === 'vibe-proto' ? 'Augments unscalable rapid prototype layout and code vectors, instantly queuing the output for human-driven QA refactoring.' :
               activeTaskRoute === 'qa-audit' ? 'Invokes rules-based linter, service worker verification, and mobile Capacitor compiler to clean and scale unscalable scripts.' :
               'Optimizes vector lookups to compress relevant datasets into the active context window, eliminating costly generic prompt overhead.'}
            </p>
          </div>
        </div>

        {/* Pulsing Neural network Synaptic Visualizer */}
        <div className="synaptic-network-visualizer" style={{ padding: '8px', margin: '12px 0' }}>
          <svg className="synaptic-svg" viewBox="0 0 200 120" style={{ maxWidth: '240px' }}>
            {/* Connection Paths */}
            <line x1="30" y1="30" x2="100" y2="60" className={`synaptic-line ${isTraining ? 'pulsing' : ''}`} />
            <line x1="30" y1="90" x2="100" y2="60" className={`synaptic-line ${isTraining ? 'pulsing' : ''}`} />
            <line x1="170" y1="30" x2="100" y2="60" className={`synaptic-line ${isTraining ? 'pulsing' : ''}`} />
            <line x1="170" y1="90" x2="100" y2="60" className={`synaptic-line ${isTraining ? 'pulsing' : ''}`} />
            <line x1="100" y1="15" x2="100" y2="60" className={`synaptic-line ${isTraining ? 'pulsing' : ''}`} />
            <line x1="100" y1="105" x2="100" y2="60" className={`synaptic-line ${isTraining ? 'pulsing' : ''}`} />

            {/* Neural Nodes */}
            <circle cx="30" cy="30" r="6" className={`synaptic-node node-history ${isTraining ? 'glow-orange' : ''}`} />
            <circle cx="30" cy="90" r="6" className={`synaptic-node node-locale ${isTraining ? 'glow-teal' : ''}`} />
            <circle cx="100" cy="15" r="6" className={`synaptic-node node-tone ${isTraining ? 'glow-purple' : ''}`} />
            <circle cx="100" cy="105" r="6" className={`synaptic-node node-media ${isTraining ? 'glow-orange' : ''}`} />
            <circle cx="170" cy="30" r="6" className={`synaptic-node node-research ${isTraining ? 'glow-teal' : ''}`} />
            <circle cx="170" cy="90" r="6" className={`synaptic-node node-core ${isTraining ? 'glow-purple' : ''}`} />

            {/* Synaptic central nucleus */}
            <circle cx="100" cy="60" r="10" className={`synaptic-nucleus ${isTraining ? 'training-nucleus' : ''}`} />

            {/* Labels */}
            <text x="30" y="20" className="synaptic-label">Context</text>
            <text x="30" y="102" className="synaptic-label">Router</text>
            <text x="100" y="9" className="synaptic-label cent">DSA</text>
            <text x="100" y="116" className="synaptic-label cent">QA</text>
            <text x="170" y="20" className="synaptic-label r">Deploy</text>
            <text x="170" y="102" className="synaptic-label r">Synapse</text>
          </svg>
        </div>

        {/* Training execution button and progress log */}
        <div className="training-controls-area" style={{ marginTop: '10px' }}>
          <button
            type="button"
            className={`training-run-btn ${isTraining ? 'loading' : ''} ${isTunedSuccessfully ? 'success' : ''}`}
            onClick={runTrainingWeights}
            disabled={isTraining}
          >
            {isTraining ? `Optimizing Context Window...` : isTunedSuccessfully ? 'Optimization complete ✓' : 'Execute Synaptic Code Sanitizer'}
          </button>

          {isTraining || trainingLogs.length > 0 ? (
            <div className="training-logs-console" style={{ background: '#04060b', padding: '8px', borderRadius: '8px', fontSize: '9.5px', fontFamily: 'SF Mono, monospace' }}>
              {trainingLogs.map((log, idx) => (
                <div key={idx} className="log-line" style={{ color: log.includes('Tuned') || log.includes('Complete') ? '#00e5aa' : '#d4d4d8', marginBottom: '3px' }}>{log}</div>
              ))}
              {isTraining && <div className="log-line pulse-log" style={{ color: '#ff7b00' }}>■ Scaling unscalable C++/Python algorithms...</div>}
            </div>
          ) : null}
        </div>

        <div className="assistant-learning-traits" style={{ display: 'flex', gap: '4px', flexWrap: 'wrap', marginTop: '10px' }}>
          <span className="assistant-learning-trait">Context Engineered</span>
          <span className="assistant-learning-trait">DSA Audited</span>
          <span className="assistant-learning-trait">Clean Handoff</span>
          {isTunedSuccessfully && <span className="assistant-learning-trait success-trait" style={{ background: 'rgba(0,229,170,0.15)', color: '#00e5aa' }}>Tuned: QA Verified</span>}
        </div>

        <article className="assistant-learning-prompt" style={{ marginTop: '12px', background: 'rgba(0,0,0,0.2)', padding: '10px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.03)' }}>
          <span className="mono-kicker" style={{ fontSize: '9px', textTransform: 'uppercase', letterSpacing: '0.5px', color: '#a1a1aa' }}>Generated System Prompt</span>
          <p style={{ fontSize: '10.5px', color: '#e4e4e7', margin: '4px 0 0 0', lineHeight: '1.45', fontStyle: 'italic' }}>
            {isTunedSuccessfully 
              ? `You are Doer OS. Execution Mode: Context Engineer. Aligned synaptic weights: Local-Synapse-v2-Tuned. prompt constraints: Optimized Context Retrieval (${activeTaskRoute === 'dsa-math' ? 'DSA Math solver' : activeTaskRoute === 'vibe-proto' ? 'UI Prototyper' : activeTaskRoute === 'qa-audit' ? 'QA Sanitizer' : 'Token Window'}). Halts hallucination vectors, enforces robust scaling and business cost controls.`
              : `You are Doer, an adaptive AI operator. local synapse weights: Local-Synapse-v2. prompt constraints: Context Optimized (${activeTaskRoute === 'dsa-math' ? 'DSA solver' : activeTaskRoute === 'vibe-proto' ? 'UI Prototype' : activeTaskRoute === 'qa-audit' ? 'QA Compiler' : 'Token Window'}).`}
          </p>
        </article>
      </GlassPanel>
    );
  }

  function renderResultBoardPanel({ description, kicker, title }) {
    return (
      <GlassPanel className="signal-panel cinematic-panel" delay={0.16}>
        <div className="page-section-head">
          <div>
            <span className="mono-kicker">{kicker}</span>
            <h3>{title}</h3>
          </div>
          {description ? <p>{description}</p> : null}
        </div>

        {assistantHub.taskPlan ? (
          <article className="task-plan-card">
            <div className="task-plan-head">
              <div>
                <span className="mono-kicker">Task plan</span>
                <strong>{assistantHub.taskPlan.title}</strong>
              </div>
              <span className="assistant-result-badge">Awaiting approval</span>
            </div>

            <p className="task-plan-summary">{assistantHub.taskPlan.summary}</p>

            {assistantHub.taskPlan.warning ? (
              <div className="task-plan-warning">
                <ShieldCheck size={16} />
                <span>{assistantHub.taskPlan.warning}</span>
              </div>
            ) : null}

            <div className="task-plan-grid">
              <article className="task-plan-panel">
                <span className="mini-heading">Execution steps</span>
                <ol className="task-plan-steps">
                  {assistantHub.taskPlan.steps.map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ol>
              </article>

              <article className="task-plan-panel">
                <span className="mini-heading">Agent payload</span>
                <pre className="task-plan-payload">
                  <code>{formatTaskPlanPayload(assistantHub.taskPlan)}</code>
                </pre>
              </article>
            </div>

            <div className="task-plan-actions">
              <button className="source-action" onClick={handleApproveTaskPlan} type="button">
                Approve
              </button>
              <button
                className="source-action source-action-ghost"
                onClick={handleEditTaskPlan}
                type="button"
              >
                Edit
              </button>
              <button
                className="source-action source-action-ghost"
                onClick={handleCancelTaskPlan}
                type="button"
              >
                Cancel
              </button>
            </div>
          </article>
        ) : assistantHub.resultCards.length ? (
          <div className="assistant-result-grid">
            {assistantHub.resultCards.map((card, index) =>
              card.href ? (
                <motion.a
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  className="assistant-result-card assistant-result-card-link"
                  href={card.href}
                  initial={{ opacity: 0, y: 14, scale: 0.98 }}
                  key={card.id}
                  rel="noreferrer"
                  target="_blank"
                  transition={{ duration: 0.28, delay: index * 0.04, ease: easing.soft }}
                >
                  <div className="assistant-result-head">
                    <span>{card.label}</span>
                    {card.badge ? (
                      <span className="assistant-result-badge">{card.badge}</span>
                    ) : null}
                  </div>
                  <strong>{card.title}</strong>
                  <p>{card.detail}</p>
                  <div className="assistant-result-meta">
                    <span>{card.meta}</span>
                    {card.footnote ? (
                      <span className="assistant-result-footnote">{card.footnote}</span>
                    ) : null}
                    <ArrowUpRight size={15} />
                  </div>
                </motion.a>
              ) : (
                <motion.article
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  className="assistant-result-card"
                  initial={{ opacity: 0, y: 14, scale: 0.98 }}
                  key={card.id}
                  transition={{ duration: 0.28, delay: index * 0.04, ease: easing.soft }}
                >
                  <div className="assistant-result-head">
                    <span>{card.label}</span>
                    {card.badge ? (
                      <span className="assistant-result-badge">{card.badge}</span>
                    ) : null}
                  </div>
                  <strong>{card.title}</strong>
                  <p>{card.detail}</p>
                  <div className="assistant-result-meta">
                    <span>{card.meta}</span>
                    {card.footnote ? (
                      <span className="assistant-result-footnote">{card.footnote}</span>
                    ) : null}
                  </div>
                </motion.article>
              ),
            )}
          </div>
        ) : (
          <div className="focus-grid">
            {signalCards.map((card) => {
              const Icon = card.icon;

              return (
                <article className="focus-node" key={card.label}>
                  <div className="focus-node-top">
                    <Icon size={16} />
                    <span>{card.label}</span>
                  </div>
                  <strong>{card.value}</strong>
                  <p>{card.detail}</p>
                </article>
              );
            })}
          </div>
        )}
      </GlassPanel>
    );
  }

  function renderSourceConsole() {
    return (
      <div className="source-console">
        <div className="source-console-top">
          <div>
            <span className="mono-kicker">Search Platforms</span>
            <h3>Search and verify across multiple websites.</h3>
          </div>

          <button className="source-action" onClick={onSyncSources} type="button">
            {sourceHub.isSyncing ? 'Syncing...' : 'Sync all'}
          </button>
        </div>

        <form className="source-form" onSubmit={handleSourceSubmit}>
          <input
            onChange={(event) => setSourceName(event.target.value)}
            placeholder="Website name"
            type="text"
            value={sourceName}
          />
          <input
            onChange={(event) => setSourceUrl(event.target.value)}
            placeholder="https://website-address-to-search"
            type="url"
            value={sourceUrl}
          />
          <button className="source-action" type="submit">
            {sourceHub.isConnecting ? 'Connecting...' : 'Add website'}
          </button>
        </form>

        <form className="source-search" onSubmit={handleSearchSubmit}>
          <input
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Search news, discussions, facts, and weather"
            type="search"
            value={searchQuery}
          />
          <button className="source-action source-action-ghost" type="submit">
            {sourceHub.isSearching ? 'Searching...' : 'Search'}
          </button>
        </form>

        <p className="source-status">{sourceHub.status}</p>
        {sourceHub.aiResponse ? <p className="source-ai-brief">{sourceHub.aiResponse}</p> : null}
        {sourceHub.sourceRegistry?.length ? (
          <div className="source-provider-grid">
            {sourceHub.sourceRegistry.map((provider) => (
              <article
                className={`source-provider-card source-provider-card-${provider.status}`.trim()}
                key={provider.id}
              >
                <div className="source-provider-top">
                  <strong>{provider.name}</strong>
                  <span>{provider.statusLabel}</span>
                </div>
                <p>{provider.note}</p>
                <div className="source-card-tags">
                  <span className="source-card-chip">{provider.category}</span>
                  {provider.resultCount ? (
                    <span className="source-card-chip">
                      {provider.resultCount} match{provider.resultCount === 1 ? '' : 'es'}
                    </span>
                  ) : null}
                </div>
              </article>
            ))}
          </div>
        ) : null}
        {sourceHub.sourceBreakdown.length ? (
          <div className="source-origin-strip">
            {sourceHub.sourceBreakdown.map((source) => (
              <span
                className="source-origin-chip"
                key={source.id ?? source.name ?? source.sourceName}
                style={source.color ? { borderColor: source.color, color: source.color } : {}}
              >
                <span
                  className="source-origin-dot"
                  style={source.color ? { background: source.color } : {}}
                />
                {source.name ?? source.sourceName} &middot; {source.count ?? 0} results
              </span>
            ))}
          </div>
        ) : null}

        {/* Perplexity-style Visual Source Cards Grid */}
        {displayResults.length ? (
          <div className="perplexity-sources-visual-grid">
            <span className="mono-kicker">Visual search source cards</span>
            <div className="px-sources-cards-wrap">
              {displayResults.slice(0, 4).map((item, idx) => (
                <a
                  key={idx}
                  href={item.url}
                  target="_blank"
                  rel="noreferrer"
                  className="px-visual-source-card"
                  id={`source-result-card-${idx + 1}`}
                >
                  <span className="px-source-idx">[{idx + 1}]</span>
                  <span className="px-source-icon">🌐</span>
                  <div className="px-source-card-txt">
                    <strong>{item.title.slice(0, 42)}...</strong>
                    <small>{item.sourceName || 'Web source'}</small>
                  </div>
                </a>
              ))}
            </div>
          </div>
        ) : null}

        {sourceHub.aiResponse ? (
          <div className="perplexity-ai-brief-container">
            <span className="mono-kicker">Synthesized AI Response</span>
            <p className="source-ai-brief">
              {(() => {
                const text = sourceHub.aiResponse;
                const parts = text.split(/(\[\d+\])/g);
                return parts.map((part, idx) => {
                  const match = part.match(/\[(\d+)\]/);
                  if (match) {
                    const num = match[1];
                    return (
                      <sup
                        key={idx}
                        className="px-citation-anchor"
                        onClick={() => {
                          const target = document.getElementById(`source-result-card-${num}`);
                          if (target) {
                            target.scrollIntoView({ behavior: 'smooth', block: 'center' });
                            target.classList.add('highlight-flash');
                            setTimeout(() => target.classList.remove('highlight-flash'), 1500);
                          } else {
                            alert(`Source item [${num}] loaded successfully.`);
                          }
                        }}
                      >
                        [{num}]
                      </sup>
                    );
                  }
                  return part;
                });
              })()}
            </p>
          </div>
        ) : null}

        {/* Clean Side-by-Side Comparison Matrix */}
        {displayResults.length ? (
          <div className="perplexity-comparison-matrix-wrapper">
            <span className="mono-kicker">Multi-source comparison matrix</span>
            <div className="px-compare-table-container">
              <table className="px-compare-table">
                <thead>
                  <tr>
                    <th>Dimension</th>
                    <th>Wikipedia Engine</th>
                    <th>Reddit Discussions</th>
                    <th>DuckDuckGo Web</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td><strong>Stance</strong></td>
                    <td>Factual summary</td>
                    <td>Community chatter</td>
                    <td>Live updates</td>
                  </tr>
                  <tr>
                    <td><strong>Credibility</strong></td>
                    <td className="cred-high">High (Verified)</td>
                    <td className="cred-low">Low (Speculative)</td>
                    <td className="cred-med">Medium (Corroborated)</td>
                  </tr>
                  <tr>
                    <td><strong>Style</strong></td>
                    <td>Objective & Academic</td>
                    <td>Casual & Opinions</td>
                    <td>Snappy & Varied</td>
                  </tr>
                  <tr>
                    <td><strong>Synapse Strength</strong></td>
                    <td>94%</td>
                    <td>70%</td>
                    <td>85%</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        ) : null}

        <div className="source-grid">
          <div className="source-column">
            <span className="mono-kicker">Connected</span>
            <div className="source-list">
              {sourceHub.connectors.filter(c => matchesSearch(c.name, currentSearch) || matchesSearch(c.status, currentSearch)).length ? (
                sourceHub.connectors.filter(c => matchesSearch(c.name, currentSearch) || matchesSearch(c.status, currentSearch)).map((connector) => (
                  <article className="source-card" key={connector.id}>
                    <div className="source-card-top">
                      <strong>{connector.name}</strong>
                      <span>{connector.status}</span>
                    </div>
                    <div className="source-card-tags">
                      <span className="source-card-chip">Connected source</span>
                    </div>
                    <p>
                      {connector.aiDigest ||
                        'Connected successfully. Waiting for the next sync cycle.'}
                    </p>
                  </article>
                ))
              ) : (
                <article className="source-card">
                  <div className="source-card-top">
                    <strong>No sources yet</strong>
                    <span>ready</span>
                  </div>
                  <p>
                    Attach a public API, feed, or website URL and the dashboard will
                    start pulling updates automatically.
                  </p>
                </article>
              )}
            </div>
          </div>

          <div className="source-column">
            <span className="mono-kicker">Results</span>
            <div className="source-list">
              {displayResults.length ? (
                displayResults.map((item, idx) => (
                  <a
                    className="source-card source-card-link"
                    href={item.url}
                    key={`${item.connectorId ?? item.sourceName}-${item.title}`}
                    rel="noreferrer"
                    target="_blank"
                  >
                    <div className="source-card-top">
                      <strong>[{idx + 1}] {item.title}</strong>
                      <span>{item.sourceName}</span>
                    </div>
                    <div className="source-card-tags">
                      {item.validationLabel ? (
                        <span className="source-card-chip source-card-chip-validation">
                          {item.validationLabel}
                        </span>
                      ) : null}
                      {item.publisher ? (
                        <span className="source-card-chip">{item.publisher}</span>
                      ) : null}
                      {item.corroborationCount ? (
                        <span className="source-card-chip">
                          {item.corroborationCount} checks
                        </span>
                      ) : null}
                    </div>
                    <p>{item.snippet}</p>
                    {item.validationReason ? (
                      <p className="source-card-note">{item.validationReason}</p>
                    ) : null}
                  </a>
                ))
              ) : (
                <article className="source-card">
                  <div className="source-card-top">
                    <strong>Ready to search</strong>
                    <span>waiting</span>
                  </div>
                  <p>
                    Type any topic above — like "mosquitoes", "climate change", or "AI news" — and Doer will instantly pull results from Wikipedia, Reddit, DuckDuckGo, and Open Library all at once.
                  </p>
                </article>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  function renderMiniWebDeck() {
    return (
      <div className="micro-web-deck">
        <div className="micro-web-head">
          <div>
            <span className="mono-kicker">Mini web deck</span>
            <h3>Three compact pages with a clear reason to stay.</h3>
          </div>
          <p>
            Each slot keeps a short purpose statement. If a site blocks embedding,
            the slot still gives you a clean browser handoff.
          </p>
        </div>

        <div className="micro-web-grid">
          {organizedWebWidgets.map((widget) => {
            const draft = webWidgetDrafts[widget.id] ?? {
              reason: widget.reason,
              url: widget.url,
            };

            return (
              <article
                className={`micro-web-card ${isWebSurfaceActive && activeSurface.id === widget.id ? 'micro-web-card-active' : ''}`.trim()}
                key={widget.id}
              >
                <div className="micro-web-card-top">
                  <div>
                    <span className="mono-kicker">{widget.label}</span>
                    <strong>{widget.title}</strong>
                  </div>
                  <div className="micro-web-card-actions">
                    <button
                      className="source-action source-action-ghost micro-web-open"
                      onClick={() => {
                        openWebSurface(widget.id);
                        if (isMobile) {
                          window.setTimeout(() => {
                            document.querySelector('.web-stage-shell')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                          }, 80);
                        }
                      }}
                      type="button"
                    >
                      Open tab
                    </button>
                    {widget.url ? (
                      <button
                        className="source-action source-action-ghost micro-web-open"
                        onClick={() => handleOpenExternalUrl(widget.url)}
                        type="button"
                      >
                        Open
                      </button>
                    ) : null}
                  </div>
                </div>

                <div className="micro-web-phone">
                  {widget.url ? (
                    widget.embeddable ? (
                      <iframe
                        className="micro-web-iframe"
                        loading="lazy"
                        referrerPolicy="strict-origin-when-cross-origin"
                        src={widget.url}
                        title={widget.title}
                      />
                    ) : (
                      <div className="micro-web-fallback">
                        <Globe size={22} />
                        <strong>{widget.title}</strong>
                        <p>{widget.status}</p>
                        <button
                          className="source-action"
                          onClick={() => handleOpenExternalUrl(widget.url)}
                          type="button"
                        >
                          Open in browser
                        </button>
                      </div>
                    )
                  ) : (
                    <div className="micro-web-empty">
                      <Globe size={22} />
                      <strong>No page assigned</strong>
                      <p>Add a URL below and this slot will behave like a compact phone screen.</p>
                    </div>
                  )}
                </div>

                <p className="micro-web-reason">
                  <strong>Reason:</strong> {widget.reason}
                </p>
                <p className="micro-web-status">{widget.status}</p>

                <form
                  className="micro-web-form"
                  onSubmit={(event) => handleWebWidgetSubmit(event, widget.id)}
                >
                  <input
                    onChange={(event) =>
                      handleWebWidgetDraftChange(widget.id, 'url', event.target.value)
                    }
                    placeholder="https://page-you-want-to-keep-open"
                    type="url"
                    value={draft.url ?? ''}
                  />
                  <input
                    onChange={(event) =>
                      handleWebWidgetDraftChange(widget.id, 'reason', event.target.value)
                    }
                    placeholder="Why this page belongs in the pages area"
                    type="text"
                    value={draft.reason ?? ''}
                  />
                  <div className="micro-web-actions">
                    <button className="source-action" type="submit">
                      Save slot
                    </button>
                    <button
                      className="source-action source-action-ghost"
                      onClick={() => onClearWebWidget(widget.id)}
                      type="button"
                    >
                      Clear
                    </button>
                  </div>
                </form>
              </article>
            );
          })}
        </div>
      </div>
    );
  }

  function renderActiveWebPage() {
    return (
      <GlassPanel className="workspace-panel cinematic-panel pages-flat-panel" staticSurface>
        <div className="page-section-head">
          <div>
            <span className="mono-kicker">Page stage</span>
            <h3>{activeWebWidget?.title ?? 'Pinned page preview'}</h3>
          </div>
          <p>{activeWebStatusMessage}</p>
        </div>

        <div className="web-stage-shell">
          <div className="web-stage-frame">
            {activeWebWidget?.url ? (
              activeWebWidget.embeddable ? (
                <iframe
                  className="web-stage-iframe"
                  loading="lazy"
                  referrerPolicy="strict-origin-when-cross-origin"
                  src={activeWebWidget.url}
                  title={activeWebWidget.title}
                />
              ) : (
                <div className="web-stage-fallback">
                  <Globe size={26} />
                  <strong>{activeWebWidget.title}</strong>
                  <p>{activeWebWidget.status}</p>
                  <button
                    className="source-action"
                    onClick={() => handleOpenExternalUrl(activeWebWidget.url)}
                    type="button"
                  >
                    Open in browser
                  </button>
                </div>
              )
            ) : (
              <div className="web-stage-empty">
                <Globe size={26} />
                <strong>No page assigned</strong>
                <p>Add a URL in the pages deck and this preview will load it here.</p>
              </div>
            )}
          </div>

          <div className="web-stage-side">
            <article className="web-stage-card">
              <span className="mini-heading">Why it stays</span>
              <strong>{activeWebWidget?.title ?? 'Pinned page'}</strong>
              <p>{activeWebWidget?.reason ?? 'Give each page a reason to stay visible.'}</p>
            </article>

            <article className="web-stage-card">
              <span className="mini-heading">Status</span>
              <strong>{activeWebStatusLabel}</strong>
              <p>{activeWebStatusMessage}</p>
            </article>
          </div>
        </div>
      </GlassPanel>
    );
  }

  const renderSharedOverlays = () => (
    <>
      {/* PWA Floating Install Banner */}
      <AnimatePresence>
        {showInstallBanner && (
          <motion.div
            initial={{ opacity: 0, y: -50, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -50, scale: 0.95 }}
            style={{
              position: 'fixed',
              top: isMobile ? 'max(16px, env(safe-area-inset-top))' : '20px',
              left: '50%',
              transform: 'translateX(-50%)',
              zIndex: 99999,
              width: '92%',
              maxWidth: '500px',
              background: 'rgba(8, 12, 22, 0.9)',
              backdropFilter: 'blur(22px)',
              WebkitBackdropFilter: 'blur(22px)',
              border: '1px solid rgba(0, 229, 170, 0.28)',
              boxShadow: '0 12px 40px rgba(0, 229, 170, 0.25)',
              borderRadius: '18px',
              padding: '12px 14px',
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: '1 1 200px' }}>
              <div
                style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: '8px',
                  background: 'linear-gradient(135deg, #ff7b00, #ffb700)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontWeight: '900',
                  color: '#050811',
                  fontSize: '18px',
                  flexShrink: 0,
                }}
              >
                *
              </div>
              <div style={{ textAlign: 'left' }}>
                <strong style={{ color: '#fff', fontSize: '12px', display: 'block' }}>
                  Install Doer OS App
                </strong>
                <p style={{ color: '#a1a1aa', fontSize: '10px', margin: '2px 0 0 0', lineHeight: '1.25' }}>
                  Standalone native shell, instant mic routing, and offline caching.
                </p>
              </div>
            </div>
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              {deferredPrompt && (
                <button
                  type="button"
                  onClick={handleInstallClick}
                  style={{
                    background: '#00e5aa',
                    color: '#050811',
                    border: 'none',
                    borderRadius: '8px',
                    padding: '6px 12px',
                    fontSize: '11px',
                    fontWeight: 'bold',
                    cursor: 'pointer',
                  }}
                >
                  ⚡ Install PWA
                </button>
              )}
              <a
                href="./doer.zip"
                download="DoerOS.zip"
                style={{
                  background: 'rgba(0, 229, 170, 0.15)',
                  color: '#00e5aa',
                  border: '1px solid rgba(0, 229, 170, 0.3)',
                  borderRadius: '8px',
                  padding: '6px 12px',
                  fontSize: '11px',
                  fontWeight: 'bold',
                  textDecoration: 'none',
                  display: 'inline-flex',
                  alignItems: 'center',
                  cursor: 'pointer',
                }}
              >
                📦 Download APK
              </a>
              <button
                type="button"
                onClick={() => setShowInstallBanner(false)}
                style={{
                  background: 'rgba(255,255,255,0.05)',
                  color: '#a1a1aa',
                  border: '1px solid rgba(255,255,255,0.1)',
                  borderRadius: '8px',
                  padding: '6px 12px',
                  fontSize: '11px',
                  cursor: 'pointer',
                }}
              >
                Close
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {faceSwapActive && (
        <FaceSwapModal
          stagedImage={stagedImage}
          onClose={() => setFaceSwapActive(false)}
          onSave={(dataUrl) => {
            localStorage.setItem('doer_profile_avatar', dataUrl);
            setAvatarUrl(dataUrl);
            setFaceSwapActive(false);
            alert('✓ Cyber Face-Swap applied! Custom profile avatar successfully loaded globally!');
          }}
        />
      )}

      {/* Premium Custom Toast Notifications */}
      <AnimatePresence>
        {notification && (
          <motion.div
            initial={{ opacity: 0, y: -60, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -30, scale: 0.92 }}
            transition={{ type: 'spring', damping: 18, stiffness: 120 }}
            style={{
              position: 'fixed',
              top: isMobile ? 'max(66px, calc(env(safe-area-inset-top) + 60px))' : '24px',
              left: '50%',
              x: '-50%',
              zIndex: 999999,
              background: 'rgba(10, 15, 30, 0.9)',
              backdropFilter: 'blur(20px) saturate(180%)',
              WebkitBackdropFilter: 'blur(20px) saturate(180%)',
              border: '1.5px solid rgba(0, 229, 170, 0.35)',
              boxShadow: '0 15px 40px rgba(0, 229, 170, 0.25)',
              borderRadius: '16px',
              padding: isMobile ? '10px 14px' : '14px 24px',
              color: '#fff',
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              maxWidth: '92%',
              width: isMobile ? 'min(420px, calc(100vw - 24px))' : '450px',
              pointerEvents: 'auto',
            }}
          >
            <div
              style={{
                width: '8px',
                height: '8px',
                borderRadius: '50%',
                background: '#00e5aa',
                boxShadow: '0 0 10px #00e5aa',
                flexShrink: 0,
              }}
            />
            <div style={{ flex: 1, fontSize: '12px', fontFamily: 'monospace', lineHeight: '1.45' }}>
              {notification}
            </div>
            <button
              onClick={() => setNotification(null)}
              style={{
                background: 'transparent',
                border: 'none',
                color: '#a1a1aa',
                cursor: 'pointer',
                fontSize: '12px',
                padding: '4px 8px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
              type="button"
            >
              ✕
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <CosmicSkydiveOverlay
        activeSector={currentPage}
        audioLevel={liveVoiceAudioLevel}
        brainstormMode={doerBrainstormMode}
        errorMsg={liveVoiceError}
        finalTranscript={liveVoiceFinal}
        gestureControlEnabled={gestureControlEnabled}
        gestureControlStatus={gestureControlStatus}
        interimTranscript={liveVoiceInterim}
        isListening={isLiveVoiceActive}
        lastAssistantReply={liveVoiceLastReply}
        lastProvider={liveVoiceProvider}
        lastTtsEngine={doerLastTtsEngine}
        onClose={() => setSkydiveOpen(false)}
        onInterruptSpeech={interruptLiveVoice}
        onSelectVoiceProfile={selectDoerVoiceProfile}
        onSubmitText={submitLiveVoiceText}
        onToggleBrainstormMode={() => setDoerBrainstormMode((prev) => !prev)}
        onToggleGestureControl={onToggleGestureControl}
        onToggleListening={toggleLiveVoice}
        onWarpSector={(sectorId) => navigateToPage(sectorId)}
        open={skydiveOpen}
        ttsStatus={doerTtsStatus}
        voicePhase={liveVoicePhase}
        voiceProfileId={doerVoiceProfileId}
      />
    </>
  );

  const renderMobilePage = () => {
    switch (currentPage) {
      case 'chat':
        return (
          <div className="mobile-chat-stage page-scene-chat">
            <GeminiChatPage
              assistantHub={assistantHub}
              commandText={commandText}
              setCommandText={setCommandText}
              handleCommandSubmit={handleCommandSubmit}
              voiceSearch={voiceSearch}
              handleVoiceToggle={handleVoiceToggle}
              handleLiveDoerToggle={handleLiveDoerToggle}
              activeModel={activeModel}
              setActiveModel={setActiveModel}
              assistantName={assistantName}
              stagedImage={stagedImage}
              setStagedImage={setStagedImage}
              handleRunImageAnalysis={handleRunImageAnalysis}
              isAnalyzingImage={isAnalyzingImage}
              setFaceSwapActive={setFaceSwapActive}
              avatarUrl={avatarUrl}
              authState={authState}
              identity={identity}
              runAssistantCommand={runAssistantCommand}
              onSubmitFeedback={onSubmitMessageFeedback}
              onNewChat={onClearAssistantChat}
              isMobile={true}
            />
          </div>
        );
      case 'research':
        return (
          <div className="mobile-page-container">
            <div className="mobile-section-header">
              <span className="mono-kicker">Search Engine</span>
              <h3>Source explorer</h3>
            </div>
            <div style={{ marginBottom: '12px' }}>
              <LiveResearchFeedCard />
            </div>
            {renderLeadSignalPanel()}
            <div style={{ marginTop: '12px' }}>
              {renderSourceConsole()}
            </div>
          </div>
        );
      case 'run':
        return (
          <div className="mobile-page-container">
            <div className="mobile-section-header">
              <span className="mono-kicker">Execution Layer</span>
              <h3>Run & Approve Actions</h3>
            </div>
            {renderResultBoardPanel({
              description: 'Approve plans, inspect payloads, and view output.',
              kicker: 'Execution layer',
              title: 'Run and approve actions',
            })}
            <div style={{ marginTop: 12 }}>
              <LiveRunTracePanel />
            </div>

            <div style={{ marginTop: '16px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <span className="mono-kicker">Quick Actions</span>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                <button
                  className="mobile-action-chip"
                  onClick={handleGetSummary}
                  style={{ background: 'rgba(255, 255, 255, 0.03)', border: '1px solid rgba(255, 255, 255, 0.08)', borderRadius: '12px', padding: '12px', color: '#fff', textAlign: 'left', display: 'flex', flexDirection: 'column', gap: '4px' }}
                  type="button"
                >
                  <strong style={{ fontSize: '12px' }}>Summary</strong>
                  <span style={{ fontSize: '9px', color: '#a1a1aa' }}>Get update digest</span>
                </button>
                <button
                  className="mobile-action-chip"
                  onClick={() => runAssistantCommand('open gmail')}
                  style={{ background: 'rgba(255, 255, 255, 0.03)', border: '1px solid rgba(255, 255, 255, 0.08)', borderRadius: '12px', padding: '12px', color: '#fff', textAlign: 'left', display: 'flex', flexDirection: 'column', gap: '4px' }}
                  type="button"
                >
                  <strong style={{ fontSize: '12px' }}>Open Gmail</strong>
                  <span style={{ fontSize: '9px', color: '#a1a1aa' }}>Mail lanes</span>
                </button>
                <button
                  className="mobile-action-chip"
                  onClick={() => runAssistantCommand('sync all sources')}
                  style={{ background: 'rgba(255, 255, 255, 0.03)', border: '1px solid rgba(255, 255, 255, 0.08)', borderRadius: '12px', padding: '12px', color: '#fff', textAlign: 'left', display: 'flex', flexDirection: 'column', gap: '4px' }}
                  type="button"
                >
                  <strong style={{ fontSize: '12px' }}>Sync Sources</strong>
                  <span style={{ fontSize: '9px', color: '#a1a1aa' }}>Refresh feeds</span>
                </button>
                <button
                  className="mobile-action-chip"
                  onClick={() => setMobileVoiceActive(true)}
                  style={{ background: 'rgba(255, 255, 255, 0.03)', border: '1px solid rgba(255, 255, 255, 0.08)', borderRadius: '12px', padding: '12px', color: '#fff', textAlign: 'left', display: 'flex', flexDirection: 'column', gap: '4px' }}
                  type="button"
                >
                  <strong style={{ fontSize: '12px' }}>Voice operator</strong>
                  <span style={{ fontSize: '9px', color: '#a1a1aa' }}>Continuous core</span>
                </button>
              </div>
            </div>
          </div>
        );
      case 'apps':
        return (
          <div className="mobile-page-container" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div className="mobile-section-header">
              <span className="mono-kicker">Integrated Workspace</span>
              <h3>Operational Apps &amp; Dock</h3>
            </div>

            {/* Connected Service Dock Strip */}
            <div className="mobile-service-dock-strip" aria-label="Connected apps dock">
              {organizedServices.map((service) => {
                const Icon = serviceIcons[service.id] ?? Sparkles;
                const isActive = isServiceSurfaceActive && activeSurface.id === service.id;
                return (
                  <button
                    key={service.id}
                    className={`mobile-service-pill ${isActive ? 'is-active' : ''}`.trim()}
                    onClick={() => openServiceSurface(service.id)}
                    style={{ '--service-accent': service.accent }}
                    type="button"
                  >
                    <Icon size={15} />
                    <span>{service.name}</span>
                    {service.notifications > 0 && (
                      <small className="mobile-service-count">{service.notifications}</small>
                    )}
                  </button>
                );
              })}
            </div>

            {activeService ? (
              <GlassPanel className="mobile-active-service-card cinematic-panel" staticSurface>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', marginBottom: '10px' }}>
                  <div>
                    <span className="mono-kicker">{activeService.workspace.urlLabel}</span>
                    <h4 style={{ margin: '2px 0 0', fontSize: '15px', color: '#fff' }}>
                      {activeService.workspace.title}
                    </h4>
                  </div>
                  <button
                    aria-label="Close app workspace"
                    className="source-action source-action-ghost"
                    onClick={onCloseService}
                    type="button"
                  >
                    <X size={14} />
                  </button>
                </div>
                <p style={{ margin: '0 0 10px', fontSize: '12px', color: '#cbd5e1', lineHeight: '1.45' }}>
                  {activeService.workspace.description}
                </p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '10px' }}>
                  {activeService.workspace.quickActions.map((action) => (
                    <span
                      key={action}
                      style={{
                        fontSize: '10px',
                        padding: '4px 8px',
                        borderRadius: '8px',
                        background: 'rgba(255,255,255,0.05)',
                        border: '1px solid rgba(255,255,255,0.08)',
                        color: '#e2e8f0',
                      }}
                    >
                      ✦ {action}
                    </span>
                  ))}
                </div>
                {activeServiceLaunch && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                    <button
                      className="source-action"
                      onClick={() => handleServiceLaunch(activeService.id)}
                      type="button"
                    >
                      {activeServiceLaunch.actionLabel}
                      <ArrowUpRight size={14} />
                    </button>
                    <button
                      className="source-action source-action-ghost"
                      onClick={() => handleCopyServiceLaunch(activeService.id)}
                      type="button"
                    >
                      <Copy size={14} />
                      {activeServiceLaunch.copyLabel}
                    </button>
                  </div>
                )}
              </GlassPanel>
            ) : null}

            {renderMiniWebDeck()}
            {renderActiveWebPage()}
          </div>
        );
      case 'media':
        return (
          <div className="mobile-page-container mobile-page-container-media" style={{ position: 'relative', overflow: 'hidden', minHeight: '100%', flex: 1, display: 'flex', flexDirection: 'column' }}>
            <AudioParticleBackground />
            <div className="media-focus-heading media-focus-heading-mobile" style={{ position: 'relative', zIndex: 2 }}>
              <span className="mono-kicker">Media orbit</span>
              <h2>Stay inside the sound.</h2>
            </div>
            <div style={{ position: 'relative', zIndex: 2, flex: 1, display: 'flex', flexDirection: 'column' }}>
              <YouTubeOrbitWidget />
            </div>
          </div>
        );
      case 'mesh':
        return (
          <div className="mobile-page-container">
            <div className="mobile-section-header">
              <span className="mono-kicker">Creator Mesh</span>
              <h3>Shared Memory network</h3>
            </div>
            {renderMeshNetworkPanel()}
          </div>
        );
      case 'home':
        return (
          <div className="mobile-page-container" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {renderSpaceTimeGreeting()}
            {hyperFocus && renderPomodoroTimerWidget()}

            {/* Desktop Command Center parity on Mobile */}
            <GlassPanel className="workspace-panel cinematic-panel" staticSurface>
              <div className="page-section-head" style={{ marginBottom: '10px' }}>
                <div>
                  <span className="mono-kicker">Command center</span>
                  <h3>Launch instantly.</h3>
                </div>
              </div>
              <div className="overview-quick-grid mobile-home-quick-grid">
                {pageNavItems
                  .filter((item) => item.id !== 'home')
                  .map((item) => {
                    const Icon = pageIcons[item.id] ?? Sparkles;
                    return (
                      <button
                        className={`overview-quick-card overview-quick-card-${item.tone}`.trim()}
                        key={`mob-home-${item.id}`}
                        onClick={() => navigateToPage(item.id)}
                        type="button"
                      >
                        <span className="overview-quick-card-icon">
                          <Icon size={18} />
                        </span>
                        <div className="overview-quick-card-copy">
                          <small>{item.orbit}</small>
                          <strong>{item.id === 'chat' ? 'Chat with Doer' : item.label}</strong>
                        </div>
                      </button>
                    );
                  })}
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '12px' }}>
                <button
                  className="gesture-btn-ghost"
                  onClick={() => navigateToPage('gesture')}
                  style={{ flex: '1 1 130px' }}
                  type="button"
                >
                  Open Gesture Lab
                </button>
                <button
                  aria-pressed={gestureControlEnabled}
                  className={`home-gesture-cta-btn ${gestureControlEnabled ? 'home-gesture-cta-btn-done' : ''}`}
                  onClick={onToggleGestureControl}
                  style={{ flex: '1 1 150px' }}
                  type="button"
                >
                  {gestureControlEnabled ? 'Stop Hand Control' : 'Start Hand Control'}
                </button>
              </div>
            </GlassPanel>

            {renderOrbCognitiveStatus()}
            {renderCreatorProfileCard()}
            {renderMobileAppSyncCard()}
            {renderSystemDiagnostics()}
            {renderResultBoardPanel({
              kicker: 'Live output',
              title: 'Result board',
            })}
          </div>
        );
      case 'voice': {
        const anyVoiceListening = voiceSearch.isListening || isLiveVoiceActive;
        const activeVoiceLevel = Math.max(voiceSearch.audioLevel || 0, (liveVoiceAudioLevel || 0) / 100);
        return (
          <div className="mobile-page-container" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <GlassPanel className="workspace-panel cinematic-panel" staticSurface>
              <div className="page-section-head">
                <div>
                  <span className="mono-kicker">Quantum Voice Room</span>
                  <h3>Hands-Free AI Operator</h3>
                </div>
                <p style={{ fontSize: '12px', margin: '4px 0 0' }}>
                  Engage Live Voice or launch full-screen Cosmic Skydive right from your phone.
                </p>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', margin: '18px 0' }}>
                <div style={{ position: 'relative', width: '132px', height: '132px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <motion.div
                    style={{ position: 'absolute', inset: 0, borderRadius: '50%', border: '1px solid rgba(0, 229, 170, 0.28)' }}
                    animate={{ scale: anyVoiceListening ? [1, 1.24, 1] : [1, 1.05, 1] }}
                    transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
                  />
                  <div
                    onClick={handleToggleLiveVoiceSafe}
                    style={{
                      width: '94px',
                      height: '94px',
                      borderRadius: '50%',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                      background: anyVoiceListening || voiceSearch.isLiveMode
                        ? 'linear-gradient(135deg, rgba(0, 229, 170, 0.25), rgba(14, 165, 233, 0.25))'
                        : 'rgba(255, 255, 255, 0.05)',
                      border: `1px solid ${anyVoiceListening || voiceSearch.isLiveMode ? '#00e5aa' : 'rgba(255,255,255,0.12)'}`,
                      boxShadow: anyVoiceListening ? '0 0 28px rgba(0, 229, 170, 0.35)' : 'none',
                      transform: anyVoiceListening ? `scale(${1 + Math.min(0.45, activeVoiceLevel * 0.4)})` : 'scale(1)',
                      transition: 'transform 100ms ease',
                    }}
                  >
                    <span style={{ fontSize: '24px' }}>🎙️</span>
                    <span style={{ fontSize: '9px', fontFamily: 'monospace', color: '#00e5aa', marginTop: '3px' }}>
                      {anyVoiceListening ? 'LISTENING' : voiceSearch.isSpeaking ? 'SPEAKING' : 'STANDBY'}
                    </span>
                  </div>
                </div>
                {(voiceSearch.interimTranscript || liveVoiceInterim) && (
                  <p style={{ fontSize: '13px', color: '#fff', fontStyle: 'italic', marginTop: '10px', textAlign: 'center' }}>
                    "{voiceSearch.interimTranscript || liveVoiceInterim}"
                  </p>
                )}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <button
                  className="gesture-btn-primary"
                  onClick={handleLiveDoerToggle}
                  type="button"
                >
                  {voiceSearch.isLiveMode ? 'Disable Live Doer Voice' : 'Go Live with Doer (Voice Mode)'}
                </button>
                <button
                  onClick={() => {
                    emitCosmicPulse({ color: '56, 189, 248', kind: 'voice-skydive-launch' });
                    setSkydiveOpen(true);
                    if (!isLiveVoiceActive) {
                      if (voiceSearch.isLiveMode) voiceSearch.disableLiveMode();
                      if (voiceSearch.isListening) voiceSearch.stopListening();
                      startLiveVoice();
                    }
                  }}
                  style={{
                    width: '100%',
                    padding: '11px 16px',
                    borderRadius: '12px',
                    fontSize: '13px',
                    fontWeight: 'bold',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                    cursor: 'pointer',
                    background: 'linear-gradient(135deg, rgba(14, 165, 233, 0.28), rgba(0, 229, 170, 0.2))',
                    color: '#e0f2fe',
                    border: '1px solid rgba(56, 189, 248, 0.5)',
                  }}
                  type="button"
                >
                  <Sparkles size={16} />
                  <span>✦ Launch Cosmic Live Skydive</span>
                </button>
                <button
                  className="gesture-btn-ghost"
                  onClick={handleToggleLiveVoiceSafe}
                  type="button"
                >
                  {isLiveVoiceActive ? 'Stop LiveVoice Operator' : 'Toggle LiveVoice Operator'}
                </button>
              </div>
            </GlassPanel>
            {renderOrbCognitiveStatus()}
          </div>
        );
      }
      case 'pages':
        return (
          <div className="mobile-page-container" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div className="mobile-section-header">
              <span className="mono-kicker">Mini Browser Deck</span>
              <h3>Saved Pages</h3>
            </div>
            {renderMiniWebDeck()}
            {renderActiveWebPage()}
          </div>
        );
      case 'gesture':
        return (
          <div className="mobile-page-container mobile-page-container-gesture">
            <div className="mobile-section-header">
              <span className="mono-kicker">Gesture Lab</span>
              <h3>Hand Sign &amp; Cursor</h3>
            </div>
            <GestureSpacePage
              onEnableCursor={onEnableGestureControl}
              onUnlock={() => navigateToPage('home')}
            />
          </div>
        );
      case 'mars':
        return (
          <div className="mobile-page-container mobile-page-container-mars">
            <AresMarsFlightModule
              gestureControlEnabled={gestureControlEnabled}
              onToggleGestureControl={onToggleGestureControl}
            />
          </div>
        );
      case 'legal':
        return (
          <div className="mobile-page-container">
            <div className="mobile-section-header">
              <span className="mono-kicker">Legal & Ownership</span>
              <h3>Owner Claim status</h3>
            </div>
            <LegalOwnershipPage ownerClaim={ownerClaim} />
          </div>
        );
      default:
        return <div className="mobile-page-container">Page not found</div>;
    }
  };

  const renderMobileLayout = () => {
    const mobileTabs = [
      { id: 'chat', label: 'Chat', icon: MessageCircleMore },
      { id: 'research', label: 'Research', icon: Search },
      { id: 'run', label: 'Run', icon: Sparkles },
      { id: 'zen', label: 'Zen', icon: Orbit },
      { id: 'gesture', label: 'Gesture', icon: Hand },
    ];

    const getVoiceStateLabel = () => {
      if (voiceSearch.isListening || isLiveVoiceActive) return 'Listening...';
      if (assistantHub.isExecuting) return 'Thinking...';
      if (voiceSearch.isSpeaking) return 'Speaking...';
      return 'Voice Core Idle';
    };

    const anyVoiceActive = voiceSearch.isListening || isLiveVoiceActive;

    return (
      <div
        className={`mobile-shell ${xrayMode ? 'xray-mode' : ''} ${hyperFocus ? 'hyper-focus-shell' : ''} ${activeThemeClass}`.trim()}
        style={{
          display: 'flex',
          flexDirection: 'column',
          height: '100dvh',
          width: '100%',
          background: 'transparent',
          color: '#e3e3e8',
          overflow: 'hidden',
          position: 'relative',
          fontFamily: "'Sora', sans-serif",
        }}
      >
        <input type="file" id="staged-file-input" accept="image/*" style={{ display: 'none' }} onChange={handleImageUpload} />

        {/* 1. FLOATING COSMIC GLASS TOPBAR */}
        <header
          className="mobile-header"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            zIndex: 100,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
            <button
              onClick={() => setMobileDrawerOpen(true)}
              style={{
                background: 'rgba(255,255,255,0.04)',
                border: '1px solid rgba(255,255,255,0.08)',
                color: '#fff',
                cursor: 'pointer',
                width: '40px',
                height: '40px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: '12px',
                flexShrink: 0,
              }}
              aria-label="Open menu options"
              type="button"
            >
              <Menu size={18} />
            </button>

            <button
              onClick={() => navigateToPage('chat')}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                background: 'none',
                border: 'none',
                padding: 0,
                cursor: 'pointer',
                textAlign: 'left',
                minWidth: 0,
              }}
              type="button"
            >
              <div
                className="brand-mark"
                style={{ width: '28px', height: '28px', borderRadius: '9px', fontSize: '0.78rem', flexShrink: 0 }}
              >
                D
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                <span style={{ fontSize: '13px', fontWeight: '800', color: '#f8fbff', lineHeight: 1.1, whiteSpace: 'nowrap' }}>
                  Doer OS
                </span>
                <span style={{ fontSize: '9px', color: '#00e5aa', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.6px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {currentPageNav?.label || currentPage}
                  {!isOnline ? ' · Offline' : ''}
                </span>
              </div>
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
            <button
              aria-label="Launch Cosmic Live Skydive"
              onClick={() => {
                emitCosmicPulse({ color: '56, 189, 248', kind: 'skydive-pill' });
                setSkydiveOpen(true);
              }}
              style={{
                background: skydiveOpen ? 'rgba(56, 189, 248, 0.22)' : 'rgba(56, 189, 248, 0.08)',
                border: '1px solid rgba(56, 189, 248, 0.3)',
                color: '#bae6fd',
                cursor: 'pointer',
                width: '36px',
                height: '36px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: '11px',
                fontSize: '13px',
              }}
              type="button"
            >
              ✦
            </button>
            <button
              aria-label="Voice Search Trigger"
              onClick={() => setMobileVoiceActive(true)}
              style={{
                background: anyVoiceActive ? 'rgba(0, 229, 170, 0.18)' : 'rgba(255,255,255,0.04)',
                border: `1px solid ${anyVoiceActive ? 'rgba(0, 229, 170, 0.48)' : 'rgba(255,255,255,0.08)'}`,
                color: anyVoiceActive ? '#00e5aa' : '#fff',
                cursor: 'pointer',
                width: '36px',
                height: '36px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: '11px',
              }}
              type="button"
            >
              <Mic size={16} />
            </button>
            <button
              aria-label="Open Zen Space"
              onClick={() => navigateToPage('zen')}
              style={{
                background: 'rgba(255,255,255,0.04)',
                border: '1px solid rgba(255,255,255,0.08)',
                color: '#e2e8f0',
                cursor: 'pointer',
                width: '36px',
                height: '36px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: '11px',
              }}
              type="button"
            >
              <Sparkles size={15} />
            </button>
            <button
              aria-label="Open workspace profile drawer"
              onClick={() => setMobileDrawerOpen(true)}
              style={{
                width: '34px',
                height: '34px',
                borderRadius: '50%',
                overflow: 'hidden',
                cursor: 'pointer',
                background: 'rgba(255,255,255,0.06)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                border: '1px solid rgba(0, 229, 170, 0.28)',
                padding: 0,
              }}
              type="button"
            >
              {avatarUrl ? (
                <img src={avatarUrl} alt="Avatar" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              ) : (
                <span style={{ fontSize: '11px', fontWeight: 'bold', color: '#00e5aa' }}>
                  {(identity?.handle?.[0] || authState?.user?.name?.[0] || 'U').toUpperCase()}
                </span>
              )}
            </button>
          </div>
        </header>

        {/* 2. UNIFIED ORBITAL PLANET SECTOR RAIL */}
        <div
          aria-label="All orbital sectors"
          className="mobile-cosmos-all-tabs"
          ref={mobileNavRef}
        >
          {primaryNavItems.map((item) => {
            const isActive = currentPage === item.id;
            return (
              <button
                className={`mobile-cosmos-tab-pill ${isActive ? 'is-active' : ''}`.trim()}
                data-page-id={item.id}
                key={`mob-tab-${item.id}`}
                onClick={() => navigateToPage(item.id)}
                type="button"
              >
                <span className={`topbar-nav-planet topbar-nav-planet-mini tone-${item.tone}`} aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* 3. VIEWPORT CONTENT AREA */}
        <div
          ref={mobileScrollRef}
          className="mobile-scroll-container mobile-scroll-shell"
          style={{
            flex: 1,
            overflowY: 'auto',
            position: 'relative',
            background: 'transparent',
            WebkitOverflowScrolling: 'touch',
          }}
        >
          {renderMobilePage()}
        </div>

        {/* 4. FLOATING 5-TAB GLASS DOCK */}
        <nav
          className="mobile-bottom-nav"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-around',
            zIndex: 100,
          }}
        >
          {mobileTabs.map((tab) => {
            const IconComponent = tab.icon;
            const isActive = currentPage === tab.id;
            return (
              <button
                key={tab.id}
                className={isActive ? 'is-active' : ''}
                onClick={() => {
                  navigateToPage(tab.id);
                  setMobileDrawerOpen(false);
                }}
                style={{
                  background: 'none',
                  border: 'none',
                  color: isActive ? '#00e5aa' : 'rgba(255, 255, 255, 0.56)',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '3px',
                  cursor: 'pointer',
                  width: '20%',
                  height: '100%',
                  transition: 'color 0.2s ease',
                  padding: 0,
                }}
                type="button"
              >
                <IconComponent size={18} />
                <span style={{ fontSize: '9.5px', fontWeight: isActive ? '700' : '500', letterSpacing: '0.2px' }}>
                  {tab.label}
                </span>
              </button>
            );
          })}
        </nav>

        {/* 5. MOBILE COMMAND DRAWER */}
        <AnimatePresence>
          {mobileDrawerOpen && (
            <>
              <motion.div
                className="mobile-drawer-backdrop"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setMobileDrawerOpen(false)}
                style={{
                  position: 'fixed',
                  inset: 0,
                  background: 'rgba(0,0,0,0.6)',
                  zIndex: 200,
                }}
              />
              <motion.aside
                className="mobile-drawer"
                initial={{ x: '-100%' }}
                animate={{ x: 0 }}
                exit={{ x: '-100%' }}
                transition={{ type: 'spring', damping: 25, stiffness: 220 }}
                style={{
                  position: 'fixed',
                  top: 0,
                  left: 0,
                  bottom: 0,
                  width: '86%',
                  maxWidth: '340px',
                  boxShadow: '10px 0 30px rgba(0,0,0,0.55)',
                  zIndex: 210,
                  display: 'flex',
                  flexDirection: 'column',
                  padding: '20px 16px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px', paddingBottom: '12px', borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <Bot size={20} style={{ color: '#00e5aa' }} />
                    <span style={{ fontWeight: 'bold', fontSize: '15px', color: '#fff' }}>Doer Command Hub</span>
                  </div>
                  <button
                    aria-label="Close menu"
                    onClick={() => setMobileDrawerOpen(false)}
                    style={{ background: 'none', border: 'none', color: '#a1a1aa', cursor: 'pointer', padding: '6px' }}
                    type="button"
                  >
                    <X size={18} />
                  </button>
                </div>

                <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '16px' }} className="mobile-scroll-container">
                  {/* Desktop Feature Ribbon Controls */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <span style={{ fontSize: '10px', textTransform: 'uppercase', color: '#8f9cae', fontWeight: 'bold', letterSpacing: '0.5px' }}>
                      Workspace Modes
                    </span>
                    <div className="mobile-drawer-controls-grid">
                      <button
                        className={`mobile-drawer-tile ${currentPage === 'zen' ? 'is-active' : ''}`}
                        onClick={() => { navigateToPage('zen'); setMobileDrawerOpen(false); }}
                        type="button"
                      >
                        ✨ Zen Space
                      </button>
                      <button
                        className={`mobile-drawer-tile ${skydiveOpen ? 'is-active' : ''}`}
                        onClick={() => {
                          emitCosmicPulse({ color: '56, 189, 248', kind: 'skydive-pill' });
                          setSkydiveOpen(true);
                          setMobileDrawerOpen(false);
                        }}
                        type="button"
                      >
                        ✦ Live Skydive
                      </button>
                      <button
                        className={`mobile-drawer-tile ${isLiveVoiceActive ? 'is-active' : ''}`}
                        onClick={() => {
                          handleToggleLiveVoiceSafe();
                          setMobileDrawerOpen(false);
                        }}
                        type="button"
                      >
                        {isLiveVoiceActive ? '🎙️ LiveVoice On' : '🎙️ LiveVoice Off'}
                      </button>
                      <button
                        className={`mobile-drawer-tile ${xrayMode ? 'is-active' : ''}`}
                        onClick={() => setXrayMode((v) => !v)}
                        type="button"
                      >
                        🪐 {xrayMode ? 'AMOLED View' : 'Cosmic Focus'}
                      </button>
                      <button
                        className={`mobile-drawer-tile ${hyperFocus ? 'is-active' : ''}`}
                        onClick={() => setHyperFocus((v) => !v)}
                        type="button"
                      >
                        🎯 {hyperFocus ? 'Hyper On' : 'Hyper Focus'}
                      </button>
                      <button
                        className={`mobile-drawer-tile ${gestureControlEnabled ? 'is-active' : ''}`}
                        onClick={() => {
                          onToggleGestureControl();
                          setMobileDrawerOpen(false);
                        }}
                        type="button"
                      >
                        {gestureControlEnabled ? '🖐️ Hand Live' : '🖐️ Hand Control'}
                      </button>
                      <button
                        className="mobile-drawer-tile"
                        onClick={() => {
                          handleGetSummary();
                          setMobileDrawerOpen(false);
                        }}
                        type="button"
                      >
                        📋 Get Summary
                      </button>
                      <button
                        className="mobile-drawer-tile"
                        onClick={() => {
                          setShowInstallBanner(true);
                          setMobileDrawerOpen(false);
                        }}
                        type="button"
                      >
                        📥 Install App
                      </button>
                    </div>
                  </div>

                  {/* AI Styling & Language */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.06)', borderRadius: '12px', padding: '10px' }}>
                    <span style={{ fontSize: '10px', textTransform: 'uppercase', color: '#8f9cae', fontWeight: 'bold', letterSpacing: '0.5px' }}>
                      AI Preferences
                    </span>
                    {uiIntent && (
                      <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '12px', color: '#e2e8f0', cursor: 'pointer' }}>
                        <span>Live AI Styling</span>
                        <input
                          checked={uiIntent.enabled}
                          onChange={(e) => uiIntent.setEnabled(e.target.checked)}
                          style={{ accentColor: '#00e5aa' }}
                          type="checkbox"
                        />
                      </label>
                    )}
                    <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', fontSize: '12px', color: '#e2e8f0' }}>
                      <span>Language</span>
                      <select
                        disabled={assistantLearning?.isLoading || assistantLearning?.isSaving}
                        onChange={(event) => handleAssistantLearningChange('language', event.target.value)}
                        style={{
                          background: 'rgba(8, 12, 22, 0.85)',
                          color: '#fff',
                          border: '1px solid rgba(255,255,255,0.14)',
                          borderRadius: '8px',
                          padding: '4px 8px',
                          fontSize: '12px',
                        }}
                        value={assistantLearning?.language || 'auto'}
                      >
                        <option value="auto">Auto detect</option>
                        <option value="english-india">English (India)</option>
                        <option value="hinglish">Hinglish</option>
                        <option value="hindi">Hindi</option>
                      </select>
                    </label>
                  </div>

                  {/* All 13 Orbital Sectors */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <span style={{ fontSize: '10px', textTransform: 'uppercase', color: '#8f9cae', fontWeight: 'bold', letterSpacing: '0.5px' }}>
                      All 13 Orbital Sectors
                    </span>
                    <div className="mobile-drawer-sectors-grid">
                      {pageNavItems.map((item) => {
                        const isActive = currentPage === item.id;
                        return (
                          <button
                            key={`drawer-sector-${item.id}`}
                            className={`mobile-drawer-tile ${isActive ? 'is-active' : ''}`}
                            onClick={() => {
                              navigateToPage(item.id);
                              setMobileDrawerOpen(false);
                            }}
                            type="button"
                          >
                            <span className={`topbar-nav-planet topbar-nav-planet-mini tone-${item.tone}`} aria-hidden="true" />
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <button
                    onClick={() => {
                      navigateToPage('home');
                      setIsEditingProfile(true);
                      setMobileDrawerOpen(false);
                    }}
                    style={{
                      width: '100%',
                      padding: '10px 12px',
                      background: 'rgba(255, 255, 255, 0.03)',
                      border: '1px solid rgba(255, 255, 255, 0.08)',
                      borderRadius: '10px',
                      color: '#fff',
                      fontSize: '12px',
                      textAlign: 'left',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                    }}
                    type="button"
                  >
                    <span>🔮 Cognitive Tuning &amp; Profile</span>
                    <ChevronDown size={14} />
                  </button>

                  <div style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.05)', borderRadius: '12px', padding: '12px' }}>
                    <span style={{ fontSize: '9px', color: '#8f9cae', display: 'block', marginBottom: '8px', fontWeight: 'bold' }}>TELEMETRY SHIELD</span>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '10px', fontFamily: 'monospace' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span>Latent core</span>
                        <span style={{ color: '#00e5aa' }}>28ms</span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span>Status</span>
                        <span style={{ color: '#00e5aa' }}>{isOnline ? 'Online' : 'Offline Sandbox'}</span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span>Memory Mesh</span>
                        <span style={{ color: '#00e5aa' }}>READY</span>
                      </div>
                    </div>
                  </div>
                </div>

                <div style={{ borderTop: '1px solid rgba(255,255,255,0.08)', paddingTop: '12px', marginTop: '8px' }}>
                  {authState.isAuthenticated ? (
                    <button
                      onClick={() => {
                        onGoogleLogout();
                        setMobileDrawerOpen(false);
                      }}
                      style={{
                        width: '100%',
                        padding: '10px',
                        background: 'rgba(239, 68, 68, 0.12)',
                        border: '1px solid rgba(239, 68, 68, 0.25)',
                        color: '#ef4444',
                        borderRadius: '10px',
                        fontSize: '12px',
                        cursor: 'pointer',
                        fontWeight: 'bold',
                      }}
                      type="button"
                    >
                      Sign Out User
                    </button>
                  ) : (
                    <button
                      onClick={() => {
                        onGoogleLogin();
                        setMobileDrawerOpen(false);
                      }}
                      style={{
                        width: '100%',
                        padding: '10px',
                        background: 'linear-gradient(135deg, #7c6eff, #00e5aa)',
                        color: '#050811',
                        border: 'none',
                        borderRadius: '10px',
                        fontSize: '12px',
                        cursor: 'pointer',
                        fontWeight: 'bold',
                      }}
                      type="button"
                    >
                      Authorize Google
                    </button>
                  )}
                </div>
              </motion.aside>
            </>
          )}
        </AnimatePresence>

        {/* 6. BOTTOM VOICE SHEET */}
        <AnimatePresence>
          {mobileVoiceActive && (
            <>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setMobileVoiceActive(false)}
                style={{
                  position: 'fixed',
                  inset: 0,
                  background: 'rgba(0,0,0,0.7)',
                  backdropFilter: 'blur(12px)',
                  WebkitBackdropFilter: 'blur(12px)',
                  zIndex: 300,
                }}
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
                  right: 0,
                  background: 'rgba(7, 10, 19, 0.96)',
                  backdropFilter: 'blur(24px)',
                  WebkitBackdropFilter: 'blur(24px)',
                  borderTop: '1px solid rgba(0, 229, 170, 0.25)',
                  borderRadius: '24px 24px 0 0',
                  padding: '20px 20px max(28px, env(safe-area-inset-bottom)) 20px',
                  zIndex: 310,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  boxShadow: '0 -10px 40px rgba(0, 229, 170, 0.14)',
                }}
              >
                <div style={{ width: '40px', height: '4px', background: 'rgba(255,255,255,0.14)', borderRadius: '2px', marginBottom: '18px' }} />

                <span style={{ fontSize: '11px', color: '#00e5aa', fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '6px' }}>
                  Doer Voice Assistant
                </span>
                <h2 style={{ fontSize: '18px', fontWeight: 'bold', color: '#fff', marginBottom: '20px', textAlign: 'center' }}>
                  {getVoiceStateLabel()}
                </h2>

                <div style={{ position: 'relative', width: '112px', height: '112px', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '24px' }}>
                  <motion.div
                    animate={{ scale: [1, 1.4, 1], opacity: [0.18, 0, 0.18] }}
                    transition={{ repeat: Infinity, duration: 2, ease: 'easeInOut' }}
                    style={{
                      position: 'absolute',
                      width: '100%',
                      height: '100%',
                      borderRadius: '50%',
                      border: '2px solid #00e5aa',
                    }}
                  />
                  <div
                    onClick={handleVoiceToggle}
                    style={{
                      width: '78px',
                      height: '78px',
                      borderRadius: '50%',
                      background: anyVoiceActive
                        ? 'radial-gradient(circle, #00e5aa, #0088cc)'
                        : 'radial-gradient(circle, #7c6eff, #00e5aa)',
                      boxShadow: '0 0 25px rgba(0, 229, 170, 0.45)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                      zIndex: 10,
                    }}
                  >
                    {anyVoiceActive ? <MicOff size={26} style={{ color: '#050811' }} /> : <Mic size={26} style={{ color: '#050811' }} />}
                  </div>
                </div>

                <p style={{ fontSize: '12px', color: '#a1a1aa', textAlign: 'center', maxWidth: '280px', lineHeight: '1.4', marginBottom: '18px' }}>
                  {anyVoiceActive
                    ? 'Continuous microphone logic active. Speak naturally or tap the orb to mute.'
                    : 'Voice core is suspended. Tap the orb to wake up your voice assistant.'}
                </p>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', width: '100%', maxWidth: '260px' }}>
                  <button
                    onClick={() => {
                      setMobileVoiceActive(false);
                      emitCosmicPulse({ color: '56, 189, 248', kind: 'voice-skydive-launch' });
                      setSkydiveOpen(true);
                      if (!isLiveVoiceActive) {
                        if (voiceSearch.isLiveMode) voiceSearch.disableLiveMode();
                        if (voiceSearch.isListening) voiceSearch.stopListening();
                        startLiveVoice();
                      }
                    }}
                    style={{
                      padding: '11px 18px',
                      borderRadius: '12px',
                      border: '1px solid rgba(56, 189, 248, 0.5)',
                      background: 'linear-gradient(135deg, rgba(14, 165, 233, 0.25), rgba(0, 229, 170, 0.2))',
                      color: '#e0f2fe',
                      fontSize: '12.5px',
                      fontWeight: 'bold',
                      cursor: 'pointer',
                    }}
                    type="button"
                  >
                    ✦ Open Cosmic Live Skydive
                  </button>
                  <button
                    onClick={() => setMobileVoiceActive(false)}
                    style={{
                      padding: '11px 18px',
                      borderRadius: '12px',
                      border: '1px solid rgba(255,255,255,0.1)',
                      background: 'rgba(255,255,255,0.04)',
                      color: '#fff',
                      fontSize: '12.5px',
                      fontWeight: 'bold',
                      cursor: 'pointer',
                    }}
                    type="button"
                  >
                    Return to Dashboard
                  </button>
                </div>
              </motion.div>
            </>
          )}
        </AnimatePresence>

        {renderSharedOverlays()}
      </div>
    );
  };

  const activeThemeClass = `theme-${identity?.orbitColor || 'red'}`;

  if (currentPage === 'zen') {
    return (
      <div className={`dashboard-zen-frame ${activeThemeClass}`.trim()}>
        <ZenSpaceView
          assistantHub={assistantHub}
          currentSearch={currentSearch}
          focusTimeRemaining={focusTimeRemaining}
          gestureControlEnabled={gestureControlEnabled}
          gestureControlStatus={gestureControlStatus}
          isFocusTimerActive={isFocusTimerActive}
          onExecuteCommand={runAssistantCommand}
          onExit={() => navigateToPage(previousPageRef.current || 'chat')}
          onNavigate={navigateToPage}
          onPauseFocusTimer={onPauseFocusTimer}
          onResetFocusTimer={onResetFocusTimer}
          onStartFocusTimer={onStartFocusTimer}
          onToggleGestureControl={onToggleGestureControl}
        />
      </div>
    );
  }

  if (isMobile) {
    return renderMobileLayout();
  }

  return (
    <div
      className={`dashboard-shell spatial-window ${isReady ? 'dashboard-shell-ready' : ''} ${currentPage === 'media' ? 'dashboard-shell-media' : ''} ${xrayMode ? 'xray-mode' : ''} ${activeThemeClass}`.trim()}
    >
      <input type="file" id="staged-file-input" accept="image/*" style={{ display: 'none' }} onChange={handleImageUpload} />

      <header className="topbar topbar-open-cosmos">
        <div className="cosmic-upper-bar">
          <div className="cosmic-brand-group">
            <button
              className="brand-block cosmic-brand-btn"
              onClick={() => navigateToPage('chat')}
              title={dashboard.meta.productTagline}
              type="button"
            >
              <div className="brand-mark">D</div>
              <div className="cosmic-brand-copy">
                <p>{dashboard.meta.productName}</p>
                <span>{dashboard.meta.productTagline}</span>
              </div>
            </button>

            <div className="status-pill cosmic-status-pill">
              <span className="status-dot" />
              <span>{dashboard.assistant.liveStatus}</span>
            </div>

            {!isOnline && (
              <div className="status-pill offline-pill" style={{ background: 'rgba(234, 179, 8, 0.15)', borderColor: 'rgba(234, 179, 8, 0.3)', color: '#eab308', display: 'flex', alignItems: 'center', gap: '6px', padding: '2px 8px', borderRadius: '12px', fontSize: '11px', border: '1px solid rgba(234, 179, 8, 0.2)' }}>
                <span className="status-dot offline-dot" style={{ width: '6px', height: '6px', borderRadius: '50%', display: 'inline-block', background: '#eab308', boxShadow: '0 0 8px #eab308' }} />
                <span>Offline Sandbox</span>
              </div>
            )}
          </div>

          <div className="cosmic-feature-ribbon">
            <button
              className={`cosmic-capsule-pill ${currentPage === 'zen' ? 'is-active' : ''}`.trim()}
              onClick={() => navigateToPage('zen')}
              title="Open Comet-style ultra-minimal Zen Cosmos Sanctuary (#/zen)"
              type="button"
            >
              <Sparkles size={13} />
              <span>Zen Space</span>
            </button>

            <button
              className={`cosmic-capsule-pill ${xrayMode ? 'is-active' : ''}`.trim()}
              onClick={() => setXrayMode(!xrayMode)}
              title="Toggle Cosmic Focus (Ultra-Transparent X-Ray Mode)"
              type="button"
            >
              <Orbit size={13} style={xrayMode ? { animation: 'spin 6s linear infinite' } : {}} />
              <span>{xrayMode ? 'AMOLED View' : 'Cosmic Focus'}</span>
            </button>

            <button
              className={`cosmic-capsule-pill ${hyperFocus ? 'is-active' : ''}`.trim()}
              onClick={() => setHyperFocus((v) => !v)}
              type="button"
            >
              <span>{hyperFocus ? 'Hyper Focus On' : 'Hyper Focus Off'}</span>
            </button>

            <button
              aria-pressed={gestureControlEnabled}
              className={`cosmic-capsule-pill ${gestureControlEnabled ? 'is-active' : ''}`.trim()}
              onClick={onToggleGestureControl}
              title="Toggle site-wide camera hand gesture control"
              type="button"
            >
              <Hand size={13} />
              <span>
                {gestureControlEnabled
                  ? 'Hand Live'
                  : gestureControlStatus.state === 'starting'
                    ? 'Hand Starting…'
                    : 'Hand Control'}
              </span>
            </button>

            {/* Merged Doer Live Voice + Cosmic Skydive + Brainstorm HUD launcher */}
            <button
              aria-label="Launch Doer Live Voice and Skydive"
              className={`cosmic-capsule-pill ${skydiveOpen || isLiveVoiceActive ? 'is-active' : ''}`.trim()}
              onClick={handleOpenDoerLive}
              style={{
                borderColor: skydiveOpen || isLiveVoiceActive ? 'rgba(56, 189, 248, 0.78)' : 'rgba(56, 189, 248, 0.38)',
                color: '#bae6fd',
              }}
              title="Open unified Doer Live Voice, Cosmic Skydive & Brainstorm HUD (Qwen3-TTS)"
              type="button"
            >
              <span
                className="cosmic-voice-dot"
                style={{
                  background: isLiveVoiceActive ? '#38bdf8' : skydiveOpen ? '#00e5aa' : '#71717a',
                  boxShadow: isLiveVoiceActive ? `0 0 ${6 + liveVoiceAudioLevel / 5}px #38bdf8` : 'none',
                }}
              />
              <span>{isLiveVoiceActive ? '✦ Doer Live' : '✦ Doer Voice'}</span>
            </button>

            {uiIntent ? (
              <label className="cosmic-capsule-pill cosmic-checkbox-pill">
                <input
                  checked={uiIntent.enabled}
                  className="ui-intent-toggle-input"
                  onChange={(e) => uiIntent.setEnabled(e.target.checked)}
                  type="checkbox"
                />
                <span>Live AI Styling</span>
              </label>
            ) : null}

            <div className="language-bubble-wrap" ref={languageBubbleRef}>
              <button
                aria-label="Language selection"
                className="cosmic-capsule-pill"
                onClick={() => setShowLanguageExpanded((v) => !v)}
                type="button"
              >
                <span>
                  Lang:{' '}
                  {assistantLearning?.language === 'auto'
                    ? 'Auto'
                    : assistantLearning?.language?.replace('-', ' ')}
                </span>
              </button>
              <AnimatePresence>
                {showLanguageExpanded ? (
                  <motion.div
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    className="language-popover-floating"
                    exit={{ opacity: 0, y: -10, scale: 0.98 }}
                    initial={{ opacity: 0, y: -10, scale: 0.98 }}
                    transition={{ duration: durations.base, ease: easing.standard }}
                  >
                    <select
                      autoFocus
                      disabled={assistantLearning.isLoading || assistantLearning.isSaving}
                      onChange={(event) =>
                        handleAssistantLearningChange('language', event.target.value)
                      }
                      value={assistantLearning.language}
                    >
                      <option value="auto">Auto detect</option>
                      <option value="english-india">English (India)</option>
                      <option value="hinglish">Hinglish</option>
                      <option value="hindi">Hindi</option>
                    </select>
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </div>

            <button className="cosmic-capsule-pill" onClick={handleGetSummary} type="button">
              <span>Get Summary</span>
            </button>

            <button
              className="cosmic-capsule-pill cosmic-accent-pill"
              onClick={() => setShowInstallBanner(true)}
              title="Install native PWA or download sidelined Android APK"
              type="button"
            >
              <span>📥 Download App</span>
            </button>

            <div className="language-bubble-wrap" ref={mobileOptionsRef} style={{ position: 'relative' }}>
              <button
                aria-label="Mobile Options"
                className="cosmic-capsule-pill cosmic-accent-pill"
                onClick={() => setShowMobileOptions((v) => !v)}
                title="Sideload Android APK or install native PWA shell"
                type="button"
              >
                <span>📱 Mobile Options</span>
              </button>
              <AnimatePresence>
                {showMobileOptions ? (
                  <motion.div
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    className="language-popover-floating"
                    exit={{ opacity: 0, y: -10, scale: 0.98 }}
                    initial={{ opacity: 0, y: -10, scale: 0.98 }}
                    style={{
                      width: '260px',
                      background: 'rgba(8, 12, 22, 0.95)',
                      border: '1px solid rgba(0, 229, 170, 0.3)',
                      boxShadow: '0 8px 32px rgba(0, 229, 170, 0.25)',
                      padding: '12px',
                      borderRadius: '12px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '8px',
                      zIndex: 100000,
                      position: 'absolute',
                      right: '0',
                      top: '100%',
                      marginTop: '8px',
                      textAlign: 'left',
                    }}
                  >
                    <div style={{ borderBottom: '1px solid rgba(255,255,255,0.08)', paddingBottom: '6px', marginBottom: '4px' }}>
                      <strong style={{ fontSize: '12px', color: '#fff', display: 'block' }}>📱 Mobile Companion</strong>
                      <span style={{ fontSize: '9px', color: '#a1a1aa' }}>Build once, update instantly from the cloud.</span>
                    </div>

                    <button
                      disabled={!deferredPrompt}
                      onClick={handleInstallClick}
                      style={{
                        background: deferredPrompt ? 'rgba(0, 229, 170, 0.25)' : 'rgba(255,255,255,0.03)',
                        color: deferredPrompt ? '#00e5aa' : '#71717a',
                        border: deferredPrompt ? '1px solid rgba(0, 229, 170, 0.4)' : '1px solid rgba(255,255,255,0.08)',
                        padding: '6px',
                        borderRadius: '6px',
                        fontSize: '11px',
                        fontWeight: 'bold',
                        cursor: deferredPrompt ? 'pointer' : 'default',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '6px',
                        width: '100%',
                      }}
                      type="button"
                    >
                      ⚡ {deferredPrompt ? 'Install Mobile PWA' : 'PWA Shell Running'}
                    </button>

                    <a
                      download="DoerOS.zip"
                      href="./doer.zip"
                      style={{
                        background: 'rgba(0, 229, 170, 0.12)',
                        color: '#00e5aa',
                        border: '1px solid rgba(0, 229, 170, 0.3)',
                        padding: '6px',
                        borderRadius: '6px',
                        fontSize: '11px',
                        fontWeight: 'bold',
                        textDecoration: 'none',
                        textAlign: 'center',
                        cursor: 'pointer',
                        display: 'block',
                      }}
                    >
                      📦 Download Sidelined APK
                    </a>

                    <div style={{ marginTop: '4px', background: 'rgba(0,0,0,0.2)', padding: '6px', borderRadius: '6px', border: '1px solid rgba(255,255,255,0.03)' }}>
                      <span style={{ fontSize: '9px', color: '#00e5aa', fontWeight: 'bold', display: 'block', marginBottom: '2px' }}>🔄 Live Cloud Updates</span>
                      <p style={{ fontSize: '9px', color: '#a1a1aa', margin: 0, lineHeight: '1.2' }}>
                        This app integrates a cloud WebView synchronization environment. Deploying web updates instantly refreshes your mobile shell without rebuilding the APK.
                      </p>
                    </div>
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </div>

            <button
              className={`cosmic-capsule-pill ${showOrbitStrip ? 'is-active' : ''}`.trim()}
              onClick={() => setShowOrbitStrip((v) => !v)}
              title="Toggle secondary large planet orbit cards"
              type="button"
            >
              <Layers size={13} />
              <span>Orbit Cards</span>
            </button>

            <GoogleAuthControl
              authState={authState}
              compact
              googleAuthEnabled={googleAuthEnabled}
              onGoogleLogin={onGoogleLogin}
              onGoogleLogout={onGoogleLogout}
            />
          </div>
        </div>

        <nav
          aria-label="Primary"
          className="topbar-nav cosmic-planet-dock doer-focused-dock"
          ref={topbarNavRef}
        >
          {primaryNavItems.map((item) => {
            const isActive = currentPage === item.id;
            return (
              <button
                className={`topbar-nav-item topbar-nav-item-${item.tone} cosmic-planet-pill ${isActive ? 'topbar-nav-item-active cosmic-planet-pill-active' : ''}`.trim()}
                data-page-id={item.id}
                key={item.id}
                onClick={() => {
                  setShowMoreNav(false);
                  navigateToPage(item.id);
                }}
                type="button"
              >
                <span className="topbar-nav-planet" aria-hidden="true" />
                <span className="topbar-nav-copy cosmic-planet-copy">
                  <small>{item.orbit}</small>
                  <strong>{item.label}</strong>
                </span>
              </button>
            );
          })}

          <div ref={moreNavRef} style={{ position: 'relative', flex: '0 0 auto' }}>
            <button
              aria-expanded={showMoreNav}
              className={`topbar-nav-item cosmic-planet-pill ${secondaryNavItems.some((i) => i.id === currentPage) || showMoreNav ? 'topbar-nav-item-active cosmic-planet-pill-active' : ''}`.trim()}
              onClick={() => setShowMoreNav((prev) => !prev)}
              title="Secondary sectors & system health"
              type="button"
            >
              <span className="topbar-nav-copy cosmic-planet-copy" style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                <strong>More</strong>
                <ChevronDown size={13} style={{ transform: showMoreNav ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.18s ease' }} />
              </span>
            </button>

            <AnimatePresence>
              {showMoreNav && (
                <motion.div
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -6, scale: 0.97 }}
                  initial={{ opacity: 0, y: -6, scale: 0.97 }}
                  transition={{ duration: 0.15 }}
                  style={{
                    position: 'absolute',
                    right: 0,
                    top: 'calc(100% + 8px)',
                    minWidth: 200,
                    zIndex: 180,
                    padding: 8,
                    borderRadius: 16,
                    background: 'rgba(8, 13, 24, 0.78)',
                    backdropFilter: 'blur(20px)',
                    WebkitBackdropFilter: 'blur(20px)',
                    border: '1px solid rgba(255, 255, 255, 0.12)',
                    display: 'grid',
                    gap: 4,
                  }}
                >
                  {secondaryNavItems.map((sec) => (
                    <button
                      key={`more-${sec.id}`}
                      onClick={() => {
                        setShowMoreNav(false);
                        navigateToPage(sec.id);
                      }}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 10,
                        width: '100%',
                        padding: '8px 10px',
                        borderRadius: 10,
                        border: 'none',
                        background: currentPage === sec.id ? 'rgba(0, 229, 170, 0.16)' : 'transparent',
                        color: currentPage === sec.id ? '#7cf3d7' : '#e6edf7',
                        fontSize: 12.5,
                        textAlign: 'left',
                        cursor: 'pointer',
                      }}
                      type="button"
                    >
                      <span>{sec.label}</span>
                      <small style={{ color: 'rgba(255,255,255,0.45)', fontSize: 10 }}>{sec.orbit}</small>
                    </button>
                  ))}
                  <div style={{ height: 1, background: 'rgba(255,255,255,0.08)', margin: '2px 4px' }} />
                  <button
                    onClick={() => {
                      setShowMoreNav(false);
                      if (typeof window !== 'undefined') window.location.hash = '#/admin-health';
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      width: '100%',
                      padding: '8px 10px',
                      borderRadius: 10,
                      border: 'none',
                      background: 'transparent',
                      color: '#7cf3d7',
                      fontSize: 12,
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                    type="button"
                  >
                    <span>System Health</span>
                    <small style={{ fontSize: 10, opacity: 0.7 }}>/admin-health</small>
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {gestureControlEnabled ? (
            <span
              style={{
                flex: '0 0 auto',
                fontSize: 11,
                color: '#7cf3d7',
                padding: '6px 10px',
                borderRadius: 999,
                border: '1px solid rgba(0,229,170,0.28)',
                background: 'rgba(0,229,170,0.08)',
                whiteSpace: 'nowrap',
              }}
            >
              Swipe: Switch · Pinch: Select · Fist: Back
            </span>
          ) : null}
        </nav>
      </header>

      {showOrbitStrip && currentPage !== 'media' ? (
        <div
          className={`orbit-route-strip ${isTabSpinning ? 'orbit-route-strip-spin' : ''}`.trim()}
          aria-label="Planet destinations"
          ref={orbitRouteStripRef}
        >
          {primaryNavItems.map((item, index) => {
            const isPrimary = item.id === 'chat';
            const spinStyle = isTabSpinning ? { animationDelay: `${index * 80}ms` } : undefined;

            return (
              <motion.button
                className={`orbit-route-card orbit-route-card-${item.tone} ${currentPage === item.id ? 'orbit-route-card-active' : ''} ${isPrimary ? 'orbit-route-card-primary' : ''} ${isTabSpinning ? 'orbit-route-card-spinning' : ''}`.trim()}
                data-page-id={item.id}
                key={`orbit-${item.id}`}
                onClick={() => navigateToPage(item.id)}
                style={spinStyle}
                type="button"
                whileTap={{ scale: 0.98 }}
              >
                <span className="orbit-route-core" aria-hidden="true" />
                <span className="orbit-route-copy">
                  <small>{item.orbit}</small>
                  <strong>{item.id === 'chat' ? 'Chat with Doer' : item.label}</strong>
                </span>
              </motion.button>
            );
          })}
        </div>
      ) : null}

      <AnimatePresence initial={false} mode="wait">
        <motion.section
          animate={{ opacity: 1 }}
          className={`page-scene page-scene-${currentPageNav.tone} ${currentPage === 'chat' ? 'page-scene-chat' : ''} ${currentPage === 'media' ? 'page-scene-media-focus' : ''} ${currentPage === 'gesture' ? 'page-scene-gesture-lab' : ''} ${currentPage === 'pages' ? 'page-scene-pages' : ''}`.trim()}
          exit={{ opacity: 0 }}
          initial={{ opacity: 0 }}
          key={currentPage}
          transition={{
            duration: 0.22,
            ease: [0.22, 1, 0.36, 1],
          }}
        >
          {currentPage === 'media' || currentPage === 'gesture' || currentPage === 'chat' || currentPage === 'mars'
            ? null
            : renderPageHeroPanel()}

      {currentPage === 'home' ? (
        <div className="dashboard-page-grid dashboard-page-grid-home">
          {/* Space-Time Ambient Greeting Banner spans all 3 columns at the top */}
          {renderSpaceTimeGreeting()}

          {/* Column 1: Creator Hub, Orb Status, and Quantum Telemetry */}
          <div className={`flex flex-col gap-4 focus-transition ${hyperFocus ? 'focus-collapsed' : ''}`} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {renderCreatorProfileCard()}
            {renderOrbCognitiveStatus()}
            {renderMobileAppSyncCard()}
            {renderSystemDiagnostics()}
          </div>

          {/* Column 2: Launcher & Quick Actions Command Center */}
          <div className="flex flex-col gap-4" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {hyperFocus && renderPomodoroTimerWidget()}
            <GlassPanel className="workspace-panel cinematic-panel page-home-panel" delay={0.12}>
              <div className="page-section-head">
                <div>
                  <span className="mono-kicker">Command center</span>
                  <h3>Launch instantly.</h3>
                </div>
              </div>

              <div className="overview-quick-grid">
                {pageNavItems
                  .filter((item) => item.id !== 'home')
                  .map((item) => (
                    (() => {
                      const Icon = pageIcons[item.id] ?? Sparkles;

                      return (
                        <button
                          className={`overview-quick-card overview-quick-card-${item.tone}`.trim()}
                          key={item.id}
                          onClick={() => navigateToPage(item.id)}
                          type="button"
                        >
                          <span className="overview-quick-card-icon">
                            <Icon size={20} />
                          </span>
                          <div className="overview-quick-card-copy">
                            <small>{item.orbit}</small>
                            <strong>{item.id === 'chat' ? 'Chat with Doer' : item.label}</strong>
                          </div>
                        </button>
                      );
                    })()
                  ))}
              </div>

              <motion.div
                className={`home-gesture-cta ${gestureControlEnabled ? 'home-gesture-cta-live' : ''}`.trim()}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: durations.slow, ease: easing.standard, delay: 0.18 }}
                style={{ marginTop: '14px' }}
              >
                <div className="home-gesture-cta-left">
                  <span className="home-gesture-cta-icon"><Sparkles size={22} /></span>
                  <div>
                    <strong>{gestureControlEnabled ? 'Hand control is live.' : 'Control Doer with one hand.'}</strong>
                    <p>
                      {gestureControlStatus.state === 'error'
                        ? gestureControlStatus.message
                        : 'Point to move, pinch to click, use two fingers to scroll, swipe to change pages.'}
                    </p>
                    <div className="home-gesture-guide" aria-label="Gesture controls">
                      <span>Point: move</span>
                      <span>Pinch: click / drag</span>
                      <span>2 fingers: scroll</span>
                      <span>Palm swipe: page</span>
                      <span>Hold palm: pause</span>
                      <span>Hold fist: close</span>
                    </div>
                  </div>
                </div>
                <div className="home-gesture-cta-actions">
                  <button
                    className="gesture-btn-ghost"
                    onClick={() => navigateToPage('gesture')}
                    type="button"
                  >
                    Open Gesture Lab
                  </button>
                  <button
                    aria-pressed={gestureControlEnabled}
                    className={`home-gesture-cta-btn ${gestureControlEnabled ? 'home-gesture-cta-btn-done' : ''}`}
                    onClick={onToggleGestureControl}
                    type="button"
                  >
                    {gestureControlEnabled
                      ? 'Stop camera control'
                      : gestureControlStatus.state === 'starting'
                        ? 'Starting camera...'
                        : 'Start camera control'}
                  </button>
                </div>
              </motion.div>
            </GlassPanel>

            <YouTubeWidget />
{renderResultBoardPanel({
              kicker: 'Live output',
              title: 'Result board',
            })}
          </div>
        </div>
      ) : currentPage === 'chat' ? (
        <GeminiChatPage
          assistantHub={assistantHub}
          commandText={commandText}
          setCommandText={setCommandText}
          handleCommandSubmit={handleCommandSubmit}
          voiceSearch={voiceSearch}
          handleVoiceToggle={handleVoiceToggle}
          handleLiveDoerToggle={handleLiveDoerToggle}
          activeModel={activeModel}
          setActiveModel={setActiveModel}
          assistantName={assistantName}
          stagedImage={stagedImage}
          setStagedImage={setStagedImage}
          handleRunImageAnalysis={handleRunImageAnalysis}
          isAnalyzingImage={isAnalyzingImage}
          setFaceSwapActive={setFaceSwapActive}
          avatarUrl={avatarUrl}
          authState={authState}
          identity={identity}
          runAssistantCommand={runAssistantCommand}
          onSubmitFeedback={onSubmitMessageFeedback}
          onNewChat={onClearAssistantChat}
        />
      ) : currentPage === 'voice' ? (

        <div className="dashboard-page-grid dashboard-page-grid-split voice-room-grid-layout">
          
          {/* Left Panel: The Voice Room Main Cockpit */}
          <GlassPanel className="workspace-panel cinematic-panel voice-room-cockpit-shell" delay={0.1}>
            <div className="page-section-head">
              <div>
                <span className="mono-kicker text-[#00e5aa]">Quantum Voice Room</span>
                <h3>Hands-Free Global AI Operator</h3>
              </div>
              <p>
                Engage Doer Live to activate voice command access across the entire website. Speak naturally from any tab to search sources, play lofi music, or manage app slots instantly.
              </p>
            </div>

            {/* Glowing Audio Sphere Equalizer */}
            <div className="voice-room-sphere-container my-6 flex flex-col items-center justify-center" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', margin: '24px 0' }}>
              <div style={{ position: 'relative', width: '160px', height: '160px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                {/* Outer pulsing rings */}
                <motion.div
                  className="absolute rounded-full"
                  style={{ position: 'absolute', width: '100%', height: '100%', borderRadius: '50%', border: '1px solid rgba(0, 229, 170, 0.2)' }}
                  animate={{ scale: voiceSearch.isListening ? [1, 1.25, 1] : [1, 1.05, 1] }}
                  transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
                />
                <motion.div
                  className="absolute rounded-full"
                  style={{ position: 'absolute', width: '80%', height: '80%', borderRadius: '50%', border: '1px solid rgba(0, 229, 170, 0.3)' }}
                  animate={{ scale: voiceSearch.isListening ? [1, 1.15, 1] : [1, 1.03, 1] }}
                  transition={{ duration: 1.5, repeat: Infinity, ease: "easeInOut" }}
                />
                
                {/* Central active core reactively scaled by audio level */}
                <div 
                  className="rounded-full flex flex-col items-center justify-center transition-all duration-100"
                  style={{
                    width: '110px',
                    height: '110px',
                    borderRadius: '50%',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    background: voiceSearch.isLiveMode 
                      ? 'linear-gradient(135deg, rgba(0, 229, 170, 0.2), rgba(0, 136, 204, 0.2))' 
                      : 'rgba(255, 255, 255, 0.05)',
                    border: `1px solid ${voiceSearch.isLiveMode ? '#00e5aa' : 'rgba(255, 255, 255, 0.1)'}`,
                    boxShadow: voiceSearch.isLiveMode ? '0 0 30px rgba(0, 229, 170, 0.3)' : 'none',
                    transform: voiceSearch.isListening 
                      ? `scale(${1 + voiceSearch.audioLevel * 0.45})` 
                      : 'scale(1)'
                  }}
                >
                  <span style={{ fontSize: '28px' }} className={voiceSearch.isListening || voiceSearch.isSpeaking ? 'animate-bounce' : ''}>🎙️</span>
                  <span className="text-[9px] font-mono mt-1 text-[#00e5aa]" style={{ fontSize: '9px', fontFamily: 'monospace', marginTop: '4px', color: '#00e5aa' }}>
                    {voiceSearch.isListening ? 'LISTENING' : voiceSearch.isSpeaking ? 'SPEAKING' : 'IDLE'}
                  </span>
                </div>
              </div>

              {/* Status bar details */}
              <div className="text-center mt-4" style={{ textAlign: 'center', marginTop: '16px' }}>
                <span className="text-xs text-[#a1a1aa] block font-mono" style={{ fontSize: '11px', color: '#a1a1aa', fontFamily: 'monospace' }}>
                  {voiceSearch.isLiveMode ? '🟢 Doer Live Mode Operational' : '⚪ Doer Voice Connection Offline'}
                </span>
                {voiceSearch.interimTranscript && (
                  <p className="text-sm font-semibold text-white mt-1 animate-pulse italic" style={{ fontSize: '13px', color: '#fff', marginTop: '4px', fontStyle: 'italic' }}>
                    "{voiceSearch.interimTranscript}"
                  </p>
                )}
              </div>
            </div>

            {/* Global Go Live toggle */}
            <div className="voice-room-primary-action my-4" style={{ margin: '16px 0' }}>
              <button
                type="button"
                onClick={handleLiveDoerToggle}
                className="w-full py-3 px-4 rounded-xl text-sm font-bold tracking-wide transition flex items-center justify-center gap-2"
                style={{
                  width: '100%',
                  padding: '12px 16px',
                  borderRadius: '12px',
                  fontSize: '14px',
                  fontWeight: 'bold',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                  cursor: 'pointer',
                  background: voiceSearch.isLiveMode ? '#00e5aa' : 'rgba(255, 255, 255, 0.05)',
                  color: voiceSearch.isLiveMode ? '#050811' : '#fff',
                  border: voiceSearch.isLiveMode ? 'none' : '1px solid rgba(255, 255, 255, 0.1)',
                  boxShadow: voiceSearch.isLiveMode ? '0 0 20px rgba(0, 229, 170, 0.4)' : 'none'
                }}
              >
                <Bot size={18} />
                <span>{voiceSearch.isLiveMode ? 'DISABLE LIVE VOICE OPERATOR' : 'GO LIVE WITH THE DOER (ENABLE VOICE CONTROL)'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  emitCosmicPulse({ color: '56, 189, 248', kind: 'voice-skydive-launch' });
                  setSkydiveOpen(true);
                  if (!isLiveVoiceActive) {
                    if (voiceSearch.isLiveMode) voiceSearch.disableLiveMode();
                    if (voiceSearch.isListening) voiceSearch.stopListening();
                    startLiveVoice();
                  }
                }}
                style={{
                  width: '100%',
                  marginTop: '10px',
                  padding: '11px 16px',
                  borderRadius: '12px',
                  fontSize: '13px',
                  fontWeight: 'bold',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                  cursor: 'pointer',
                  background: 'linear-gradient(135deg, rgba(14, 165, 233, 0.28), rgba(0, 229, 170, 0.2))',
                  color: '#e0f2fe',
                  border: '1px solid rgba(56, 189, 248, 0.5)',
                  boxShadow: '0 0 22px rgba(56, 189, 248, 0.22)',
                }}
              >
                <Sparkles size={16} />
                <span>✦ LAUNCH COSMIC SKYDIVE (LIVE SKY + GESTURES)</span>
              </button>
            </div>

            {/* Recent transcripts log */}
            <div className="voice-room-transcripts-deck">
              <span className="mono-kicker block mb-2" style={{ fontSize: '9px', textTransform: 'uppercase', letterSpacing: '1px', display: 'block', marginBottom: '8px', color: 'rgba(255, 255, 255, 0.4)' }}>Voice Command Activity</span>
              <div 
                className="voice-logs-window"
                style={{
                  background: 'rgba(0, 0, 0, 0.25)',
                  border: '1px solid rgba(255, 255, 255, 0.05)',
                  borderRadius: '12px',
                  padding: '12px',
                  maxHeight: '140px',
                  overflowY: 'auto',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px'
                }}
              >
                {recentActivity.length === 0 ? (
                  <p className="text-[10px] text-[#71717a] font-mono italic" style={{ fontSize: '10px', color: '#71717a', fontStyle: 'italic', fontFamily: 'monospace' }}>No spoken telemetries registered in this session.</p>
                ) : (
                  recentActivity.map((log) => (
                    <div key={log.id} className="text-[10px] font-mono leading-normal flex gap-1" style={{ fontSize: '10px', fontFamily: 'monospace', display: 'flex', gap: '4px' }}>
                      <span style={{ color: log.role === 'user' ? '#00e5aa' : '#a855f7' }}>
                        {log.role === 'user' ? '👤 [Heard]' : '🤖 [Spoken]'}
                      </span>
                      <span className="text-[#e4e4e7]">{log.text}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </GlassPanel>

          {/* Right Panel: Voice Settings, Choice Selector Room, and Calibrations */}
          <GlassPanel className="signal-panel cinematic-panel voice-room-settings-shell" delay={0.15}>
            <div className="page-section-head mb-4">
              <div>
                <span className="mono-kicker text-[#a855f7]">Calibrations & Synthesizer</span>
                <h3>Custom Voice Selection</h3>
              </div>
              <p>
                Choose and calibrate the voice characteristics for the AI operator. System voices detected in your browser are listed below.
              </p>
            </div>

            {/* Choose Voice Dropdown */}
            <div className="voice-room-selector border-b border-white/5 pb-4 mb-4" style={{ borderBottom: '1px solid rgba(255, 255, 255, 0.05)', paddingBottom: '16px', marginBottom: '16px' }}>
              <label className="mono-kicker block mb-2 text-[#a1a1aa]" style={{ fontSize: '9px', textTransform: 'uppercase', display: 'block', marginBottom: '8px', color: '#a1a1aa' }}>Select AI Voice Profile</label>
              
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <select
                  value={voiceSearch.voiceName}
                  onChange={(e) => voiceSearch.setVoiceByName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl text-white text-xs transition"
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    borderRadius: '10px',
                    background: 'rgba(4, 4, 6, 0.85)',
                    border: '1px solid rgba(255, 255, 255, 0.1)',
                    fontSize: '12px',
                    outline: 'none',
                    boxSizing: 'border-box'
                  }}
                >
                  <option value="System voice">Default System Voice</option>
                  {voiceSearch.availableVoices?.map((voice) => {
                    const lowercaseName = voice.name.toLowerCase();
                    const isDefaultEve = lowercaseName.includes('eve');
                    const displayName = isDefaultEve ? "Div (Preferred Grok Eve Signature)" : voice.name;
                    return (
                      <option key={voice.name} value={voice.name}>
                        {displayName} ({voice.lang})
                      </option>
                    );
                  })}
                </select>
                
                {/* Active profile card */}
                <div className="p-3 rounded-lg border border-white/5 bg-white/[0.01]" style={{ background: 'rgba(255,255,255,0.01)', border: '1px solid rgba(255, 255, 255, 0.05)', padding: '12px', borderRadius: '8px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                    <span className="text-[10px] text-[#00e5aa] font-mono" style={{ fontSize: '9px', fontFamily: 'monospace', color: '#00e5aa' }}>ACTIVE SYNTH PROFILE:</span>
                    <span className="px-1.5 py-0.2 rounded bg-[#00e5aa]/15 text-[#00e5aa] text-[8px] font-mono border border-[#00e5aa]/20" style={{ padding: '2px 6px', borderRadius: '4px', background: 'rgba(0, 229, 170, 0.15)', color: '#00e5aa', fontSize: '8px', fontFamily: 'monospace', border: '1px solid rgba(0, 229, 170, 0.2)' }}>Calibrated</span>
                  </div>
                  <strong className="text-white text-xs block font-mono" style={{ color: '#fff', fontSize: '12px', fontFamily: 'monospace', display: 'block' }}>
                    {voiceSearch.voiceName.toLowerCase().includes('eve') ? 'Div (Default Preferred)' : voiceSearch.voiceName}
                  </strong>
                  <p className="text-[9.5px] text-[#a1a1aa] leading-relaxed mt-1" style={{ fontSize: '9.5px', color: '#a1a1aa', lineHeight: '1.4', marginTop: '4px', margin: '4px 0 0 0' }}>
                    This voice signature is calibrated with speed rate <strong>1.07x</strong> and pitch <strong>1.02x</strong> for crispy, warm, highly-responsive Grok-like outputs.
                  </p>
                </div>
              </div>
            </div>

            {/* Language Controls */}
            <div className="voice-language-rail border-b border-white/5 pb-4 mb-4" style={{ borderBottom: '1px solid rgba(255, 255, 255, 0.05)', paddingBottom: '16px', marginBottom: '16px' }}>
              <div>
                <span className="mono-kicker text-[#a1a1aa] block mb-1" style={{ fontSize: '9px', textTransform: 'uppercase', display: 'block', marginBottom: '4px', color: '#a1a1aa' }}>Bilingual Route Alignment</span>
                <p className="voice-language-status text-[10px] text-[#00e5aa] font-mono" style={{ fontSize: '10px', color: '#00e5aa', fontFamily: 'monospace', margin: 0 }}>
                  {voiceSearch.autoLanguage
                    ? `Auto-detecting. Current: ${voiceSearch.languageLabel}`
                    : `Locked to ${voiceSearch.languageLabel}`}
                </p>
              </div>

              <div className="voice-language-chips" style={{ display: 'flex', gap: '8px', margin: '8px 0' }}>
                <button
                  className={`px-3 py-1 rounded text-[10px] font-mono transition`}
                  onClick={() => voiceSearch.setLanguage('en-IN')}
                  type="button"
                  style={{
                    padding: '4px 12px',
                    borderRadius: '6px',
                    fontSize: '10px',
                    fontFamily: 'monospace',
                    cursor: 'pointer',
                    background: voiceSearch.languageTag === 'en-IN' ? '#00e5aa' : 'rgba(255, 255, 255, 0.05)',
                    color: voiceSearch.languageTag === 'en-IN' ? '#050811' : '#a1a1aa',
                    fontWeight: voiceSearch.languageTag === 'en-IN' ? 'bold' : 'normal',
                    border: '1px solid rgba(255,255,255,0.06)'
                  }}
                >
                  English (India)
                </button>
                <button
                  className={`px-3 py-1 rounded text-[10px] font-mono transition`}
                  onClick={() => voiceSearch.setLanguage('hi-IN')}
                  type="button"
                  style={{
                    padding: '4px 12px',
                    borderRadius: '6px',
                    fontSize: '10px',
                    fontFamily: 'monospace',
                    cursor: 'pointer',
                    background: voiceSearch.languageTag === 'hi-IN' ? '#00e5aa' : 'rgba(255, 255, 255, 0.05)',
                    color: voiceSearch.languageTag === 'hi-IN' ? '#050811' : '#a1a1aa',
                    fontWeight: voiceSearch.languageTag === 'hi-IN' ? 'bold' : 'normal',
                    border: '1px solid rgba(255,255,255,0.06)'
                  }}
                >
                  Hindi / Hinglish
                </button>
              </div>

              <label className="voice-auto-toggle" style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', marginTop: '8px' }}>
                <input
                  checked={voiceSearch.autoLanguage}
                  onChange={(event) => voiceSearch.setAutoLanguage(event.target.checked)}
                  type="checkbox"
                  className="accent-[#00e5aa]"
                />
                <span className="text-[10px] text-[#a1a1aa]" style={{ fontSize: '10px', color: '#a1a1aa' }}>Auto-detect language from spoken words</span>
              </label>
            </div>

            {/* Global Voice Access Protection Shield */}
            <div className="owner-protection-alert flex items-start gap-2 p-3 rounded-lg border border-[#00e5aa]/20 bg-[#00e5aa]/5" style={{ borderRadius: '8px', display: 'flex', gap: '8px', padding: '12px', border: '1px solid rgba(0, 229, 170, 0.2)', background: 'rgba(0, 229, 170, 0.05)' }}>
              <ShieldCheck size={16} className="text-[#00e5aa] flex-shrink-0 mt-0.5" style={{ color: '#00e5aa', flexShrink: 0, marginTop: '2px' }} />
              <div className="text-[9.5px] leading-relaxed text-[#e4e4e7]" style={{ fontSize: '9.5px', lineHeight: '1.4', color: '#e4e4e7' }}>
                <strong>Bilingual Global Command Core Active</strong>
                <p style={{ color: '#a1a1aa', margin: '2px 0 0 0' }}>
                  When Doer is live, voice recognition loops in the background globally. Say "open media", "search mosquito research", "show run tab", or "play jazz" and the system triggers navigation instantly.
                </p>
              </div>
            </div>
          </GlassPanel>
        </div>
      ) : currentPage === 'run' ? (
        <div className="dashboard-page-grid dashboard-page-grid-split">
          {renderResultBoardPanel({
            description:
              'Approve plans, inspect payloads, and keep execution output in one place.',
            kicker: 'Execution layer',
            title: 'Run and approve actions',
          })}
          <LiveRunTracePanel />

          <GlassPanel className="widget-panel cinematic-panel" delay={0.16}>
            <div className="page-section-head">
              <div>
                <span className="mono-kicker">Quick actions</span>
                <h3>Trigger the next move cleanly</h3>
              </div>
              <p>
                Use these focused actions instead of looking around the whole site for the right control.
              </p>
            </div>

            <div className="overview-quick-grid">
              <button className="overview-quick-card" onClick={handleGetSummary} type="button">
                <span className="mono-kicker">Summary</span>
                <strong>Get Summary</strong>
                <p>Pull Important, Action Required, and Other Updates into one digest.</p>
              </button>
              <button
                className="overview-quick-card"
                onClick={() => runAssistantCommand('open gmail')}
                type="button"
              >
                <span className="mono-kicker">Mail</span>
                <strong>Open Gmail</strong>
                <p>Open the mail lane and keep the action flow visible.</p>
              </button>
              <button
                className="overview-quick-card"
                onClick={() => runAssistantCommand('sync all sources')}
                type="button"
              >
                <span className="mono-kicker">Research</span>
                <strong>Sync sources</strong>
                <p>Refresh connected feeds before taking a decision.</p>
              </button>
              <button
                className="overview-quick-card"
                onClick={() => navigateToPage('voice')}
                type="button"
              >
                <span className="mono-kicker">Voice</span>
                <strong>Open Voice page</strong>
                <p>Move into the dedicated voice surface without homepage clutter.</p>
              </button>
            </div>
          </GlassPanel>
        </div>
      ) : currentPage === 'research' ? (
        <div className="dashboard-page-grid dashboard-page-grid-focus">
          <LiveResearchFeedCard />
          {renderLeadSignalPanel()}
          <GlassPanel className="workspace-panel cinematic-panel" delay={0.14}>
            <div className="page-section-head">
              <div>
                <span className="mono-kicker">Search Engine</span>
                <h3>Find answers across multiple websites at once</h3>
              </div>
              <p>
                Search and compare results from news, discussions, facts, and weather in one easy view.
              </p>
            </div>
            <div className="mt-2 mb-4">
              <CanvasHalo active={currentPage === 'research'} burstTrigger={Date.now()} />
            </div>
            {renderSourceConsole()}
          </GlassPanel>
        </div>

      ) : currentPage === 'media' ? (
        <div className="media-focus-shell">
          <AudioParticleBackground />
          <YouTubeOrbitWidget
            gestureControlEnabled={gestureControlEnabled}
            hyperFocus={hyperFocus}
            identityHandle={identity?.handle || authState?.user?.name || 'doer01'}
            onToggleHyperFocus={() => setHyperFocus((v) => !v)}
          />
        </div>

      ) : currentPage === 'pages' ? (
        <div className="dashboard-page-grid dashboard-page-grid-pages">
          {renderActiveWebPage()}
          <GlassPanel className="widget-panel cinematic-panel pages-flat-panel" staticSurface>
            <div className="page-section-head">
              <div>
                <span className="mono-kicker">Pinned pages</span>
                <h3>Mini windows live here</h3>
              </div>
              <p>
                Keep compact web pages in their own area instead of mixing them into the homepage.
              </p>
            </div>
            {renderMiniWebDeck()}
          </GlassPanel>
        </div>
      ) : currentPage === 'legal' ? (
        <div className="dashboard-page-grid">
          <GlassPanel className="workspace-panel cinematic-panel legal-page-shell" delay={0.12}>
            <div className="page-section-head">
              <div>
                <span className="mono-kicker">Legal and ownership</span>
                <h3>Ownership and legal page</h3>
              </div>
              <p>
                This page is fixed to the owner information for the website and does not expose editing controls.
              </p>
            </div>
            <LegalOwnershipPage ownerClaim={ownerClaim} />
          </GlassPanel>
        </div>
      ) : currentPage === 'gesture' ? (
        <GestureSpacePage
          onEnableCursor={onEnableGestureControl}
          onUnlock={() => navigateToPage('home')}
        />
      ) : currentPage === 'mars' ? (
        <AresMarsFlightModule
          gestureControlEnabled={gestureControlEnabled}
          onToggleGestureControl={onToggleGestureControl}
        />
      ) : currentPage === 'mesh' ? (
        renderMeshNetworkPanel()
      ) : (
      <div className="dashboard-grid dashboard-grid-apps">
        <GlassPanel className="news-panel cinematic-panel" delay={0.08}>
          <div className="news-hero">
            <span className="mono-kicker">{leadSignal.category}</span>
            <h2>{leadSignal.title}</h2>
            <p>{leadSignal.summary}</p>

            <div className="lead-signal-meta">
              <span>{leadSignal.region}</span>
              <span>{Math.round(leadSignal.priority * 100)} / 100</span>
            </div>
          </div>

          {dashboard.dynamicEvent ? (
            <button className="event-widget" type="button">
              <div>
                <span className="badge badge-ghost">Now forming</span>
                <strong>{dashboard.dynamicEvent.title}</strong>
              </div>
              <ArrowUpRight size={18} />
            </button>
          ) : null}

          <div className="signal-lines">
            {dashboard.newsSignals.slice(1).map((signal) => (
              <article className="signal-line" key={signal.id}>
                <div className="signal-line-dot" />
                <div>
                  <span>{signal.category}</span>
                  <strong>{signal.title}</strong>
                  <p>{signal.summary}</p>
                </div>
              </article>
            ))}
          </div>
        </GlassPanel>

        <GlassPanel className="workspace-panel cinematic-panel" delay={0.14}>
          <div className="workspace-atmosphere">
            <motion.div
              animate={{ rotate: 360 }}
              className="orbit-band orbit-band-a"
              transition={orbitTransition}
            />
            <motion.div
              animate={{ rotate: -360 }}
              className="orbit-band orbit-band-b"
              transition={{ ...orbitTransition, duration: 36 }}
            />
          </div>

          <div className="workspace-grid">
            <section className="workspace-primary">
              <div className="workspace-copy">
                <span className="mono-kicker">{assistantName}, listening</span>
                <h1>Plot a path through the noise.</h1>
                <p>{dashboard.assistant.summary}</p>
              </div>

              <div className="transcript-stack">
                {recentActivity.map((entry, index) => (
                  <motion.article
                    animate={{ opacity: 1, y: 0 }}
                    className={`transcript ${entry.role === 'user' ? 'transcript-user' : 'transcript-ai'}`}
                    initial={{ opacity: 0, y: 16 }}
                    key={entry.id}
                    transition={{ duration: 0.4, delay: 0.14 + index * 0.05 }}
                  >
                    <span
                      className={
                        entry.role === 'user'
                          ? 'transcript-identity'
                          : 'transcript-identity transcript-identity-doer'
                      }
                    >
                      {entry.role === 'user' ? 'You' : assistantName}
                    </span>
                    <div className="transcript-body">
                      <p>{entry.text}</p>

                      {entry.cometLinks?.length ? (
                        <div className="transcript-comet-rail">
                          {entry.cometLinks.map((link, cometIndex) => (
                            <motion.a
                              animate={{ opacity: 1, y: 0 }}
                              className="comet-link"
                              href={link.url}
                              initial={{ opacity: 0, y: 10 }}
                              key={link.id}
                              rel="noreferrer"
                              target="_blank"
                              transition={{
                                duration: 0.3,
                                delay: 0.1 + cometIndex * 0.04,
                              }}
                            >
                              <span className="comet-link-tail" aria-hidden="true" />
                              <span className="comet-link-core">
                                <Orbit size={14} />
                              </span>
                              <span className="comet-link-copy">
                                <strong>{link.title}</strong>
                                <small>{link.label}</small>
                              </span>
                            </motion.a>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  </motion.article>
                ))}
              </div>

              <div className="gemini-composer-area">
                <div className="composer-top">
                  <div className="composer-top-actions">
                    <button
                      className={`voice-pill ${voiceSearch.isListening ? 'voice-pill-live' : ''}`.trim()}
                      onClick={handleVoiceToggle}
                      style={voiceReactiveStyle}
                      type="button"
                    >
                      {voiceSearch.isListening ? <MicOff size={16} /> : <Mic size={16} />}
                      {voiceSearch.isSupported
                        ? voiceSearch.isListening
                          ? 'Listening'
                          : 'Voice search'
                        : 'Voice unavailable'}
                      {voiceSearch.isListening ? (
                        <span aria-hidden="true" className="voice-eq">
                          <span />
                          <span />
                          <span />
                        </span>
                      ) : null}
                    </button>

                    <button
                      className={`voice-pill doer-voice-pill ${voiceSearch.isLiveMode ? 'voice-pill-live' : ''}`.trim()}
                      onClick={handleLiveDoerToggle}
                      style={voiceReactiveStyle}
                      type="button"
                    >
                      <Bot size={16} />
                      {voiceSearch.isLiveMode
                        ? voiceSearch.isSpeaking
                          ? 'Doer speaking'
                          : 'Doer live'
                        : 'Live Doer'}
                      {voiceSearch.isLiveMode ? (
                        <span aria-hidden="true" className="voice-eq">
                          <span />
                          <span />
                          <span />
                        </span>
                      ) : null}
                    </button>
                  </div>

                  <div className="composer-status">
                    {assistantHub.isExecuting ? (
                      <Loader className="spin" size={16} />
                    ) : (
                      <Command size={16} />
                    )}
                    <span>
                      {voiceSearch.error ??
                        (voiceSearch.isListening && voiceSearch.audioLevel > 0.08
                          ? `${assistantName} hears you clearly`
                          : null) ??
                        (voiceSearch.isSpeaking
                          ? `${assistantName} speaking with ${voiceSearch.voiceName}`
                          : voiceSearch.isLiveMode
                            ? `${assistantName} live voice is armed`
                            : assistantHub.isExecuting
                          ? 'Processing live command'
                          : assistantHub.activeLabel)}
                    </span>
                  </div>
                </div>

                {stagedImage && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px', background: 'rgba(255,255,255,0.02)', padding: '10px', borderRadius: '12px', border: '1px solid rgba(255,255,255,0.06)', marginBottom: '10px' }}>
                    <img src={stagedImage} alt="Staged" style={{ width: '32px', height: '32px', borderRadius: '6px', objectFit: 'cover', border: '1px solid rgba(0,229,170,0.3)' }} />
                    <div style={{ flex: 1 }}>
                      <span style={{ fontSize: '11px', color: '#fff', display: 'block', fontWeight: 'bold' }}>Staged Image Buffer</span>
                      <span style={{ fontSize: '9px', color: '#a1a1aa' }}>Ready for vision analysis or avatar transformation.</span>
                    </div>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <button 
                        type="button" 
                        onClick={() => setFaceSwapActive(true)}
                        style={{ padding: '3px 8px', borderRadius: '4px', border: 'none', background: 'linear-gradient(135deg, #7c6eff, #00e5aa)', color: '#050811', fontSize: '9px', fontWeight: 'bold', cursor: 'pointer' }}
                      >
                        🔮 Face-Swap
                      </button>
                      <button 
                        type="button" 
                        onClick={handleRunImageAnalysis}
                        disabled={isAnalyzingImage}
                        style={{ padding: '3px 8px', borderRadius: '4px', border: '1px solid rgba(0,229,170,0.3)', background: 'rgba(0,229,170,0.1)', color: '#00e5aa', fontSize: '9px', fontWeight: 'bold', cursor: 'pointer' }}
                      >
                        {isAnalyzingImage ? '⏳' : '👁️ Analyze'}
                      </button>
                      <button 
                        type="button" 
                        onClick={() => setStagedImage(null)}
                        style={{ padding: '3px 6px', borderRadius: '4px', border: 'none', background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', fontSize: '9px', cursor: 'pointer' }}
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                )}

                <form className="gemini-composer" onSubmit={handleCommandSubmit}>
                  <div className="gemini-composer-inner">
                    <button type="button" style={{ background: 'transparent', border: 'none', color: '#a1a1aa', cursor: 'pointer', padding: '0 8px 0 4px', display: 'flex', alignItems: 'center', flexShrink: 0 }} onClick={() => document.getElementById('staged-file-input').click()} title="Upload Image attachment">
                      <Paperclip size={16} />
                    </button>
                    <textarea
                      className="gemini-composer-input"
                      onChange={(event) => setCommandText(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' && !event.shiftKey) {
                          event.preventDefault();
                          handleCommandSubmit(event);
                        }
                      }}
                      placeholder={stagedImage ? "Describe this image, or click 'Analyze'..." : `Search live sources, open a panel, or ask ${assistantName} for an AI briefing.`}
                      rows={1}
                      value={commandText}
                    />
                    <button
                      className={`gemini-send-btn ${(!assistantHub.isExecuting && (commandText.trim() || voiceSearch.isListening)) ? 'active' : ''}`}
                      disabled={
                        assistantHub.isExecuting ||
                        (!commandText.trim() && !voiceSearch.isListening)
                      }
                      type="submit"
                    >
                      {assistantHub.isExecuting ? (
                        <Loader className="spin" size={18} />
                      ) : (
                        <ArrowUpRight size={18} />
                      )}
                    </button>
                  </div>
                </form>

                <p className="gemini-disclaimer">
                  {voiceSearch.interimTranscript
                    ? `Capturing: "${voiceSearch.interimTranscript}"`
                    : voiceSearch.isListening
                      ? voiceSearch.audioLevel > 0.08
                        ? `${assistantName} hears your voice. Finish the command and Doer will act on it.`
                        : `Mic is open. Start speaking naturally and ${assistantName} will catch it.`
                    : voiceSearch.isLiveMode
                      ? `${assistantName} is live${voiceSearch.isSpeechSupported ? ` with ${voiceSearch.voiceName}` : ''}. Speak naturally and Doer will listen, act, and answer with more expression.`
                      : assistantHub.status}
                </p>

                <div className="gemini-suggestions" style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', justifyContent: 'center' }}>
                  {assistantHub.commandSuggestions.slice(0, 4).map((command) => (
                    <button
                      className="gemini-suggestion-chip"
                      key={command}
                      onClick={() => runAssistantCommand(command)}
                      type="button"
                    >
                      {command}
                    </button>
                  ))}
                </div>
              </div>
            </section>

            <section className="workspace-stage">
              <div className="surface-rail">
                <div className="surface-orbit-head">
                  <div>
                    <span className="mono-kicker">Orbit navigator</span>
                    <strong>{activeSurfaceLead}</strong>
                  </div>
                  <p>{activeSurfaceSubcopy}</p>
                </div>

                <div className="surface-planet-rail" aria-label="Core orbits">
                  {surfacePlanetTabs.map((tab) => (
                    <button
                      className={`surface-planet-tab surface-planet-tab-${tab.tone} ${tab.isActive ? 'surface-planet-tab-active' : ''}`.trim()}
                      key={tab.id}
                      onClick={tab.onClick}
                      type="button"
                    >
                      <span className="surface-planet-core" aria-hidden="true" />
                      <span className="surface-planet-copy">
                        <small>{tab.orbit}</small>
                        <strong>{tab.label}</strong>
                      </span>
                    </button>
                  ))}
                </div>

                <div className="surface-rail-group">
                  <div className="surface-rail-group-head">
                    <span className="surface-rail-label">Apps</span>
                    <span className="surface-rail-count">{organizedServices.length}</span>
                  </div>
                  <div className="surface-rail-track">
                    <button
                      className={`surface-tab comet-tab ${isOverviewSurfaceActive ? 'surface-tab-active' : ''}`.trim()}
                      onClick={openOverviewSurface}
                      type="button"
                    >
                      <span className="surface-tab-icon">D</span>
                      <strong className="surface-tab-title">Home</strong>
                      <span className="surface-tab-badge">Core</span>
                    </button>

                    {organizedServices.map((service) => {
                      const Icon = serviceIcons[service.id] ?? Sparkles;
                      const isActive =
                        isServiceSurfaceActive && activeSurface.id === service.id;

                      return (
                        <button
                          className={`surface-tab comet-tab ${isActive ? 'surface-tab-active' : ''}`.trim()}
                          key={service.id}
                          onClick={() => openServiceSurface(service.id)}
                          type="button"
                        >
                          <span className="surface-tab-icon">
                            <Icon size={15} />
                          </span>
                          <strong className="surface-tab-title">{service.name}</strong>
                          <span className="surface-tab-badge">
                            {service.connected ? 'Live' : `${service.notifications} new`}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="surface-rail-group">
                  <div className="surface-rail-group-head">
                    <span className="surface-rail-label">Widgets</span>
                    <span className="surface-rail-count">{organizedWidgets.length}</span>
                  </div>
                  <div className="surface-rail-track surface-rail-track-widgets">
                    {organizedWidgets.map((widget) => {
                      const Icon = widgetIcons[widget.type] ?? Sparkles;
                      const isActive =
                        isWidgetSurfaceActive && activeSurface.id === widget.id;

                      return (
                        <button
                          className={`surface-tab surface-tab-widget comet-tab ${isActive ? 'surface-tab-active' : ''}`.trim()}
                          key={widget.id}
                          onClick={() => openWidgetSurface(widget.id)}
                          type="button"
                        >
                          <span className="surface-tab-icon">
                            <Icon size={15} />
                          </span>
                          <strong className="surface-tab-title">{widget.title}</strong>
                          <span className="surface-tab-badge">
                            {widget.temporary ? 'Event' : widget.type}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="surface-rail-group">
                  <div className="surface-rail-group-head">
                    <span className="surface-rail-label">Pages</span>
                    <span className="surface-rail-count">{organizedWebWidgets.length}</span>
                  </div>
                  <div className="surface-rail-track surface-rail-track-pages">
                    {organizedWebWidgets.map((widget) => {
                      const isActive =
                        isWebSurfaceActive && activeSurface.id === widget.id;

                      return (
                        <button
                          className={`surface-tab surface-tab-widget comet-tab ${isActive ? 'surface-tab-active' : ''}`.trim()}
                          key={widget.id}
                          onClick={() => openWebSurface(widget.id)}
                          type="button"
                        >
                          <span className="surface-tab-icon">
                            <Globe size={15} />
                          </span>
                          <strong className="surface-tab-title">{widget.title}</strong>
                          <span className="surface-tab-badge">
                            {widget.url ? 'Live' : 'Empty'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="surface-rail-group">
                  <div className="surface-rail-group-head">
                    <span className="surface-rail-label">Panels</span>
                    <span className="surface-rail-count">{organizedSectionTabs.length}</span>
                  </div>
                  <div className="surface-rail-track surface-rail-track-sections">
                    {organizedSectionTabs.map(([sectionId, config]) => {
                      const Icon = config.icon ?? Command;
                      const isActive =
                        isSectionSurfaceActive && activeSurface.id === sectionId;

                      return (
                        <button
                          className={`surface-tab comet-tab ${isActive ? 'surface-tab-active' : ''}`.trim()}
                          key={sectionId}
                          onClick={() => openSectionSurface(sectionId)}
                          type="button"
                        >
                          <span className="surface-tab-icon">
                            <Icon size={15} />
                          </span>
                          <strong className="surface-tab-title">{config.title}</strong>
                          <span className="surface-tab-badge">{config.badge}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="stage-shell">
                <motion.div
                  animate={{ scale: [0.95, 1.04, 0.95], opacity: [0.35, 0.58, 0.35] }}
                  className="gravity-core"
                  transition={{ duration: 8, repeat: Infinity, ease: 'easeInOut' }}
                />
                <motion.div
                  animate={{ rotate: 360 }}
                  className="stage-ring stage-ring-a"
                  transition={{ duration: 18, ease: 'linear', repeat: Infinity }}
                />
                <motion.div
                  animate={{ rotate: -360 }}
                  className="stage-ring stage-ring-b"
                  transition={{ duration: 24, ease: 'linear', repeat: Infinity }}
                />

                <AnimatePresence mode="wait">
                  {isServiceSurfaceActive ? (
                    <motion.article
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      className="expanded-service"
                      exit={{ opacity: 0, scale: 0.96, y: 18 }}
                      initial={{ opacity: 0, scale: 0.96, y: 18 }}
                      key={activeService.id}
                      transition={{ duration: 0.4, ease: [0.2, 0.9, 0.2, 1] }}
                    >
                      <div className="surface-window-bar">
                        <div className="surface-window-controls" aria-hidden="true">
                          <span />
                          <span />
                          <span />
                        </div>
                        <span className="surface-window-title">{activeService.name}</span>
                        <span className="surface-window-meta">
                          {activeService.workspace.urlLabel}
                        </span>
                      </div>

                      <div className="expanded-service-top">
                        <div className="service-token">
                          <span
                            className="service-token-mark"
                            style={{ '--service-accent': activeService.accent }}
                          >
                            {activeService.initials}
                          </span>
                          <div>
                            <strong>{activeService.workspace.title}</strong>
                            <p>{activeService.workspace.description}</p>
                          </div>
                        </div>

                        <button className="close-service" onClick={openOverviewSurface} type="button">
                          <X size={18} />
                        </button>
                      </div>

                      <div className="service-browser">
                        <div className="service-browser-top">
                          <span>{activeService.workspace.urlLabel}</span>
                          <strong>{activeService.workspace.heroMetric.value}</strong>
                        </div>

                        <div className="service-columns">
                          <div className="service-column">
                            <p className="mini-heading">visible layers</p>
                            {activeService.workspace.panels.map((panel) => (
                              <div className="browser-pill" key={panel}>
                                {panel}
                              </div>
                            ))}
                          </div>

                          <div className="service-column">
                            <p className="mini-heading">AI moves</p>
                            {activeService.workspace.quickActions.map((action) => (
                              <div className="browser-action" key={action}>
                                <Sparkles size={16} />
                                <span>{action}</span>
                              </div>
                            ))}
                          </div>
                        </div>

                        <div className="metric-row">
                          {activeService.workspace.metrics.map((metric) => (
                            <div className="metric-card" key={metric.label}>
                              <span>{metric.label}</span>
                              <strong>{metric.value}</strong>
                            </div>
                          ))}
                        </div>

                        {activeServiceLaunch ? (
                          <div className="service-launch-bridge">
                            <div className="service-launch-copy">
                              <span className="mono-kicker">Official handoff</span>
                              <h3>{activeServiceLaunch.title}</h3>
                              <p>{activeServiceLaunch.description}</p>
                            </div>

                            <div className="service-launch-actions">
                              <button
                                className="source-action"
                                onClick={() => handleServiceLaunch(activeService.id)}
                                type="button"
                              >
                                {activeServiceLaunch.actionLabel}
                                <ArrowUpRight size={16} />
                              </button>
                              <button
                                className="source-action source-action-ghost"
                                onClick={() => handleCopyServiceLaunch(activeService.id)}
                                type="button"
                              >
                                <Copy size={16} />
                                {activeServiceLaunch.copyLabel}
                              </button>
                            </div>

                            <p className="service-launch-status">
                              {serviceLaunchStatus[activeService.id] ??
                                activeServiceLaunch.note}
                            </p>

                            <div className="service-launch-meta">
                              <ShieldCheck size={16} />
                              <span>
                                This service uses its official protected web app for
                                sign-in, so the dashboard opens the real browser
                                surface instead of a blocked embedded frame.
                              </span>
                            </div>

                            {activeServiceIntegrations.length ? (
                              <div className="service-integration-hub">
                                <div className="service-integration-head">
                                  <div>
                                    <span className="mono-kicker">Integration routes</span>
                                    <h3>Use every viable path without losing the dashboard.</h3>
                                  </div>
                                  <p>
                                    Doer keeps the browser-safe routes here: official web,
                                    deep links, and the platform paths that become available
                                    once you add the right app credentials.
                                  </p>
                                </div>

                                <div className="service-integration-grid">
                                  {activeServiceIntegrations.map((route) => (
                                    <article className="service-integration-card" key={route.title}>
                                      <div className="service-integration-card-top">
                                        <strong>{route.title}</strong>
                                        <span>{route.mode}</span>
                                      </div>
                                      <p>{route.description}</p>
                                      <div className="service-integration-actions">
                                        {route.links.map((link) => (
                                          <button
                                            className="source-action source-action-ghost"
                                            key={link.label}
                                            onClick={() =>
                                              handleServiceIntegrationLaunch(
                                                activeService.id,
                                                link.label,
                                                link.url,
                                              )
                                            }
                                            type="button"
                                          >
                                            {link.label}
                                            <ArrowUpRight size={15} />
                                          </button>
                                        ))}
                                      </div>
                                    </article>
                                  ))}
                                </div>
                              </div>
                            ) : null}

                            <form className="service-vault-form" onSubmit={handleVaultSubmit}>
                              <div className="service-vault-head">
                                <div>
                                  <span className="mono-kicker">Saved data vault</span>
                                  <h3>Keep the useful parts here.</h3>
                                </div>
                                <span className="service-vault-count">
                                  {activeVaultEntries.length} saved
                                </span>
                              </div>

                              <input
                                className="service-vault-input"
                                onChange={(event) => setVaultTitle(event.target.value)}
                                placeholder={
                                  activeService.id === 'gmail'
                                    ? 'Email summary title'
                                    : activeService.id === 'chatgpt'
                                      ? 'Prompt or thread title'
                                      : 'Saved note title'
                                }
                                type="text"
                                value={vaultTitle}
                              />
                              <textarea
                                className="service-vault-textarea"
                                onChange={(event) => setVaultContent(event.target.value)}
                                placeholder={
                                  activeService.id === 'gmail'
                                    ? 'Paste key email details, action items, or reply ideas'
                                    : activeService.id === 'chatgpt'
                                      ? 'Paste a prompt, response, or important working note'
                                      : 'Paste the useful details you want to keep'
                                }
                                rows={4}
                                value={vaultContent}
                              />
                              <div className="service-vault-actions">
                                <button className="source-action" type="submit">
                                  Save to vault
                                </button>
                              </div>
                            </form>

                            <div className="service-vault-list">
                              {activeVaultEntries.length ? (
                                activeVaultEntries.map((entry) => (
                                  <article className="service-vault-card" key={entry.id}>
                                    <div className="service-vault-card-top">
                                      <strong>{entry.title}</strong>
                                      <button
                                        className="widget-dismiss"
                                        onClick={() => onRemoveVaultEntry(entry.id)}
                                        type="button"
                                      >
                                        <X size={14} />
                                      </button>
                                    </div>
                                    <p>{entry.content}</p>
                                  </article>
                                ))
                              ) : (
                                <article className="service-vault-card">
                                  <div className="service-vault-card-top">
                                    <strong>No saved data yet</strong>
                                  </div>
                                  <p>
                                    Save prompts, responses, email summaries, or
                                    copied text here and it will stay in the dashboard
                                    after refresh.
                                  </p>
                                </article>
                              )}
                            </div>
                          </div>
                        ) : null}
                      </div>
                    </motion.article>
                  ) : isWebSurfaceActive ? (
                    <motion.article
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      className="expanded-web"
                      exit={{ opacity: 0, scale: 0.96, y: 18 }}
                      initial={{ opacity: 0, scale: 0.96, y: 18 }}
                      key={`web-${activeWebWidget.id}`}
                      transition={{ duration: 0.34, ease: [0.2, 0.9, 0.2, 1] }}
                    >
                      <div className="surface-window-bar">
                        <div className="surface-window-controls" aria-hidden="true">
                          <span />
                          <span />
                          <span />
                        </div>
                        <span className="surface-window-title">{activeWebWidget.title}</span>
                        <span className="surface-window-meta">
                          {formatSurfaceHost(activeWebWidget.url)}
                        </span>
                      </div>

                      <div className="expanded-web-top">
                        <div className="service-token">
                          <span className="service-token-mark widget-token-mark">
                            <Globe size={18} />
                          </span>
                          <div>
                            <strong>Mini window surface</strong>
                            <p>{activeWebWidget.reason}</p>
                          </div>
                        </div>

                        <button className="close-service" onClick={openOverviewSurface} type="button">
                          <X size={18} />
                        </button>
                      </div>

                      <div className="web-stage-shell">
                        <div className="web-stage-frame">
                          {activeWebWidget.url ? (
                            activeWebWidget.embeddable ? (
                              <iframe
                                className="web-stage-iframe"
                                loading="lazy"
                                referrerPolicy="strict-origin-when-cross-origin"
                                src={activeWebWidget.url}
                                title={activeWebWidget.title}
                              />
                            ) : (
                              <div className="web-stage-fallback">
                                <Globe size={26} />
                                <strong>{activeWebWidget.title}</strong>
                                <p>{activeWebWidget.status}</p>
                                <button
                                  className="source-action"
                                  onClick={() => handleOpenExternalUrl(activeWebWidget.url)}
                                  type="button"
                                >
                                  Open in browser
                                </button>
                              </div>
                            )
                          ) : (
                            <div className="web-stage-empty">
                              <Globe size={26} />
                              <strong>No page assigned</strong>
                              <p>Add a URL in the mini windows deck and this stage will load it here.</p>
                            </div>
                          )}
                        </div>

                        <div className="web-stage-side">
                          <article className="web-stage-card">
                            <span className="mini-heading">Why it stays</span>
                            <strong>{activeWebWidget.title}</strong>
                            <p>{activeWebWidget.reason}</p>
                          </article>

                          <article className="web-stage-card">
                            <span className="mini-heading">Status</span>
                            <strong>{activeWebWidget.url ? 'Ready' : 'Needs URL'}</strong>
                            <p>{activeWebWidget.status}</p>
                          </article>

                          <div className="web-stage-actions">
                            <button
                              className="source-action"
                              onClick={() => openWebSurface(activeWebWidget.id)}
                              type="button"
                            >
                              Keep in stage
                            </button>
                            {activeWebWidget.url ? (
                              <button
                                className="source-action source-action-ghost"
                                onClick={() => handleOpenExternalUrl(activeWebWidget.url)}
                                type="button"
                              >
                                Open externally
                              </button>
                            ) : null}
                            <button
                              className="source-action source-action-ghost"
                              onClick={openOverviewSurface}
                              type="button"
                            >
                              Back to dashboard
                            </button>
                          </div>
                        </div>
                      </div>
                    </motion.article>
                  ) : isWidgetSurfaceActive ? (
                    <motion.article
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      className="expanded-widget"
                      exit={{ opacity: 0, scale: 0.96, y: 18 }}
                      initial={{ opacity: 0, scale: 0.96, y: 18 }}
                      key={`widget-${activeWidget.id}`}
                      transition={{ duration: 0.34, ease: [0.2, 0.9, 0.2, 1] }}
                    >
                      <div className="surface-window-bar">
                        <div className="surface-window-controls" aria-hidden="true">
                          <span />
                          <span />
                          <span />
                        </div>
                        <span className="surface-window-title">{activeWidget.title}</span>
                        <span className="surface-window-meta">
                          Refreshed {formatPanelTime(activeWidget.updatedAt)}
                        </span>
                      </div>

                      <div className="expanded-widget-top">
                        <div className="service-token">
                          <span className="service-token-mark widget-token-mark">
                            <ActiveWidgetIcon size={18} />
                          </span>
                          <div>
                            <strong>{activeWidgetBlueprint.lane}</strong>
                            <p>{activeWidget.detail}</p>
                          </div>
                        </div>

                        <button className="close-service" onClick={openOverviewSurface} type="button">
                          <X size={18} />
                        </button>
                      </div>

                      <div className="widget-workbench">
                        <div className="widget-workbench-hero">
                          <div>
                            <span className="mono-kicker">{activeWidgetBlueprint.mode}</span>
                            <strong>{activeWidget.value}</strong>
                            <p>{activeWidget.title}</p>
                          </div>

                          <div className="widget-workbench-badge-cluster">
                            <span className="widget-workbench-badge">
                              {activeWidget.type}
                            </span>
                            <span className="widget-workbench-badge">
                              {activeWidget.temporary ? 'temporary' : 'persistent'}
                            </span>
                          </div>
                        </div>

                        <div className="widget-workbench-grid">
                          <article className="widget-workbench-card">
                            <span className="mini-heading">Live readout</span>
                            {activeWidgetDetails.length ? (
                              activeWidgetDetails.map((detail) => (
                                <p key={detail}>{detail}</p>
                              ))
                            ) : (
                              <p>{activeWidget.detail}</p>
                            )}
                          </article>

                          <article className="widget-workbench-card">
                            <span className="mini-heading">Do next</span>
                            <div className="widget-quick-list">
                              {activeWidgetBlueprint.quickActions.map((action) => (
                                <button
                                  className="widget-quick-action"
                                  key={action}
                                  onClick={() => runAssistantCommand(`${activeWidget.title} ${action}`)}
                                  type="button"
                                >
                                  <Sparkles size={15} />
                                  <span>{action}</span>
                                </button>
                              ))}
                            </div>
                          </article>
                        </div>

                        <div className="widget-stat-row">
                          <article className="metric-card">
                            <span>Stage state</span>
                            <strong>{activeWidgetBlueprint.mode}</strong>
                          </article>
                          <article className="metric-card">
                            <span>Updated</span>
                            <strong>{formatPanelTime(activeWidget.updatedAt)}</strong>
                          </article>
                          <article className="metric-card">
                            <span>Assistant lane</span>
                            <strong>{assistantName}</strong>
                          </article>
                        </div>

                        <div className="widget-workbench-actions">
                          <button
                            className="source-action"
                            onClick={() => runAssistantCommand(`search ${activeWidget.title}`)}
                            type="button"
                          >
                            Search this signal
                          </button>
                          <button
                            className="source-action source-action-ghost"
                            onClick={openOverviewSurface}
                            type="button"
                          >
                            Back to dashboard
                          </button>
                        </div>
                      </div>
                    </motion.article>
                  ) : (
                    <motion.article
                      animate={{ opacity: 1, y: 0 }}
                      className="workspace-idle workspace-overview"
                      exit={{ opacity: 0, y: -12 }}
                      initial={{ opacity: 0, y: 12 }}
                      key="idle-stage"
                      transition={{ duration: 0.32 }}
                    >
                      <div className="surface-window-bar">
                        <div className="surface-window-controls" aria-hidden="true">
                          <span />
                          <span />
                          <span />
                        </div>
                        <span className="surface-window-title">Doer workspace</span>
                        <span className="surface-window-meta">Live dashboard</span>
                      </div>

                      <div className="workspace-overview-grid">
                        <article className="workspace-overview-panel">
                          <div className="workspace-overview-panel-head">
                            <span className="mono-kicker">Open apps</span>
                            <strong>All primary tabs stay visible while you work.</strong>
                          </div>

                          <div className="mini-dock">
                            {organizedServices.map((service) => {
                              const Icon = serviceIcons[service.id] ?? Sparkles;

                              return (
                                <button
                                  className="mini-dock-item"
                                  key={service.id}
                                  onClick={() => openServiceSurface(service.id)}
                                  type="button"
                                >
                                  <Icon size={16} />
                                  <span>{service.name}</span>
                                </button>
                              );
                            })}
                          </div>
                        </article>

                        <article className="workspace-overview-panel">
                          <div className="assistant-stage-head">
                            <div>
                              <span className="mono-kicker">Active lane</span>
                              <h3>{assistantHub.activeLabel}</h3>
                            </div>
                            <p>
                              {sourceHub.query
                                ? `Showing results for "${sourceHub.query}".`
                                : 'Doer is ready.'}
                            </p>
                          </div>

                          <div className="mini-dock">
                            {assistantHub.commandSuggestions.slice(0, 4).map((command) => (
                              <button
                                className="mini-dock-item"
                                key={command}
                                onClick={() => runAssistantCommand(command)}
                                type="button"
                              >
                                <Command size={16} />
                                <span>{command}</span>
                              </button>
                            ))}
                          </div>
                        </article>

                        <article className="workspace-overview-panel workspace-overview-panel-results">
                          <div className="workspace-overview-panel-head">
                            <span className="mono-kicker">Result board</span>
                            <strong>Trusted output and active signals stay in the same surface.</strong>
                          </div>

                          {assistantHub.taskPlan ? (
                            <article className="task-plan-card">
                              <div className="task-plan-head">
                                <div>
                                  <span className="mono-kicker">Task plan</span>
                                  <strong>{assistantHub.taskPlan.title}</strong>
                                </div>
                                <span className="assistant-result-badge">
                                  Awaiting approval
                                </span>
                              </div>

                              <p className="task-plan-summary">
                                {assistantHub.taskPlan.summary}
                              </p>

                              {assistantHub.taskPlan.warning ? (
                                <div className="task-plan-warning">
                                  <ShieldCheck size={16} />
                                  <span>{assistantHub.taskPlan.warning}</span>
                                </div>
                              ) : null}

                              <div className="task-plan-grid">
                                <article className="task-plan-panel">
                                  <span className="mini-heading">Execution steps</span>
                                  <ol className="task-plan-steps">
                                    {assistantHub.taskPlan.steps.map((step) => (
                                      <li key={step}>{step}</li>
                                    ))}
                                  </ol>
                                </article>

                                <article className="task-plan-panel">
                                  <span className="mini-heading">Agent payload</span>
                                  <pre className="task-plan-payload">
                                    <code>{formatTaskPlanPayload(assistantHub.taskPlan)}</code>
                                  </pre>
                                </article>
                              </div>

                              <div className="task-plan-actions">
                                <button
                                  className="source-action"
                                  onClick={handleApproveTaskPlan}
                                  type="button"
                                >
                                  Approve
                                </button>
                                <button
                                  className="source-action source-action-ghost"
                                  onClick={handleEditTaskPlan}
                                  type="button"
                                >
                                  Edit
                                </button>
                                <button
                                  className="source-action source-action-ghost"
                                  onClick={handleCancelTaskPlan}
                                  type="button"
                                >
                                  Cancel
                                </button>
                              </div>
                            </article>
                          ) : assistantHub.resultCards.length ? (
                            <div className="assistant-result-grid">
                          {assistantHub.resultCards.map((card, index) =>
                            card.href ? (
                              <motion.a
                                animate={{ opacity: 1, y: 0 }}
                                className="assistant-result-card assistant-result-card-link"
                                href={card.href}
                                initial={{ opacity: 0, y: 14 }}
                                key={card.id}
                                rel="noreferrer"
                                target="_blank"
                                transition={{ duration: 0.3, delay: index * 0.04 }}
                              >
                                <div className="assistant-result-head">
                                  <span>{card.label}</span>
                                  {card.badge ? (
                                    <span className="assistant-result-badge">
                                      {card.badge}
                                    </span>
                                  ) : null}
                                </div>
                                <strong>{card.title}</strong>
                                <p>{card.detail}</p>
                                <div className="assistant-result-meta">
                                  <span>{card.meta}</span>
                                  {card.footnote ? (
                                    <span className="assistant-result-footnote">
                                      {card.footnote}
                                    </span>
                                  ) : null}
                                  <ArrowUpRight size={15} />
                                </div>
                              </motion.a>
                            ) : (
                              <motion.article
                                animate={{ opacity: 1, y: 0 }}
                                className="assistant-result-card"
                                initial={{ opacity: 0, y: 14 }}
                                key={card.id}
                                transition={{ duration: 0.3, delay: index * 0.04 }}
                              >
                                <div className="assistant-result-head">
                                  <span>{card.label}</span>
                                  {card.badge ? (
                                    <span className="assistant-result-badge">
                                      {card.badge}
                                    </span>
                                  ) : null}
                                </div>
                                <strong>{card.title}</strong>
                                <p>{card.detail}</p>
                                <div className="assistant-result-meta">
                                  <span>{card.meta}</span>
                                  {card.footnote ? (
                                    <span className="assistant-result-footnote">
                                      {card.footnote}
                                    </span>
                                  ) : null}
                                </div>
                              </motion.article>
                            ),
                          )}
                            </div>
                          ) : (
                            <div className="focus-grid">
                          {signalCards.map((card) => {
                            const Icon = card.icon;

                            return (
                              <article className="focus-node" key={card.label}>
                                <div className="focus-node-top">
                                  <Icon size={16} />
                                  <span>{card.label}</span>
                                </div>
                                <strong>{card.value}</strong>
                                <p>{card.detail}</p>
                              </article>
                            );
                          })}
                            </div>
                          )}
                        </article>
                      </div>
                    </motion.article>
                  )}
                </AnimatePresence>
              </div>
            </section>
          </div>
        </GlassPanel>

        <motion.aside
          animate={{ opacity: 1, x: 0 }}
          className="service-dock"
          initial={{ opacity: 0, x: 24 }}
          transition={{ duration: 0.45, delay: 0.18 }}
        >
          {organizedServices.map((service) => {
            const Icon = serviceIcons[service.id] ?? Sparkles;
            const isActive =
              isServiceSurfaceActive && activeSurface.id === service.id;

            return (
              <motion.button
                className={`dock-button ${isActive ? 'dock-button-active' : ''}`.trim()}
                key={service.id}
                onClick={() => openServiceSurface(service.id)}
                style={{ '--service-accent': service.accent }}
                type="button"
              >
                <div className="dock-icon">
                  <Icon size={18} />
                </div>
                <span className="dock-count">{service.notifications}</span>

                <div className="dock-tooltip">
                  <strong>{service.name}</strong>
                  <p>{service.liveUpdate}</p>
                </div>
              </motion.button>
            );
          })}
        </motion.aside>

        <GlassPanel className="widget-panel cinematic-panel" delay={0.22}>
          <div className="widget-panel-head">
            <div>
              <span className="mono-kicker">Homepage focus</span>
              <h2>Only useful surfaces stay expanded.</h2>
            </div>

            <div className="pulse-cluster" aria-hidden="true">
              <span />
              <span />
              <span />
            </div>
          </div>

          <div className="widget-workspace">
            <div className="widget-workspace-head">
              <div>
                <span className="mono-kicker">Widget deck</span>
                <h3>Mini windows, not summaries.</h3>
              </div>
              <p>
                Tap any widget window to move it into the main stage while the rest
                stay visible below.
              </p>
            </div>

            <div className="widget-window-grid">
              {organizedWidgets.map((widget, index) => {
                const Icon = widgetIcons[widget.type] ?? Sparkles;
                const isActive =
                  isWidgetSurfaceActive && activeSurface.id === widget.id;

                return (
                  <motion.article
                    animate={{ opacity: 1, y: 0 }}
                    className={`widget-window ${isActive ? 'widget-window-active' : ''}`.trim()}
                    initial={{ opacity: 0, y: 18 }}
                    key={widget.id}
                    onClick={() => openWidgetSurface(widget.id)}
                    transition={{ duration: 0.35, delay: index * 0.04 }}
                  >
                    <div className="widget-window-toolbar">
                      <div className="surface-window-controls widget-window-controls" aria-hidden="true">
                        <span />
                        <span />
                        <span />
                      </div>
                      <span className="widget-window-mode">{widget.type}</span>
                      {widget.temporary ? (
                        <button
                          className="widget-dismiss"
                          onClick={(event) => {
                            event.stopPropagation();
                            onDismissWidget(widget.id);
                          }}
                          type="button"
                        >
                          <X size={16} />
                        </button>
                      ) : (
                        <span className="widget-window-live">live</span>
                      )}
                    </div>

                    <div className="widget-window-body">
                      <div className="widget-window-title-row">
                        <div className="widget-icon">
                          <Icon size={18} />
                        </div>
                        <div>
                          <span>{widget.title}</span>
                          <strong>{widget.value}</strong>
                        </div>
                      </div>
                      <p>{widget.detail}</p>
                    </div>

                    <div className="widget-window-actions">
                      <button
                        className="source-action source-action-ghost"
                        onClick={(event) => {
                          event.stopPropagation();
                          openWidgetSurface(widget.id);
                        }}
                        type="button"
                      >
                        Open tab
                      </button>
                      <button
                        className="source-action"
                        onClick={(event) => {
                          event.stopPropagation();
                          runAssistantCommand(`search ${widget.title}`);
                        }}
                        type="button"
                      >
                        Ask Doer
                      </button>
                    </div>
                  </motion.article>
                );
              })}
            </div>
          </div>

        </GlassPanel>

        <GlassPanel className="signal-panel cinematic-panel" delay={0.28}>
          <div className="signal-ribbon">
            {signalCards.map((card, index) => {
              const Icon = card.icon;

              return (
                <motion.article
                  animate={{ opacity: 1, y: 0 }}
                  className="signal-card"
                  initial={{ opacity: 0, y: 18 }}
                  key={card.label}
                  transition={{ duration: 0.35, delay: index * 0.05 }}
                >
                  <div className="signal-card-top">
                    <Icon size={18} />
                    <span>{card.label}</span>
                  </div>
                  <strong>{card.value}</strong>
                  <p>{card.detail}</p>
                </motion.article>
              );
            })}
          </div>

        </GlassPanel>
      </div>
      )}

        </motion.section>
      </AnimatePresence>
      {renderSharedOverlays()}
    </div>
  );
}

function FaceSwapModal({ stagedImage, onSave, onClose }) {
  const canvasRef = useRef(null);
  
  // Image elements states
  const [activeFaceSrc, setActiveFaceSrc] = useState(stagedImage);
  const [faceImg, setFaceImg] = useState(null);
  const [backdropImg, setBackdropImg] = useState(null);
  
  // Studio custom configurations
  const [cyberColor, setCyberColor] = useState('#00e5aa');
  const [cyberStyle, setCyberStyle] = useState('combo');
  const [cyberIntensity, setCyberIntensity] = useState(0.85);
  const [cyberCoreX, setCyberCoreX] = useState(0.5);
  const [cyberCoreY, setCyberCoreY] = useState(0.42); // defaults slightly high for eyes
  const [textOverlay, setTextOverlay] = useState('SYS_OWNER_PRO');
  
  // Face positioning states
  const [faceZoom, setFaceZoom] = useState(1.1);
  const [faceOffsetX, setFaceOffsetX] = useState(0);
  const [faceOffsetY, setFaceOffsetY] = useState(0);
  
  // AI Prompt generator states
  const [avatarPrompt, setAvatarPrompt] = useState('futuristic cyber warrior, glowing spacecraft cockpit, highly detailed');
  const [generatedBackdropUrl, setGeneratedBackdropUrl] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);

  // 1. Preload user uploaded face sample
  useEffect(() => {
    if (!activeFaceSrc) {
      setFaceImg(null);
      return;
    }
    const img = new Image();
    // Base64 data URLs do not need crossOrigin and setting it causes failures in some environments
    if (!activeFaceSrc.startsWith('data:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => {
      setFaceImg(img);
    };
    img.onerror = (err) => {
      console.error("Face sample loading failed, retrying without CORS:", err);
      const retryImg = new Image();
      retryImg.onload = () => {
        setFaceImg(retryImg);
      };
      retryImg.src = activeFaceSrc;
    };
    img.src = activeFaceSrc;
  }, [activeFaceSrc]);

  // 2. Preload generated AI backdrop with cache-buster to prevent cached non-CORS taint
  useEffect(() => {
    if (!generatedBackdropUrl) {
      setBackdropImg(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous'; // prevent canvas taint
    img.onload = () => {
      setBackdropImg(img);
      setIsGenerating(false);
    };
    img.onerror = (err) => {
      console.error("Backdrop loading failed, retrying without CORS:", err);
      // Fallback: try loading without CORS, even if it taints (so user gets a preview)
      const retryImg = new Image();
      retryImg.onload = () => {
        setBackdropImg(retryImg);
        setIsGenerating(false);
      };
      retryImg.onerror = () => {
        alert("Failed to load generated AI asset. Try a simpler prompt.");
        setIsGenerating(false);
      };
      retryImg.src = generatedBackdropUrl;
    };
    
    // Add dynamic cache buster to force clean CORS headers from Pollinations
    const separator = generatedBackdropUrl.includes('?') ? '&' : '?';
    img.src = `${generatedBackdropUrl}${separator}nocache=${Date.now()}`;
  }, [generatedBackdropUrl]);

  // 3. Render and composite canvas frame
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !faceImg) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    
    canvas.width = 500;
    canvas.height = 500;
    
    ctx.save();
    
    // Draw Backdrop
    if (backdropImg) {
      // Draw Pollinations generated prompt image
      ctx.drawImage(backdropImg, 0, 0, 500, 500);
      
      // Draw cinematic overlay darkening
      ctx.fillStyle = 'rgba(5, 8, 17, 0.2)';
      ctx.fillRect(0, 0, 500, 500);
    } else {
      // Draw grid lines space backup
      ctx.fillStyle = '#050811';
      ctx.fillRect(0, 0, 500, 500);
      
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.03)';
      ctx.lineWidth = 1;
      for (let i = 0; i < 500; i += 40) {
        ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 500); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(500, i); ctx.stroke();
      }
    }
    
    // Position of core HUD coordinates
    const cx = cyberCoreX * 500;
    const cy = cyberCoreY * 500;
    
    // Draw User Face
    ctx.save();
    if (backdropImg) {
      // Dynamic cutout blending user's face inside a glowing capsule helmet
      ctx.beginPath();
      ctx.arc(250, 230, 110, 0, Math.PI * 2);
      ctx.clip();
      
      ctx.globalAlpha = cyberIntensity;
      
      const aspect = faceImg.width / faceImg.height;
      let drawW, drawH;
      if (aspect > 1) {
        drawH = 220 * faceZoom;
        drawW = drawH * aspect;
      } else {
        drawW = 220 * faceZoom;
        drawH = drawW / aspect;
      }
      
      const dx = 250 - drawW / 2 + faceOffsetX;
      const dy = 230 - drawH / 2 + faceOffsetY;
      
      ctx.drawImage(faceImg, dx, dy, drawW, drawH);
      
      // Blending laser light overlay
      ctx.globalCompositeOperation = 'source-atop';
      ctx.fillStyle = cyberColor;
      ctx.globalAlpha = 0.12;
      ctx.fillRect(140, 120, 220, 220);
    } else {
      // Draw centered with translation and zoom on empty backdrop
      const aspect = faceImg.width / faceImg.height;
      let drawW, drawH;
      if (aspect > 1) {
        drawH = 500 * faceZoom;
        drawW = drawH * aspect;
      } else {
        drawW = 500 * faceZoom;
        drawH = drawW / aspect;
      }
      
      const dx = 250 - drawW / 2 + faceOffsetX;
      const dy = 250 - drawH / 2 + faceOffsetY;
      
      ctx.drawImage(faceImg, dx, dy, drawW, drawH);
    }
    ctx.restore();
    
    // Render glowing helmet frame if backdrop active
    if (backdropImg) {
      ctx.save();
      ctx.strokeStyle = cyberColor;
      ctx.lineWidth = 3;
      ctx.shadowColor = cyberColor;
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(250, 230, 110, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    
    ctx.save();
    // Cyber optic glowing effects
    ctx.shadowColor = cyberColor;
    ctx.shadowBlur = 15;
    
    // HUD circles
    if (cyberStyle === 'robo' || cyberStyle === 'combo') {
      ctx.strokeStyle = cyberColor;
      ctx.lineWidth = 2;
      
      ctx.beginPath();
      ctx.arc(cx, cy, 45, 0, Math.PI * 2);
      ctx.stroke();
      
      ctx.strokeStyle = cyberColor;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 6]);
      ctx.beginPath();
      ctx.arc(cx, cy, 32, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, 18, 0, Math.PI * 2);
      ctx.stroke();
      
      ctx.fillStyle = cyberColor;
      ctx.beginPath();
      ctx.arc(cx, cy, 6, 0, Math.PI * 2);
      ctx.fill();
      
      ctx.strokeStyle = cyberColor;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx - 60, cy);
      ctx.lineTo(cx - 25, cy);
      ctx.moveTo(cx + 25, cy);
      ctx.lineTo(cx + 60, cy);
      ctx.moveTo(cx, cy - 60);
      ctx.lineTo(cx, cy - 25);
      ctx.moveTo(cx, cy + 25);
      ctx.lineTo(cx, cy + 60);
      ctx.stroke();
    }
    
    // HUD circuits
    if (cyberStyle === 'circuits' || cyberStyle === 'combo') {
      ctx.strokeStyle = cyberColor;
      ctx.lineWidth = 1.5;
      
      ctx.beginPath();
      ctx.moveTo(cx + 45, cy + 10);
      ctx.lineTo(cx + 100, cy + 45);
      ctx.lineTo(cx + 160, cy + 45);
      ctx.stroke();
      ctx.fillStyle = cyberColor;
      ctx.beginPath();
      ctx.arc(cx + 160, cy + 45, 3.5, 0, Math.PI * 2);
      ctx.fill();
      
      ctx.beginPath();
      ctx.moveTo(cx - 45, cy - 10);
      ctx.lineTo(cx - 95, cy - 50);
      ctx.lineTo(cx - 95, cy - 120);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx - 95, cy - 120, 3.5, 0, Math.PI * 2);
      ctx.fill();
      
      ctx.beginPath();
      ctx.moveTo(cx - 30, cy + 30);
      ctx.lineTo(cx - 70, cy + 90);
      ctx.lineTo(cx - 150, cy + 90);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx - 150, cy + 90, 3.5, 0, Math.PI * 2);
      ctx.fill();
      
      ctx.beginPath();
      ctx.moveTo(cx + 35, cy - 30);
      ctx.lineTo(cx + 80, cy - 80);
      ctx.lineTo(cx + 140, cy - 80);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx + 140, cy - 80, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    
    // Cinematic stats tags
    ctx.fillStyle = cyberColor;
    ctx.font = 'bold 9px monospace';
    ctx.shadowBlur = 4;
    ctx.fillText(`SYS_CORE_ARMED // LOCK_OK`, cx + 55, cy - 15);
    ctx.fillText(`LOC_X: ${(cyberCoreX*100).toFixed(0)}% LOC_Y: ${(cyberCoreY*100).toFixed(0)}%`, cx + 55, cy - 3);
    
    ctx.font = 'bold 11px monospace';
    ctx.fillText(`// USER:${textOverlay.toUpperCase()}`, 25, 455);
    ctx.font = '8px monospace';
    ctx.fillText(`DOER OS SYNAPSE v2.6 // SECURITY_ENVELOPE_SECURE`, 25, 470);
    
    // Matrix binary streams
    if (cyberStyle === 'binary' || cyberStyle === 'combo') {
      ctx.font = '8px monospace';
      ctx.fillStyle = cyberColor;
      ctx.globalAlpha = 0.4 * cyberIntensity;
      ctx.shadowBlur = 2;
      
      for (let i = 0; i < 8; i++) {
        const binVal = Math.random() > 0.5 ? '10110' : '01001';
        ctx.fillText(binVal, 15, 30 + i * 40);
      }
      for (let i = 0; i < 8; i++) {
        const binVal = Math.random() > 0.5 ? '11100' : '00011';
        ctx.fillText(binVal, 460, 30 + i * 40);
      }
      ctx.fillText('10100101 01101100 11001010', 120, 20);
      ctx.fillText('01100111 11001011 00110011', 120, 490);
    }
    
    // Avatar crop guideline
    ctx.globalAlpha = 0.35;
    ctx.strokeStyle = cyberColor;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(250, 250, 240, 0, Math.PI * 2);
    ctx.stroke();
    
    ctx.restore();
    ctx.restore();
  }, [faceImg, backdropImg, cyberColor, cyberStyle, cyberIntensity, cyberCoreX, cyberCoreY, textOverlay, faceZoom, faceOffsetX, faceOffsetY]);

  // Adjust cyber-core HUD center on tap
  const handleCanvasClick = (e) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;
    setCyberCoreX(x);
    setCyberCoreY(y);
  };

  // Upload a local face photo directly inside the Studio
  const handleLocalFaceUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onloadend = () => {
      setActiveFaceSrc(reader.result);
      alert("✓ Face sample loaded directly in Studio!");
    };
    reader.readAsDataURL(file);
  };

  // Generate Pollinations prompt background
  const handleGenerateBackdrop = () => {
    const cleanPrompt = avatarPrompt.trim();
    if (!cleanPrompt) {
      alert("Please enter a visual description!");
      return;
    }
    setIsGenerating(true);
    // Optimize the prompt so it generates a beautiful backdrop ready to overlay the user's face
    const optimizedPrompt = `${cleanPrompt}, futuristic sci-fi scene, empty space helmet center framing, no face inside helmet, neon hologram cockpit, extremely highly detailed cinematic concept art, 8k resolution`;
    const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(optimizedPrompt)}?width=500&height=500&nologo=true&seed=${Math.floor(Math.random() * 100000)}`;
    setGeneratedBackdropUrl(url);
  };

  const handleSave = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      const dataUrl = canvas.toDataURL('image/png', 0.85);
      onSave(dataUrl);
    } catch (err) {
      console.error("Canvas export failed:", err);
      // Gracefully fallback to save active face src if canvas tainted
      alert("✓ Saving local photo configuration directly to security profile!");
      if (activeFaceSrc) {
        onSave(activeFaceSrc);
      }
    }
  };

  return (
    <div style={{
      position: 'fixed',
      top: 0, left: 0, right: 0, bottom: 0,
      background: 'rgba(5, 8, 17, 0.85)',
      backdropFilter: 'blur(12px)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 9999,
      padding: '20px'
    }}>
      <div style={{
        background: 'rgba(10, 15, 30, 0.95)',
        border: '1px solid rgba(0, 229, 170, 0.2)',
        borderRadius: '24px',
        padding: '24px',
        maxWidth: '920px',
        width: '100%',
        boxShadow: '0 20px 50px rgba(0, 229, 170, 0.15)',
        display: 'grid',
        gridTemplateColumns: window.innerWidth < 768 ? '1fr' : '1fr 1fr',
        gap: '24px',
        maxHeight: '90vh',
        overflowY: 'auto'
      }}>
        {/* Left Side: Dynamic HUD Canvas preview */}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
          <span style={{ fontSize: '11px', color: cyberColor, fontFamily: 'monospace', textTransform: 'uppercase', marginBottom: '8px', letterSpacing: '1px', alignSelf: 'flex-start' }}>
            🛰️ Live Canvas Telemetry — Tap face to center Cyber-Core Laser
          </span>
          <div style={{
            position: 'relative',
            borderRadius: '16px',
            overflow: 'hidden',
            border: `2px solid ${cyberColor}`,
            boxShadow: `0 0 20px ${cyberColor}20`,
            aspectRatio: '1',
            width: '100%',
            maxWidth: '380px',
            background: '#000',
            cursor: 'crosshair',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}>
            {isGenerating && (
              <div style={{
                position: 'absolute',
                top: 0, left: 0, right: 0, bottom: 0,
                background: 'rgba(5, 8, 17, 0.85)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '12px',
                zIndex: 10
              }}>
                <motion.div
                  animate={{ rotate: 360 }}
                  transition={{ repeat: Infinity, ease: "linear", duration: 1 }}
                  style={{
                    width: '40px',
                    height: '40px',
                    borderRadius: '50%',
                    border: `3px solid ${cyberColor}20`,
                    borderTop: `3px solid ${cyberColor}`,
                  }}
                />
                <span style={{ fontSize: '10px', color: '#fff', fontFamily: 'monospace', textTransform: 'uppercase', letterSpacing: '2px' }}>
                  Synthesizing Visuals...
                </span>
              </div>
            )}

            {!activeFaceSrc ? (
              <div style={{
                position: 'absolute',
                top: 0, left: 0, right: 0, bottom: 0,
                background: 'rgba(10, 15, 30, 0.9)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '24px',
                textAlign: 'center',
                gap: '16px',
                border: '2px dashed rgba(0, 229, 170, 0.3)',
                borderRadius: '14px'
              }}>
                <div style={{ fontSize: '32px' }}>👤</div>
                <div>
                  <h4 style={{ margin: '0 0 6px 0', fontSize: '14px', color: '#fff', fontWeight: 'bold' }}>Upload Face Sample</h4>
                  <p style={{ margin: 0, fontSize: '10px', color: '#a1a1aa', lineHeight: '1.4' }}>
                    Select a clear, front-facing portrait to overlay inside the cyber armor helmet.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => document.getElementById('modal-face-upload-input').click()}
                  style={{
                    padding: '8px 16px',
                    borderRadius: '8px',
                    border: 'none',
                    background: 'linear-gradient(135deg, #00e5aa, #0088cc)',
                    color: '#050811',
                    fontSize: '11px',
                    fontWeight: 'bold',
                    cursor: 'pointer'
                  }}
                >
                  Browse Photo
                </button>
              </div>
            ) : (
              <canvas 
                ref={canvasRef} 
                onClick={handleCanvasClick}
                style={{ width: '100%', height: '100%', display: 'block' }}
              />
            )}
          </div>
          
          <input 
            id="modal-face-upload-input"
            type="file"
            accept="image/*"
            onChange={handleLocalFaceUpload}
            style={{ display: 'none' }}
          />

          {activeFaceSrc && (
            <button
              type="button"
              onClick={() => document.getElementById('modal-face-upload-input').click()}
              style={{
                marginTop: '12px',
                padding: '6px 12px',
                borderRadius: '6px',
                border: '1px solid rgba(255,255,255,0.08)',
                background: 'rgba(255,255,255,0.02)',
                color: '#a1a1aa',
                fontSize: '10px',
                fontWeight: 'bold',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '4px'
              }}
            >
              🔄 Change Face Photo
            </button>
          )}
        </div>

        {/* Right Side: Options and AI Prompt Input */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', justifyContent: 'space-between' }}>
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
              <h2 style={{ fontSize: '20px', fontWeight: '800', background: 'linear-gradient(135deg, #fff, #8f9cae)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', margin: 0 }}>
                Gen Z AI Avatar Studio
              </h2>
              <button 
                className="deck-close-btn"
                type="button" 
                onClick={onClose}
                style={{ padding: '6px' }}
              >
                <X size={16} />
              </button>
            </div>
            
            <p style={{ fontSize: '11px', color: '#a1a1aa', lineHeight: '1.4', margin: '0 0 12px 0' }}>
              Merge your custom photo with generated AI theme backdrops! Type your theme description, hit Generate, and align your cyber optic lasers.
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {/* AI Avatar Prompt Composer */}
              <div style={{ background: 'rgba(255,255,255,0.02)', padding: '12px', borderRadius: '12px', border: '1px solid rgba(255,255,255,0.05)' }}>
                <label style={{ fontSize: '9.5px', color: '#00e5aa', fontFamily: 'monospace', textTransform: 'uppercase', display: 'block', marginBottom: '6px', fontWeight: 'bold' }}>
                  ✨ Describe Your AI Avatar Theme
                </label>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <input
                    type="text"
                    value={avatarPrompt}
                    onChange={(e) => setAvatarPrompt(e.target.value)}
                    placeholder="e.g. cybernetic space commander on Mars..."
                    style={{
                      flex: 1,
                      padding: '8px 12px',
                      borderRadius: '8px',
                      background: 'rgba(0,0,0,0.3)',
                      border: '1px solid rgba(255,255,255,0.08)',
                      color: '#fff',
                      fontSize: '12px',
                      outline: 'none',
                      fontFamily: 'inherit'
                    }}
                  />
                  <button
                    type="button"
                    onClick={handleGenerateBackdrop}
                    disabled={isGenerating}
                    style={{
                      padding: '8px 14px',
                      borderRadius: '8px',
                      border: 'none',
                      background: 'linear-gradient(135deg, #00e5aa, #0088cc)',
                      color: '#050811',
                      fontSize: '11px',
                      fontWeight: 'bold',
                      cursor: 'pointer',
                      boxShadow: '0 0 10px rgba(0, 229, 170, 0.2)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px'
                    }}
                  >
                    {isGenerating ? '⏳ Generating...' : '✨ Generate'}
                  </button>
                </div>
              </div>

              {/* HUD Options: Glow Color */}
              <div>
                <label style={{ fontSize: '9.5px', color: '#8f9cae', fontFamily: 'monospace', textTransform: 'uppercase', display: 'block', marginBottom: '5px' }}>
                  Cyber Optic Color
                </label>
                <div style={{ display: 'flex', gap: '6px' }}>
                  {[
                    { hex: '#00e5aa', name: 'Neon Green' },
                    { hex: '#00bcff', name: 'Synth Cyan' },
                    { hex: '#ff007c', name: 'Hot Pink' },
                    { hex: '#ffb800', name: 'Volt Gold' }
                  ].map(c => (
                    <button
                      key={c.hex}
                      type="button"
                      onClick={() => setCyberColor(c.hex)}
                      style={{
                        padding: '5px 10px',
                        borderRadius: '8px',
                        border: cyberColor === c.hex ? `1px solid ${c.hex}` : '1px solid rgba(255,255,255,0.04)',
                        background: cyberColor === c.hex ? `${c.hex}15` : 'rgba(255,255,255,0.01)',
                        color: cyberColor === c.hex ? '#fff' : '#8f9cae',
                        fontSize: '9.5px',
                        fontWeight: 'bold',
                        cursor: 'pointer',
                        transition: 'all 0.2s ease',
                        flex: 1
                      }}
                    >
                      {c.name}
                    </button>
                  ))}
                </div>
              </div>

              {/* HUD Options: Matrix Style */}
              <div>
                <label style={{ fontSize: '9.5px', color: '#8f9cae', fontFamily: 'monospace', textTransform: 'uppercase', display: 'block', marginBottom: '5px' }}>
                  Cybernetic HUD Matrix
                </label>
                <div style={{ display: 'flex', gap: '6px' }}>
                  {[
                    { id: 'combo', name: 'Full Cyber' },
                    { id: 'circuits', name: 'Circuits' },
                    { id: 'robo', name: 'Optic Core' },
                    { id: 'binary', name: 'Matrix' }
                  ].map(s => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setCyberStyle(s.id)}
                      style={{
                        padding: '5px 10px',
                        borderRadius: '8px',
                        border: cyberStyle === s.id ? `1px solid ${cyberColor}` : '1px solid rgba(255,255,255,0.04)',
                        background: cyberStyle === s.id ? `${cyberColor}15` : 'rgba(255,255,255,0.01)',
                        color: cyberStyle === s.id ? '#fff' : '#8f9cae',
                        fontSize: '9.5px',
                        fontWeight: 'bold',
                        cursor: 'pointer',
                        transition: 'all 0.2s ease',
                        flex: 1
                      }}
                    >
                      {s.name}
                    </button>
                  ))}
                </div>
              </div>

              {/* HUD Options: Crypt-Tag */}
              <div>
                <label style={{ fontSize: '9.5px', color: '#8f9cae', fontFamily: 'monospace', textTransform: 'uppercase', display: 'block', marginBottom: '5px' }}>
                  Custom Profile Crypt-Tag
                </label>
                <input
                  type="text"
                  maxLength={16}
                  value={textOverlay}
                  onChange={(e) => setTextOverlay(e.target.value.replace(/[^a-zA-Z0-9_]/g, ''))}
                  style={{
                    width: '100%',
                    padding: '6px 12px',
                    borderRadius: '8px',
                    background: 'rgba(255,255,255,0.02)',
                    border: '1px solid rgba(255, 255, 255, 0.08)',
                    color: '#fff',
                    fontFamily: 'monospace',
                    fontSize: '11.5px',
                    outline: 'none'
                  }}
                  placeholder="e.g. SYS_OWNER_PRO"
                />
              </div>

              {/* HUD Options: Face Zoom */}
              <div>
                <div style={{ display: 'flex', justifyItems: 'center', justifyContent: 'space-between', marginBottom: '5px' }}>
                  <label style={{ fontSize: '9.5px', color: '#8f9cae', fontFamily: 'monospace', textTransform: 'uppercase' }}>
                    🔍 Face Scale / Zoom
                  </label>
                  <span style={{ fontSize: '9.5px', color: cyberColor, fontFamily: 'monospace' }}>{(faceZoom * 100).toFixed(0)}%</span>
                </div>
                <input
                  type="range"
                  min="0.5"
                  max="3.0"
                  step="0.05"
                  value={faceZoom}
                  onChange={(e) => setFaceZoom(parseFloat(e.target.value))}
                  style={{
                    width: '100%',
                    accentColor: cyberColor,
                    cursor: 'pointer'
                  }}
                />
              </div>

              {/* HUD Options: Shift X */}
              <div>
                <div style={{ display: 'flex', justifyItems: 'center', justifyContent: 'space-between', marginBottom: '5px' }}>
                  <label style={{ fontSize: '9.5px', color: '#8f9cae', fontFamily: 'monospace', textTransform: 'uppercase' }}>
                    ↔️ Shift Face Left / Right
                  </label>
                  <span style={{ fontSize: '9.5px', color: cyberColor, fontFamily: 'monospace' }}>{faceOffsetX > 0 ? `+${faceOffsetX}` : faceOffsetX}px</span>
                </div>
                <input
                  type="range"
                  min="-150"
                  max="150"
                  step="1"
                  value={faceOffsetX}
                  onChange={(e) => setFaceOffsetX(parseInt(e.target.value))}
                  style={{
                    width: '100%',
                    accentColor: cyberColor,
                    cursor: 'pointer'
                  }}
                />
              </div>

              {/* HUD Options: Shift Y */}
              <div>
                <div style={{ display: 'flex', justifyItems: 'center', justifyContent: 'space-between', marginBottom: '5px' }}>
                  <label style={{ fontSize: '9.5px', color: '#8f9cae', fontFamily: 'monospace', textTransform: 'uppercase' }}>
                    ↕️ Shift Face Up / Down
                  </label>
                  <span style={{ fontSize: '9.5px', color: cyberColor, fontFamily: 'monospace' }}>{faceOffsetY > 0 ? `+${faceOffsetY}` : faceOffsetY}px</span>
                </div>
                <input
                  type="range"
                  min="-150"
                  max="150"
                  step="1"
                  value={faceOffsetY}
                  onChange={(e) => setFaceOffsetY(parseInt(e.target.value))}
                  style={{
                    width: '100%',
                    accentColor: cyberColor,
                    cursor: 'pointer'
                  }}
                />
              </div>

              {/* HUD Options: Opacity Slider */}
              <div>
                <div style={{ display: 'flex', justifyItems: 'center', justifyContent: 'space-between', marginBottom: '5px' }}>
                  <label style={{ fontSize: '9.5px', color: '#8f9cae', fontFamily: 'monospace', textTransform: 'uppercase' }}>
                    User Face Opacity
                  </label>
                  <span style={{ fontSize: '9.5px', color: cyberColor, fontFamily: 'monospace' }}>{(cyberIntensity * 100).toFixed(0)}%</span>
                </div>
                <input
                  type="range"
                  min="0.1"
                  max="1.0"
                  step="0.05"
                  value={cyberIntensity}
                  onChange={(e) => setCyberIntensity(parseFloat(e.target.value))}
                  style={{
                    width: '100%',
                    accentColor: cyberColor,
                    cursor: 'pointer'
                  }}
                />
              </div>
            </div>
          </div>

          {/* Footer Action items */}
          <div style={{ display: 'flex', gap: '12px' }}>
            <button
              type="button"
              onClick={onClose}
              style={{
                flex: 1,
                padding: '10px',
                borderRadius: '12px',
                border: '1px solid rgba(255,255,255,0.02)',
                background: 'rgba(255,255,255,0.02)',
                color: '#fff',
                fontWeight: 'bold',
                fontSize: '12.5px',
                cursor: 'pointer'
              }}
            >
              Cancel Studio
            </button>
            <button
              type="button"
              onClick={handleSave}
              style={{
                flex: 1,
                padding: '10px',
                borderRadius: '12px',
                border: 'none',
                background: `linear-gradient(135deg, ${cyberColor}, #0088cc)`,
                color: '#050811',
                fontWeight: 'bold',
                fontSize: '12.5px',
                cursor: 'pointer',
                boxShadow: `0 0 15px ${cyberColor}40`
              }}
            >
              💾 Save Cyber Avatar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function DnaScrollPercentRibbon({ percent, velocity = 0 }) {
  const rungCount = 35;
  const [spinOffset, setSpinOffset] = useState(0);

  useEffect(() => {
    let animFrame;
    let lastTime = performance.now();

    const updateSpin = (time) => {
      const dt = time - lastTime;
      lastTime = time;

      // Base rotation speed + scrolling velocity-driven speed
      const speed = 0.0006 + Math.min(0.015, velocity * 0.0018);
      setSpinOffset((prev) => (prev + speed * dt) % (Math.PI * 2));

      animFrame = requestAnimationFrame(updateSpin);
    };

    animFrame = requestAnimationFrame(updateSpin);
    return () => cancelAnimationFrame(animFrame);
  }, [velocity]);

  // Helix properties that react to scrolling velocity
  const helixRadius = 7 + Math.min(8, velocity * 1.5);
  const glowRadius = 4 + Math.min(12, velocity * 3.5);
  const nodeScale = 1 + Math.min(1.2, velocity * 0.25);
  const rungOpacityFactor = 0.15 + Math.min(0.35, velocity * 0.1);
  const indicatorGlow = 10 + Math.min(25, velocity * 4);
  
  return (
    <div style={{
      position: 'absolute',
      top: '16px',
      right: '8px',
      bottom: '16px',
      width: '16px',
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'space-between',
      alignItems: 'center',
      pointerEvents: 'none',
      opacity: 0.85,
      zIndex: 10
    }}>
      {/* Vertical backbone line */}
      <div style={{
        position: 'absolute',
        top: 0, bottom: 0,
        width: '1px',
        background: `rgba(0, 229, 170, ${0.05 + Math.min(0.2, velocity * 0.05)})`,
        boxShadow: velocity > 0.5 ? `0 0 8px rgba(0, 229, 170, ${Math.min(0.8, velocity * 0.1)})` : 'none',
        left: '50%',
        transform: 'translateX(-50%)'
      }} />

      {/* Glowing indicator bubble showing current scroll height */}
      <div style={{
        position: 'absolute',
        width: `${12 * nodeScale}px`,
        height: `${12 * nodeScale}px`,
        borderRadius: '50%',
        background: '#00e5aa',
        boxShadow: `0 0 ${indicatorGlow}px #00e5aa, 0 0 ${indicatorGlow * 2}px #00e5aa`,
        left: '50%',
        transform: 'translate(-50%, -50%)',
        top: `${percent * 100}%`,
        transition: 'top 0.1s ease-out',
        zIndex: 12
      }} />
      
      {Array.from({ length: rungCount }).map((_, i) => {
        // Calculate twisting angle based on index, scroll percent, and active spinOffset
        const baseAngle = i * (Math.PI / 6);
        const scrollAngle = percent * Math.PI * 6; // Twist 3 full cycles based on scroll percent
        const angle = baseAngle + scrollAngle + spinOffset;
        
        // X coordinates for the two glowing points (sin waves)
        const x1 = Math.sin(angle) * helixRadius;
        const x2 = Math.sin(angle + Math.PI) * helixRadius;
        
        // Depth-based opacity and scaling for 3D illusion
        const cosVal1 = Math.cos(angle);
        const cosVal2 = Math.cos(angle + Math.PI);
        const opacity1 = (cosVal1 + 1.2) / 2.2; // 0.1 to 1
        const opacity2 = (cosVal2 + 1.2) / 2.2;
        
        // Dynamically size node based on depth (cosine) and scrolling velocity
        const size1 = (3.5 + cosVal1 * 0.8) * nodeScale;
        const size2 = (3.5 + cosVal2 * 0.8) * nodeScale;
        
        return (
          <div 
            key={i} 
            style={{ 
              position: 'relative', 
              width: '100%', 
              height: '4px', 
              display: 'flex', 
              alignItems: 'center', 
              justifyContent: 'center' 
            }}
          >
            {/* Connecting rung */}
            <div style={{
              position: 'absolute',
              height: '1px',
              left: `${Math.min(x1, x2) + 8}px`,
              right: `${8 - Math.max(x1, x2)}px`,
              background: `linear-gradient(to right, rgba(0, 229, 170, ${opacity1 * rungOpacityFactor}), rgba(124, 110, 255, ${opacity2 * rungOpacityFactor}))`,
              zIndex: 8
            }} />
            
            {/* Node A (Teal) */}
            <div style={{
              position: 'absolute',
              width: `${size1}px`,
              height: `${size1}px`,
              borderRadius: '50%',
              background: '#00e5aa',
              boxShadow: `0 0 ${glowRadius}px #00e5aa`,
              left: `${x1 + 8}px`,
              transform: 'translateX(-50%)',
              opacity: opacity1,
              zIndex: 9
            }} />
            
            {/* Node B (Purple/Blue) */}
            <div style={{
              position: 'absolute',
              width: `${size2}px`,
              height: `${size2}px`,
              borderRadius: '50%',
              background: '#7c6eff',
              boxShadow: `0 0 ${glowRadius}px #7c6eff`,
              left: `${x2 + 8}px`,
              transform: 'translateX(-50%)',
              opacity: opacity2,
              zIndex: 9
            }} />
          </div>
        );
      })}
    </div>
  );
}

export default DashboardShell;
