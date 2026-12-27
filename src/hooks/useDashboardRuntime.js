import { startTransition, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut as firebaseSignOut } from 'firebase/auth';
import { useBackgroundAudio, CURATED_MP3S } from '../components/BackgroundAudioProvider.jsx';

import { interpretAssistantCommand } from '../../shared/assistantCommandEngine.js';
import {
  authenticateWithGoogle,
  bootstrapDashboard,
  connectSourceConnector,
  chatWithAssistant,
  chatWithDirectCloudFallback,
  fetchAssistantProfile,
  fetchAuthSession,
  fetchSourceConnectors,
  inspectWebWidgetUrl,
  logoutAuthSession,
  recordAssistantInteraction,
  searchFederatedSources,
  syncSourceConnectors,
  tryOllamaChat,
  updateAssistantProfile,
  checkIdentityAvailabilityOnServer,
  registerIdentityOnServer,
  fetchCreatorsFromServer,
  fetchSharedResearchesFromServer,
  shareResearchOnServer,
} from '../services/dashboardApi.js';
import {
  recordLocalHealthEvent,
  submitAssistantFeedback,
} from '../services/feedbackTelemetry.js';
import {
  pushLiveRunEvent,
  setLiveQueryContext,
  updateLiveNasaImages,
  updateLiveResearch,
} from '../services/doerLiveBus.js';
import {
  detectSpaceTopic,
  fetchNasaSpaceImages,
  searchFreeStudentKnowledge,
} from '../services/openKnowledgeClient.js';
import { auth as firebaseAuth, googleProvider, db } from '../firebase.js';
import { ref, onValue, push, set } from 'firebase/database';

const STORAGE_KEY = 'doer-dashboard-ui';
const LOADING_LABELS = [
  'Loading your settings and preferences...',
  'Finding news and updates based on your interests...',
  'Connecting your saved tools and apps...',
  'Preparing your custom dashboard layout...',
];
const DEFAULT_ASSISTANT_STATUS =
  'Ask Doer to search websites, sync search platforms, or open any added tool.';
const MAX_ACTIVITY_ITEMS = 6;
const DEFAULT_OWNER_CLAIM = {
  contactEmail: '',
  jurisdiction: 'India',
  ownerName: 'Priyanshu Deshwal',
  proofReference: 'Design drafts, original React source code, and project files created by the owner.',
  publicNotice:
    'This entire website, the layout designs, button systems, and code are original works created and owned by Priyanshu Deshwal.',
  registrationId: 'Owner-held design files',
  rightsBasis: 'copyright',
  studioName: 'Doer',
  updatedAt: '2026-03-21T00:00:00.000Z',
};

function mapFirebaseUser(user) {
  if (!user) {
    return null;
  }

  return {
    email: user.email ?? '',
    id: user.uid,
    name: user.displayName ?? user.email ?? 'Google user',
    picture: user.photoURL ?? '',
  };
}
const DEFAULT_SOURCE_REGISTRY = [
  {
    category: 'Custom',
    id: 'live-source',
    name: 'My Added Sites',
    note: 'Add your own website links or news feeds, and Doer will search them first.',
    resultCount: 0,
    status: 'ready',
    statusLabel: 'Add websites',
  },
  {
    category: 'News',
    id: 'google-news',
    name: 'Google News',
    note: 'Latest news coverage from trusted publishers worldwide.',
    resultCount: 0,
    status: 'live',
    statusLabel: 'Live',
  },
  {
    category: 'Community',
    id: 'reddit',
    name: 'Reddit',
    note: 'Community discussions, opinions, and chatter on trending topics.',
    resultCount: 0,
    status: 'live',
    statusLabel: 'Live',
  },
  {
    category: 'Reference',
    id: 'wikipedia',
    name: 'Wikipedia',
    note: 'Quick encyclopedia summaries for facts and background checks.',
    resultCount: 0,
    status: 'live',
    statusLabel: 'Live',
  },
  {
    category: 'Weather',
    id: 'weather',
    name: 'Open-Meteo',
    note: 'Live weather updates and forecast data for climate searches.',
    resultCount: 0,
    status: 'live',
    statusLabel: 'Live',
  },
  {
    category: 'Social',
    id: 'x',
    name: 'X / Twitter',
    note: 'Real-time public posts and breaking tweets from around the world.',
    resultCount: 0,
    status: 'credential-required',
    statusLabel: 'Needs settings',
  },
];
const DEFAULT_AGENT_MEMORY = {
  planHistory: [],
  preferredPlatformByIntent: {},
};
const DEFAULT_AUTH_STATE = {
  error: null,
  isAuthenticated: false,
  isAuthenticating: false,
  isLoading: true,
  user: null,
};
const DEFAULT_ASSISTANT_LEARNING = {
  actionStyle: 'guided',
  actionLabel: 'Guided',
  detailLabel: 'Balanced',
  detailLevel: 'balanced',
  error: null,
  exampleCount: 0,
  isLoading: true,
  isSaving: false,
  language: 'auto',
  languageLabel: 'Auto',
  lastUpdatedAt: null,
  learnedTraits: [],
  promptEnvelope: {
    responseDirectives: ['Auto language lane', 'Calm tone', 'Balanced detail'],
    systemPrompt:
      'You are Doer, an adaptive AI operator. Match the user language and keep responses clear, calm, and actionable.',
  },
  successfulActions: 0,
  tone: 'calm',
  toneLabel: 'Calm',
  topIntents: [],
  topTopics: [],
  trainingStatus: {
    examplesNeededForFineTuning: 12,
    fineTuneReady: false,
    stage: 'collecting-examples',
  },
};
const EMPTY_WEB_WIDGETS = [
  {
    id: 'web-slot-1',
    label: 'Primary page',
    reason: 'Keep one core live page visible without leaving the dashboard.',
    title: 'Primary page',
    url: '',
    embeddable: false,
    status: 'Add a page that should stay in constant view.',
  },
  {
    id: 'web-slot-2',
    label: 'Community page',
    reason: 'Track a second surface for discussion, comments, or community signals.',
    title: 'Community page',
    url: '',
    embeddable: false,
    status: 'Add a community or discussion page here.',
  },
  {
    id: 'web-slot-3',
    label: 'Reference page',
    reason: 'Keep one reference or research page visible for fast checking.',
    title: 'Reference page',
    url: '',
    embeddable: false,
    status: 'Add a reference page here.',
  },
];
const DEFAULT_WEB_WIDGETS = [
  {
    id: 'web-slot-1',
    label: 'Primary page',
    reason: 'Keep a reference surface live in the dashboard for fast fact checks.',
    title: 'Wikipedia main page',
    url: 'https://en.wikipedia.org/wiki/Main_Page',
    embeddable: true,
    finalUrl: 'https://en.wikipedia.org/wiki/Main_Page',
    status: 'This page can run inside the dashboard widget.',
  },
  {
    id: 'web-slot-2',
    label: 'Community page',
    reason: 'Track the live tech conversation even when the source needs a browser handoff.',
    title: 'Hacker News front page',
    url: 'https://news.ycombinator.com/',
    embeddable: false,
    finalUrl: 'https://news.ycombinator.com/',
    status: 'This page needs an external browser window.',
  },
  {
    id: 'web-slot-3',
    label: 'Reference page',
    reason: 'Keep a world-news launch point ready for quick context checks.',
    title: 'BBC News',
    url: 'https://www.bbc.com/news',
    embeddable: false,
    finalUrl: 'https://www.bbc.com/news',
    status: 'This page needs an external browser window.',
  },
];

function toTimestamp(value) {
  return value ? new Date(value).getTime() : 0;
}

function slugify(value) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

function isUntouchedOwnerClaim(value = {}) {
  if (!value || typeof value !== 'object') {
    return true;
  }

  const visibleFields = [
    value.contactEmail,
    value.jurisdiction,
    value.ownerName,
    value.proofReference,
    value.registrationId,
    value.studioName,
  ].filter((field) => typeof field === 'string' && field.trim());

  return visibleFields.length === 0 && !value.updatedAt;
}

function readStoredUiState() {
  if (typeof window === 'undefined') {
    return {
      assistantActivity: [],
      agentMemory: DEFAULT_AGENT_MEMORY,
      dismissedWidgets: [],
      ownerClaim: DEFAULT_OWNER_CLAIM,
      serviceVault: [],
      webWidgets: DEFAULT_WEB_WIDGETS,
    };
  }

  try {
    const parsed = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '{}');

    return {
      assistantActivity: Array.isArray(parsed.assistantActivity)
        ? parsed.assistantActivity
            .map((entry) => sanitizeActivityEntry(entry))
            .filter(Boolean)
            .slice(-MAX_ACTIVITY_ITEMS)
        : [],
      agentMemory: sanitizeAgentMemory(parsed.agentMemory),
      dismissedWidgets: Array.isArray(parsed.dismissedWidgets)
        ? parsed.dismissedWidgets
        : [],
      ownerClaim: DEFAULT_OWNER_CLAIM,
      serviceVault: Array.isArray(parsed.serviceVault)
        ? parsed.serviceVault.filter(
            (entry) =>
              entry &&
              typeof entry.id === 'string' &&
              typeof entry.serviceId === 'string' &&
              typeof entry.title === 'string' &&
              typeof entry.content === 'string',
          )
        : [],
      webWidgets: mergeWebWidgets(
        Array.isArray(parsed.webWidgets) ? parsed.webWidgets : [],
      ),
    };
  } catch (error) {
    return {
      assistantActivity: [],
      agentMemory: DEFAULT_AGENT_MEMORY,
      dismissedWidgets: [],
      ownerClaim: DEFAULT_OWNER_CLAIM,
      serviceVault: [],
      webWidgets: DEFAULT_WEB_WIDGETS,
    };
  }
}

function sanitizeCometLinks(value = []) {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .filter(
      (link) =>
        link &&
        typeof link.id === 'string' &&
        typeof link.label === 'string' &&
        typeof link.title === 'string' &&
        typeof link.url === 'string',
    )
    .slice(0, 4);
}

function sanitizeActivityEntry(entry) {
  if (
    !entry ||
    typeof entry.id !== 'string' ||
    typeof entry.role !== 'string' ||
    typeof entry.text !== 'string'
  ) {
    return null;
  }

  return {
    commandLabel:
      typeof entry.commandLabel === 'string' ? entry.commandLabel : '',
    cometLinks: sanitizeCometLinks(entry.cometLinks),
    createdAt:
      typeof entry.createdAt === 'string'
        ? entry.createdAt
        : new Date().toISOString(),
    id: entry.id,
    role: entry.role,
    text: entry.text,
  };
}

function sanitizeOwnerClaim(value = {}) {
  return {
    ...DEFAULT_OWNER_CLAIM,
    contactEmail:
      typeof value.contactEmail === 'string' ? value.contactEmail.trim() : '',
    jurisdiction:
      typeof value.jurisdiction === 'string' ? value.jurisdiction.trim() : '',
    ownerName:
      typeof value.ownerName === 'string' ? value.ownerName.trim() : '',
    proofReference:
      typeof value.proofReference === 'string' ? value.proofReference.trim() : '',
    publicNotice:
      typeof value.publicNotice === 'string' && value.publicNotice.trim()
        ? value.publicNotice.trim()
        : DEFAULT_OWNER_CLAIM.publicNotice,
    registrationId:
      typeof value.registrationId === 'string' ? value.registrationId.trim() : '',
    rightsBasis:
      typeof value.rightsBasis === 'string' && value.rightsBasis.trim()
        ? value.rightsBasis.trim()
        : DEFAULT_OWNER_CLAIM.rightsBasis,
    studioName:
      typeof value.studioName === 'string' ? value.studioName.trim() : '',
    updatedAt:
      typeof value.updatedAt === 'string' ? value.updatedAt : '',
  };
}

function sanitizeAgentMemory(value = {}) {
  const preferredPlatformByIntent =
    value && typeof value.preferredPlatformByIntent === 'object'
      ? Object.fromEntries(
          Object.entries(value.preferredPlatformByIntent).filter(
            ([intent, platform]) =>
              typeof intent === 'string' && typeof platform === 'string',
          ),
        )
      : DEFAULT_AGENT_MEMORY.preferredPlatformByIntent;

  const planHistory = Array.isArray(value?.planHistory)
    ? value.planHistory
        .filter(
          (entry) =>
            entry &&
            typeof entry.action === 'string' &&
            typeof entry.commandText === 'string' &&
            typeof entry.platform === 'string',
        )
        .slice(0, 12)
    : DEFAULT_AGENT_MEMORY.planHistory;

  return {
    planHistory,
    preferredPlatformByIntent,
  };
}

function normalizeTaskContent(value = '') {
  const trimmed = `${value}`.trim().replace(/^["']|["']$/g, '');

  if (!trimmed) {
    return '';
  }

  const normalized =
    trimmed.charAt(0).toUpperCase() + trimmed.slice(1);

  return /[.!?]$/.test(normalized) ? normalized : `${normalized}.`;
}

function extractTaskContent(command = '') {
  const quotedMatch = command.match(/["“](.+?)["”]/);

  if (quotedMatch?.[1]) {
    return normalizeTaskContent(quotedMatch[1]);
  }

  const sayingMatch = command.match(
    /\b(?:saying|say|with the message|with message|content)\b[:\s]+(.+)$/i,
  );

  return normalizeTaskContent(sayingMatch?.[1] ?? '');
}

function extractTaskTarget(command = '') {
  if (/\bhr\b/i.test(command)) {
    return 'HR';
  }

  const targetMatch = command.match(
    /\b(?:to|for|from)\s+(.+?)(?:\s+(?:email|message|reply|saying|on)\b|$)/i,
  );

  return targetMatch?.[1]?.trim() ?? 'Primary contact';
}

function resolveTaskPlatform(command, services = [], agentMemory = DEFAULT_AGENT_MEMORY) {
  const normalizedCommand = command.toLowerCase();

  if (/\b(gmail|email|mail|inbox)\b/.test(normalizedCommand)) {
    return 'gmail';
  }

  if (/\b(whatsapp|chat|message|dm)\b/.test(normalizedCommand)) {
    return 'whatsapp';
  }

  if (/\b(instagram|insta|reel|story)\b/.test(normalizedCommand)) {
    return 'instagram';
  }

  if (/\b(facebook|messenger|fb)\b/.test(normalizedCommand)) {
    return 'facebook';
  }

  if (/\b(notion|notes|docs|document)\b/.test(normalizedCommand)) {
    return 'notion';
  }

  const actionPreference =
    /\b(reply|email|mail)\b/.test(normalizedCommand)
      ? agentMemory.preferredPlatformByIntent.reply_email
      : /\b(message|chat|dm)\b/.test(normalizedCommand)
        ? agentMemory.preferredPlatformByIntent.send_message
        : null;

  if (actionPreference && services.some((service) => service.id === actionPreference)) {
    return actionPreference;
  }

  return null;
}

function resolveTaskAction(command, platform) {
  const normalizedCommand = command.toLowerCase();

  if (platform === 'gmail') {
    return /\breply\b/.test(normalizedCommand) ? 'reply_email' : 'compose_email';
  }

  if (['whatsapp', 'instagram', 'facebook'].includes(platform)) {
    return /\breply\b/.test(normalizedCommand) ? 'reply_message' : 'send_message';
  }

  if (platform === 'notion') {
    return 'create_note';
  }

  return 'browser_task';
}

function shouldCreateTaskPlan(command, platform) {
  return (
    Boolean(platform) &&
    /\b(send|reply|draft|write|compose|post|upload|comment|message|submit|accept)\b/i.test(
      command,
    )
  );
}

function buildTaskSteps(plan) {
  if (plan.platform === 'gmail' && plan.action === 'reply_email') {
    return [
      'Open Gmail in the dashboard handoff or official Gmail web window.',
      `Find the latest email thread from ${plan.target}.`,
      'Open the thread and confirm it is the correct conversation.',
      'Click Reply in that Gmail thread.',
      `Insert the generated response: "${plan.content || 'Generated reply ready for review.'}"`,
      'Review recipient, tone, and thread context before sending.',
      'Send the reply and confirm success back in Doer.',
    ];
  }

  if (plan.platform === 'gmail') {
    return [
      'Open Gmail in the dashboard handoff or official Gmail web window.',
      'Click Compose to start a new email draft.',
      `Address the draft to ${plan.target}.`,
      `Insert the generated message: "${plan.content || 'Generated draft ready for review.'}"`,
      'Review recipient, subject, and message content.',
      'Send the email and confirm completion back in Doer.',
    ];
  }

  if (['whatsapp', 'instagram', 'facebook'].includes(plan.platform)) {
    return [
      `Open ${plan.serviceName} in the dashboard handoff or official web window.`,
      `Find the conversation or target related to ${plan.target}.`,
      'Open the correct thread or destination.',
      `Insert the generated message: "${plan.content || 'Generated message ready for review.'}"`,
      'Review the message against the live thread context.',
      'Send the message and return the result to Doer.',
    ];
  }

  return [
    `Open ${plan.serviceName || 'the target website'}.`,
    'Navigate to the page where the requested action happens.',
    'Fill the required fields using the generated content.',
    'Review the action for accuracy and confirmation.',
    'Submit the task and report the outcome back in Doer.',
  ];
}

function buildTaskPlan(command, { services = [], agentMemory = DEFAULT_AGENT_MEMORY } = {}) {
  const platform = resolveTaskPlatform(command, services, agentMemory);

  if (!shouldCreateTaskPlan(command, platform)) {
    return null;
  }

  const action = resolveTaskAction(command, platform);
  const service = services.find((candidate) => candidate.id === platform) ?? null;
  const target = extractTaskTarget(command);
  const content = extractTaskContent(command);
  const serviceName = service?.name ?? 'Web';
  const steps = buildTaskSteps({
    action,
    content,
    platform,
    serviceName,
    target,
  });

  return {
    action,
    commandText: command,
    content,
    id: `task-plan-${slugify(command) || Date.now().toString(36)}`,
    payload: {
      action,
      content: content || 'generated draft',
      platform,
      target,
    },
    platform,
    serviceId: service?.id ?? null,
    serviceName,
    steps,
    summary: `I converted this into a ${steps.length}-step ${serviceName} execution plan. Approve it before Doer acts.`,
    target,
    title:
      action === 'reply_email'
        ? `Reply to ${target} in ${serviceName}`
        : `Execute ${serviceName} task`,
    warning:
      action === 'reply_email' || action === 'compose_email'
        ? 'This action affects email delivery. Review recipient, tone, and content before sending.'
        : /\bfinancial|bank|payment|invoice|transfer\b/i.test(command)
          ? 'This task appears financially sensitive. Verify all details before approval.'
          : '',
  };
}

function learnFromTaskPlan(agentMemory, plan, outcome) {
  const nextMemory = sanitizeAgentMemory(agentMemory);

  if (outcome === 'approved') {
    nextMemory.preferredPlatformByIntent = {
      ...nextMemory.preferredPlatformByIntent,
      [plan.action]: plan.platform,
    };
  }

  nextMemory.planHistory = [
    {
      action: plan.action,
      commandText: plan.commandText,
      outcome,
      platform: plan.platform,
      savedAt: new Date().toISOString(),
      target: plan.target,
    },
    ...nextMemory.planHistory,
  ].slice(0, 12);

  return nextMemory;
}

function mergeSourceRegistry(sourceRegistry = [], connectors = []) {
  const baseRegistry =
    Array.isArray(sourceRegistry) && sourceRegistry.length
      ? sourceRegistry
      : DEFAULT_SOURCE_REGISTRY;

  return baseRegistry.map((entry) => {
    if (entry.id !== 'live-source') {
      return {
        ...entry,
      };
    }

    const connectorCount = Array.isArray(connectors) ? connectors.length : 0;

    return {
      ...entry,
      note: connectorCount
        ? `${connectorCount} public source${connectorCount === 1 ? '' : 's'} attached to Doer's live search lane.`
        : entry.note,
      resultCount: connectorCount,
      status: connectorCount ? 'connected' : 'ready',
      statusLabel: connectorCount ? `${connectorCount} attached` : 'Attach sources',
    };
  });
}

function createActivityEntry(role, text, commandLabel = '', options = {}) {
  return {
    cometLinks: sanitizeCometLinks(options.cometLinks),
    id: `${role}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    role,
    text,
    commandLabel,
    createdAt: new Date().toISOString(),
    isFallback: Boolean(options.isFallback),
    imageUrl: options.imageUrl || null,
    provider: options.provider || null,
    model: options.model || null,
    followUps: Array.isArray(options.followUps) ? options.followUps : [],
    sources: Array.isArray(options.sources) ? options.sources : [],
    query: options.query || null,
    contextUsed: Array.isArray(options.contextUsed) ? options.contextUsed : [],
    routeTier: options.routeTier || null,
    cacheHit: Boolean(options.cacheHit),
    tokensSaved: Number(options.tokensSaved || 0),
  };
}

function createVaultEntry(serviceId, title, content) {
  return {
    id: `vault-${serviceId}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    serviceId,
    title,
    content,
    createdAt: new Date().toISOString(),
  };
}

function mergeWebWidgets(storedWidgets = []) {
  if (
    storedWidgets.length &&
    storedWidgets.every(
      (widget) => !widget?.url || !`${widget.url}`.trim(),
    )
  ) {
    return DEFAULT_WEB_WIDGETS;
  }

  return DEFAULT_WEB_WIDGETS.map((slot) => {
    const stored = storedWidgets.find((entry) => entry?.id === slot.id);

    if (!stored) {
      return slot;
    }

    return {
      ...slot,
      ...stored,
      embeddable: Boolean(stored.embeddable),
      reason:
        typeof stored.reason === 'string' && stored.reason.trim()
          ? stored.reason
          : slot.reason,
      status:
        typeof stored.status === 'string' && stored.status.trim()
          ? stored.status
          : slot.status,
      title:
        typeof stored.title === 'string' && stored.title.trim()
          ? stored.title
          : slot.title,
      url:
        typeof stored.url === 'string' && stored.url.trim()
          ? stored.url
          : slot.url,
    };
  });
}

function trimActivity(entries) {
  return entries.slice(-MAX_ACTIVITY_ITEMS);
}

function sortWidgets(widgets) {
  return [...widgets].sort(
    (left, right) =>
      toTimestamp(right.updatedAt) - toTimestamp(left.updatedAt),
  );
}

function upsertWidget(widgets, incomingWidget) {
  if (!incomingWidget) {
    return widgets;
  }

  const existingIndex = widgets.findIndex(
    (widget) => widget.id === incomingWidget.id,
  );

  if (existingIndex === -1) {
    return sortWidgets([incomingWidget, ...widgets]);
  }

  const nextWidgets = [...widgets];
  nextWidgets[existingIndex] = {
    ...nextWidgets[existingIndex],
    ...incomingWidget,
  };

  return sortWidgets(nextWidgets);
}

function flattenConnectorItems(connectors) {
  return connectors
    .flatMap((connector) =>
      (connector.items ?? []).map((item) => ({
        ...item,
        connectorId: connector.id,
        sourceName: connector.name,
        aiDigest: connector.aiDigest,
      })),
    )
    .sort(
      (left, right) =>
        new Date(right.updatedAt).getTime() - new Date(left.updatedAt).getTime(),
    );
}

function formatTimeLabel(value) {
  if (!value) {
    return 'Standing by';
  }

  try {
    return new Date(value).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch (error) {
    return 'Standing by';
  }
}

function buildConnectorCards(connectors) {
  return connectors
    .filter((connector) => connector.status === 'ready' || connector.items?.length)
    .slice(0, 4)
    .map((connector) => ({
      id: connector.id,
      label: 'Live source',
      title: connector.name,
      detail:
        connector.aiDigest ||
        'Connected and ready for the next live sync cycle.',
      meta: connector.lastSyncAt
        ? `Synced ${formatTimeLabel(connector.lastSyncAt)}`
        : connector.status,
      href: connector.url,
    }));
}

function buildSearchCards(query, results) {
  return results.slice(0, 4).map((result, index) => ({
    id: `${result.connectorId ?? result.sourceName}-${index}`,
    label: result.sourceName ?? 'Live result',
    badge: result.validationLabel ?? '',
    footnote:
      result.validationReason ??
      result.trustReason ??
      '',
    title: result.title,
    detail: result.snippet,
    meta: [query ? `Match for "${query}"` : 'Live result', result.publisher ?? result.sourceName]
      .filter(Boolean)
      .join(' | '),
    href: result.url,
  }));
}

function buildAssistantResponseCards(payload = {}) {
  const sourceCards = Array.isArray(payload.sources)
    ? payload.sources.slice(0, 4).map((source, index) => ({
        id: source.id ?? `assistant-source-${index}`,
        label: source.publisher || 'Research source',
        badge: source.validationLabel || source.trustLabel || '',
        footnote: source.trustLabel || '',
        title: source.title || `Source ${index + 1}`,
        detail: source.snippet || 'Linked source available.',
        meta: [payload.mode === 'research' ? 'Research mode' : 'Assistant source', source.publisher]
          .filter(Boolean)
          .join(' | '),
        href: source.url || '',
      }))
    : [];
  const remainingSlots = Math.max(0, 4 - sourceCards.length);
  const insightCards = Array.isArray(payload.insights)
    ? payload.insights.slice(0, remainingSlots).map((insight, index) => ({
        id: `assistant-insight-${index}`,
        label: 'Insight',
        title: `Doer insight ${index + 1}`,
        detail: insight,
        meta: payload.mode === 'brainstorm' ? 'Brainstorm mode' : 'Assistant analysis',
      }))
    : [];

  return [...sourceCards, ...insightCards].slice(0, 4);
}

function formatWebWidgetHost(url) {
  if (!url) {
    return 'Waiting for a pinned page';
  }

  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch (error) {
    return 'Pinned page';
  }
}

function buildWebWidgetCards(webWidgets) {
  return webWidgets.slice(0, 3).map((widget) => ({
    id: widget.id,
    label: 'Mini window',
    title: widget.title,
    detail: widget.reason || widget.status,
    meta: formatWebWidgetHost(widget.url),
    href: widget.url || '',
  }));
}

function buildWidgetSurfaceCard(widget) {
  if (!widget) {
    return [];
  }

  return [
    {
      id: widget.id,
      label: 'Widget surface',
      title: widget.title,
      detail: widget.detail,
      meta: widget.value,
    },
  ];
}

function buildOwnerClaimCards(ownerClaim) {
  if (!ownerClaim?.ownerName) {
    return [
      {
        id: 'owner-claim-empty',
        label: 'Legal notice',
        title: 'Ownership details are still empty',
        detail: 'The dedicated legal page is reserved for ownership and proof details.',
        meta: 'Action needed',
      },
    ];
  }

  return [
    {
      id: 'owner-claim-active',
      label: 'Legal notice',
      title: ownerClaim.ownerName,
      detail:
        ownerClaim.proofReference ||
        ownerClaim.registrationId ||
        'Ownership details are visible in the legal notice panel.',
      meta: ownerClaim.rightsBasis || 'copyright',
    },
  ];
}

function buildSectionCards(sectionId, { dashboard, ownerClaim, sourceHub, webWidgets }) {
  switch (sectionId) {
    case 'sources':
      return buildConnectorCards(sourceHub.connectors);
    case 'web':
      return buildWebWidgetCards(webWidgets);
    case 'legal':
      return buildOwnerClaimCards(ownerClaim);
    case 'media':
      return [
        {
          id: 'media-orbit',
          label: 'Media controls',
          title: 'Media orbit',
          detail: 'Use the two YouTube slots to keep music or video ready inside the dashboard.',
          meta: '2 presets',
        },
      ];
    case 'home':
    default:
      return dashboard.widgets.slice(0, 3).map((widget) => ({
        id: `${widget.id}-home`,
        label: 'Dashboard',
        title: widget.title,
        detail: widget.detail,
        meta: widget.value,
      }));
  }
}

function buildSourceRegistryCards(sourceRegistry = []) {
  return sourceRegistry.slice(0, 4).map((provider) => ({
    id: `provider-${provider.id}`,
    label: provider.category ?? 'Source',
    title: provider.name,
    detail: provider.note,
    meta: provider.statusLabel ?? provider.status ?? 'Live',
  }));
}

function buildPageCards(
  pageId,
  { assistantName = 'Doer', dashboard, ownerClaim, sourceHub, webWidgets },
) {
  switch (pageId) {
    case 'chat':
      return [
        {
          id: 'page-chat',
          label: 'AI workspace',
          title: `${assistantName} conversation`,
          detail:
            'Talk to Doer here, search the web, and move through the website with direct commands.',
          meta: `${dashboard.services.length} connected apps`,
        },
      ];
    case 'voice':
      return [
        {
          id: 'page-voice',
          label: 'Voice command',
          title: 'Voice command center',
          detail:
            'This page keeps listening, live transcript, and spoken replies in one dedicated surface.',
          meta: 'Hands-free control',
        },
      ];
    case 'run':
      return [
        {
          id: 'page-run',
          label: 'Execution',
          title: 'Run and approve actions',
          detail:
            'Plans, approvals, and browser-task payloads stay here so execution feels controlled and clean.',
          meta: 'Approval required',
        },
      ];
    case 'apps':
      return dashboard.services.slice(0, 4).map((service) => ({
        id: `${service.id}-apps-page`,
        label: 'Connected app',
        title: service.name,
        detail: service.liveUpdate,
        meta: service.workspace.heroMetric.value,
      }));
    case 'research':
      return sourceHub.results.length
        ? buildSearchCards(sourceHub.query, sourceHub.results)
        : buildSourceRegistryCards(sourceHub.sourceRegistry);
    case 'media':
      return [
        {
          id: 'page-media',
          label: 'Media',
          title: 'Media orbit',
          detail:
            'Keep music and video controls in a separate surface so the rest of the workspace stays calm.',
          meta: '2 orbit slots',
        },
      ];
    case 'pages':
      return buildWebWidgetCards(webWidgets);
    case 'legal':
      return buildOwnerClaimCards(ownerClaim);
    case 'home':
    default:
      return dashboard.widgets.slice(0, 3).map((widget) => ({
        id: `${widget.id}-home-page`,
        label: 'Overview',
        title: widget.title,
        detail: widget.detail,
        meta: widget.value,
      }));
  }
}

function buildPageOpenMessage(pageId, assistantName = 'Doer') {
  switch (pageId) {
    case 'chat':
      return `${assistantName} is now focused on chat. Ask for a search, a summary, or a website action from here.`;
    case 'voice':
      return `Voice command center is ready. Turn on Live ${assistantName} when you want hands-free control.`;
    case 'run':
      return 'Execution view is open. Plans, approvals, and action payloads are ready for review.';
    case 'apps':
      return 'Apps view is open. Connected services are staged in a cleaner, easier-to-scan layout.';
    case 'research':
      return 'Research view is open. Search, verify, and compare trusted sources here.';
    case 'media':
      return 'Media view is open. Music and video controls are ready without cluttering the main workspace.';
    case 'pages':
      return 'Pinned pages are open. Your mini windows and web surfaces are ready in their own area.';
    case 'legal':
      return 'Legal ownership is open. The website ownership notice and proof references are ready for review.';
    case 'home':
    default:
      return 'Back on the home command center. Overview, live alerts, and quick launches are ready.';
  }
}

function buildServiceOpenMessage(service) {
  const nextAction = service.workspace.quickActions?.[0];

  return [
    `Opening ${service.name}.`,
    `${service.workspace.title} is ready.`,
    nextAction ? `Next best move: ${nextAction}.` : service.liveUpdate,
  ]
    .filter(Boolean)
    .join(' ');
}

function buildWidgetOpenMessage(widget) {
  if (!widget) {
    return DEFAULT_ASSISTANT_STATUS;
  }

  if (/ai affinity/i.test(widget.title)) {
    return `${widget.title} is now in focus. It shows how the current news cycle aligns with your recent interests so Doer can prioritize the right signals.`;
  }

  const widgetRole =
    widget.type === 'ai'
      ? 'AI insight'
      : widget.type === 'discovery'
        ? 'discovery signal'
        : widget.type === 'event'
          ? 'event watch'
          : widget.type === 'memory'
            ? 'memory view'
            : widget.type === 'security'
              ? 'security surface'
              : widget.type === 'system'
                ? 'system surface'
                : 'widget';

  return [
    `Opening ${widget.title}.`,
    `${widgetRole} is now in the main stage.`,
    widget.value ? `${widget.value} is the lead signal right now.` : '',
    widget.detail,
  ]
    .filter(Boolean)
    .join(' ');
}

function buildCometLinks(cards = []) {
  return cards
    .filter((card) => card.href)
    .slice(0, 3)
    .map((card, index) => ({
      id: `${card.id}-comet-${index}`,
      label: card.label,
      title: card.title,
      url: card.href,
    }));
}

function buildServiceCards(service) {
  return [
    {
      id: `${service.id}-surface`,
      label: 'Opened panel',
      title: service.workspace.title,
      detail: service.workspace.description,
      meta: service.workspace.heroMetric.value,
    },
    ...service.workspace.metrics.slice(0, 3).map((metric) => ({
      id: `${service.id}-${metric.label}`,
      label: service.name,
      title: metric.value,
      detail: metric.label,
      meta: service.liveUpdate,
    })),
  ].slice(0, 4);
}

function buildSyncWidget(connectors) {
  const leadConnector = connectors.find((connector) => connector.items?.length);
  const leadItem = leadConnector?.items?.[0];

  if (!leadConnector) {
    return null;
  }

  return {
    id: 'source-pulse',
    title: 'Source pulse',
    type: 'discovery',
    value: leadConnector.name,
    detail:
      leadItem?.title ??
      leadConnector.aiDigest ??
      'Live source updates were refreshed successfully.',
    temporary: true,
    updatedAt: leadItem?.updatedAt ?? new Date().toISOString(),
  };
}

function buildSearchWidget(query, results) {
  const leadResult = results[0];

  return {
    id: `search-${slugify(query) || 'live'}`,
    title: 'Search pulse',
    type: 'ai',
    value: leadResult ? `${results.length} live hits` : query,
    detail: leadResult
      ? `${leadResult.title} is leading the results for "${query}".`
      : `No direct matches for "${query}" yet. Try syncing more public sources.`,
    temporary: true,
    updatedAt: leadResult?.updatedAt ?? new Date().toISOString(),
  };
}

function buildDigestWidget(summaryText, leadTimestamp) {
  return {
    id: 'ai-live-digest',
    title: 'AI digest',
    type: 'ai',
    value: 'Live briefing',
    detail: summaryText,
    temporary: true,
    updatedAt: leadTimestamp ?? new Date().toISOString(),
  };
}

function buildVaultWidget(entry, serviceName) {
  return {
    id: `vault-${entry.serviceId}`,
    title: 'Vault memory',
    type: 'memory',
    value: serviceName,
    detail: `${entry.title} was saved to your local dashboard vault.`,
    temporary: true,
    updatedAt: entry.createdAt,
  };
}

function buildOwnerWidget(ownerClaim) {
  const claimLabel =
    ownerClaim.ownerName || ownerClaim.studioName || 'Protected claim';
  const proofLabel =
    ownerClaim.registrationId || ownerClaim.proofReference || 'Proof pending';

  return {
    id: 'vision-ownership-shield',
    title: 'Vision shield',
    type: 'security',
    value: claimLabel,
    detail: `Rights basis: ${ownerClaim.rightsBasis.replace(/-/g, ' ')}. Reference: ${proofLabel}.`,
    updatedAt: ownerClaim.updatedAt || new Date().toISOString(),
  };
}

function buildSourceSummary(connectors, results, activeQuery) {
  const liveResults = results.length ? results : flattenConnectorItems(connectors);
  const activeSources = connectors.filter((connector) => connector.items?.length);
  const leadResult = liveResults[0];
  const keywordCluster = [...new Set(connectors.flatMap((connector) => connector.keywords ?? []))]
    .slice(0, 4)
    .join(', ');

  if (!leadResult) {
    return {
      cards: [],
      text:
        'I need at least one synced public source before I can generate a useful briefing.',
      widget: null,
    };
  }

  const text = activeQuery
    ? `Across ${activeSources.length} live source${activeSources.length === 1 ? '' : 's'}, the strongest signal for "${activeQuery}" is ${leadResult.title}. ${keywordCluster ? `Keywords in orbit: ${keywordCluster}.` : ''}`
    : `Across ${activeSources.length} live source${activeSources.length === 1 ? '' : 's'}, the strongest signal right now is ${leadResult.title}. ${keywordCluster ? `Keywords in orbit: ${keywordCluster}.` : ''}`;

  return {
    cards: results.length
      ? buildSearchCards(activeQuery, liveResults)
      : buildConnectorCards(connectors),
    text,
    widget: buildDigestWidget(text, leadResult.updatedAt),
  };
}

function summarizeServiceLine(service) {
  return `${service.name}: ${service.liveUpdate}.`;
}

function buildNotificationSummary(services = []) {
  const actionRequired = services.filter(
    (service) =>
      service.notifications >= 8 ||
      /reply|follow-up|priority|draft|waiting|inbox|lead|client/i.test(
        `${service.liveUpdate} ${service.workspace?.description ?? ''}`,
      ),
  );
  const important = services.filter(
    (service) =>
      !actionRequired.some((candidate) => candidate.id === service.id) &&
      (service.notifications >= 5 ||
        /active|spike|synced|launch|critical|signal/i.test(service.liveUpdate)),
  );
  const otherUpdates = services.filter(
    (service) =>
      !actionRequired.some((candidate) => candidate.id === service.id) &&
      !important.some((candidate) => candidate.id === service.id),
  );
  const cards = [
    {
      id: 'summary-important',
      label: 'Important',
      title: 'Important',
      detail: important.length
        ? important.slice(0, 3).map(summarizeServiceLine).join(' ')
        : 'No high-priority platform spikes surfaced in the current notification set.',
      meta: `${important.length} item${important.length === 1 ? '' : 's'}`,
    },
    {
      id: 'summary-action',
      label: 'Action Required',
      title: 'Action Required',
      detail: actionRequired.length
        ? actionRequired.slice(0, 3).map(summarizeServiceLine).join(' ')
        : 'Nothing urgent needs direct action right now.',
      meta: `${actionRequired.length} item${actionRequired.length === 1 ? '' : 's'}`,
    },
    {
      id: 'summary-other',
      label: 'Other Updates',
      title: 'Other Updates',
      detail: otherUpdates.length
        ? otherUpdates.slice(0, 3).map(summarizeServiceLine).join(' ')
        : 'No additional connected-app updates are waiting.',
      meta: `${otherUpdates.length} item${otherUpdates.length === 1 ? '' : 's'}`,
    },
  ];
  const text = `Important: ${
    important.length
      ? important.slice(0, 2).map((service) => service.name).join(', ')
      : 'none'
  }. Action Required: ${
    actionRequired.length
      ? actionRequired.slice(0, 2).map((service) => service.name).join(', ')
      : 'none'
  }. Other Updates: ${
    otherUpdates.length
      ? otherUpdates.slice(0, 2).map((service) => service.name).join(', ')
      : 'none'
  }.`;

  return {
    cards,
    text,
    widget: buildDigestWidget(text, new Date().toISOString()),
  };
}

function buildChatBrief(aiResponse, results, fallback) {
  if (!results.length) {
    return aiResponse || fallback;
  }

  const leadResult = results[0];
  const baseText = aiResponse || fallback || 'I pulled the strongest answer into the workspace.';
  const trustLead = leadResult?.validationLabel
    ? `${leadResult.validationLabel} lead: ${leadResult.title}.`
    : `Lead result: ${leadResult.title}.`;
  const leadSnippet = leadResult?.snippet ? leadResult.snippet : '';
  const supportingSources = [
    ...new Set(
      results
        .slice(0, 3)
        .map((result) => result.publisher ?? result.sourceName)
        .filter(Boolean),
    ),
  ];
  const crossCheckLine = supportingSources.length
    ? `Cross-checked with ${supportingSources.join(', ')}.`
    : '';

  return [baseText, trustLead, leadSnippet, crossCheckLine]
    .filter(Boolean)
    .join(' ')
    .trim();
}

function formatAssistantReply(text, learningProfile = DEFAULT_ASSISTANT_LEARNING) {
  let nextText = `${text ?? ''}`.trim();

  if (!nextText) {
    return nextText;
  }

  const hasStructuredMarkdown =
    nextText.includes('```') || /\n(?:-|\*|\d+\.)\s+/.test(nextText);

  const sentences = nextText.match(/[^.!?]+[.!?]?/g)?.map((entry) => entry.trim()) ?? [
    nextText,
  ];

  if (learningProfile.detailLevel === 'compact' && !hasStructuredMarkdown) {
    nextText = sentences.slice(0, 2).join(' ');
  } else if (
    learningProfile.detailLevel === 'detailed' &&
    sentences.length < 3 &&
    nextText.length < 220
  ) {
    nextText = `${nextText} I can keep expanding the context in the result board if you want the deeper reasoning.`;
  }

  if (learningProfile.tone === 'supportive') {
    nextText = `${nextText} I am keeping the next best action ready for you.`;
  } else if (learningProfile.tone === 'creative') {
    nextText = `${nextText} The signal is staged cleanly in the workspace.`;
  }

  return nextText.trim();
}

const LOCAL_SEARCH_STOP_WORDS = new Set([
  'a',
  'an',
  'and',
  'for',
  'from',
  'how',
  'in',
  'into',
  'of',
  'on',
  'or',
  'the',
  'to',
  'what',
  'when',
  'where',
  'with',
]);

function tokenizeLocalQuery(query) {
  return `${query ?? ''}`
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length > 1 && !LOCAL_SEARCH_STOP_WORDS.has(token));
}

function localMatchScore(query, title, snippet = '') {
  const tokens = tokenizeLocalQuery(query);

  if (!tokens.length) {
    return 0;
  }

  const normalizedTitle = `${title ?? ''}`.toLowerCase();
  const normalizedSnippet = `${snippet ?? ''}`.toLowerCase();
  const normalizedText = `${normalizedTitle} ${normalizedSnippet}`;
  const queryPhrase = tokens.join(' ');
  const titleMatches = tokens.reduce(
    (total, token) => total + (normalizedTitle.includes(token) ? 1 : 0),
    0,
  );
  const snippetMatches = tokens.reduce(
    (total, token) => total + (normalizedSnippet.includes(token) ? 1 : 0),
    0,
  );
  const combinedMatches = tokens.reduce(
    (total, token) => total + (normalizedText.includes(token) ? 1 : 0),
    0,
  );

  if (!combinedMatches) {
    return 0;
  }

  let score =
    titleMatches * 1.7 +
    snippetMatches * 0.7 +
    (normalizedTitle.includes(queryPhrase) ? 2.1 : 0) +
    (normalizedText.includes(queryPhrase) ? 0.8 : 0);

  if (combinedMatches === tokens.length) {
    score += 0.9;
  } else if (tokens.length > 1 && combinedMatches < tokens.length) {
    score -= 0.4;
  }

  return score;
}

function searchLocalConnectorItems(query, connectors) {
  const minimumScore = tokenizeLocalQuery(query).length > 1 ? 1.8 : 1.05;

  return flattenConnectorItems(connectors)
    .map((item) => ({
      ...item,
      localScore: localMatchScore(query, item.title, item.snippet),
    }))
    .filter((item) => item.localScore >= minimumScore)
    .sort(
      (left, right) =>
        right.localScore - left.localScore ||
        new Date(right.updatedAt).getTime() - new Date(left.updatedAt).getTime(),
    )
    .slice(0, 4);
}

export function useDashboardRuntime() {
  const audioContext = useBackgroundAudio();
  const storedState = useMemo(() => readStoredUiState(), []);
  const [agentMemory, setAgentMemory] = useState(storedState.agentMemory);
  const [dashboard, setDashboard] = useState(null);
  const [activeServiceId, setActiveServiceId] = useState(null);
  const [authState, setAuthState] = useState(DEFAULT_AUTH_STATE);
  const [dismissedWidgets, setDismissedWidgets] = useState(
    storedState.dismissedWidgets,
  );
  const [ownerClaim] = useState(DEFAULT_OWNER_CLAIM);
  const [serviceVault, setServiceVault] = useState(storedState.serviceVault);
  const [webWidgets, setWebWidgets] = useState(storedState.webWidgets);
  const [loadingState, setLoadingState] = useState({
    durationMs: 2400,
    label: LOADING_LABELS[0],
    profile: 'medium',
    progress: 0.05,
  });
  const [sourceHub, setSourceHub] = useState({
    aiResponse: '',
    connectors: [],
    sourceRegistry: mergeSourceRegistry(),
    sourceBreakdown: [],
    results: [],
    query: '',
    status: 'Connect a public API, RSS feed, or website URL to start live sync.',
    error: null,
    isConnecting: false,
    isSearching: false,
    isSyncing: false,
  });
  const [assistantHub, setAssistantHub] = useState({
    activity: storedState.assistantActivity,
        activeLabel: 'Doer ready',
    isExecuting: false,
    resultCards: [],
    status: DEFAULT_ASSISTANT_STATUS,
    taskPlan: null,
  });
  const [assistantLearning, setAssistantLearning] = useState(
    DEFAULT_ASSISTANT_LEARNING,
  );
  const [isReady, setIsReady] = useState(false);
  const [identity, setIdentity] = useState(() => {
    try {
      const stored = window.localStorage.getItem('doer_identity');
      return stored ? JSON.parse(stored) : null;
    } catch {
      return null;
    }
  });

  const [creatorsList, setCreatorsList] = useState([]);
  const [sharedResearches, setSharedResearches] = useState([]);
  const [isMeshSyncing, setIsMeshSyncing] = useState(false);

  const onSyncMeshNetwork = async () => {
    if (db) {
      return;
    }
    setIsMeshSyncing(true);
    try {
      const creators = await fetchCreatorsFromServer();
      const researches = await fetchSharedResearchesFromServer();
      setCreatorsList(creators);
      setSharedResearches(researches);
    } catch (error) {
      console.warn("Failed to sync Mesh network:", error.message);
    } finally {
      setIsMeshSyncing(false);
    }
  };

  const onShareResearch = async (researchData) => {
    if (!identity?.handle) {
      console.warn("Cannot share research: creator profile handle not set.");
      return false;
    }
    const newRes = {
      id: 'res_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9),
      handle: identity.handle,
      title: researchData.title || 'Untitled Space Research',
      summary: researchData.summary || 'No summary provided.',
      query: researchData.query || 'Mesh Feed',
      sharedAt: new Date().toISOString(),
      orbitColor: identityDataColor(identity.interests || []),
      verification: researchData.verification || null
    };

    if (db) {
      try {
        const postsRef = ref(db, 'mesh/researches');
        const newPostRef = push(postsRef);
        await set(newPostRef, newRes);
        return true;
      } catch (err) {
        console.warn("Firebase RTDB save failed, falling back to server API:", err.message);
      }
    }

    try {
      const result = await shareResearchOnServer(researchData, identity.handle);
      if (result.success) {
        setSharedResearches(prev => [result.research, ...prev]);
        return true;
      }
    } catch (error) {
      console.warn("Failed to share research:", error.message);
    }
    return false;
  };

  function identityDataColor(interests) {
    if (interests.includes('ai')) return 'violet';
    if (interests.includes('music')) return 'teal';
    if (interests.includes('startups') || interests.includes('coding')) return 'gold';
    return 'red';
  }

  // Active Real-Time Subscriptions for Sector 10 Creator Directory & Shared Researches
  useEffect(() => {
    if (!db) {
      onSyncMeshNetwork();
      return;
    }

    setIsMeshSyncing(true);
    
    // Subscribe to shared researches in real-time
    const researchesRef = ref(db, 'mesh/researches');
    const unsubscribeRes = onValue(researchesRef, (snapshot) => {
      const val = snapshot.val();
      if (val) {
        const list = Object.values(val).sort((a, b) => new Date(b.sharedAt) - new Date(a.sharedAt));
        setSharedResearches(list);
      } else {
        setSharedResearches([]);
      }
      setIsMeshSyncing(false);
    }, (err) => {
      console.warn("Real-time researches sync error:", err.message);
      setIsMeshSyncing(false);
    });

    // Subscribe to active creator profiles in real-time
    const identitiesRef = ref(db, 'mesh/identities');
    const unsubscribeId = onValue(identitiesRef, (snapshot) => {
      const val = snapshot.val();
      if (val) {
        setCreatorsList(Object.values(val));
      } else {
        setCreatorsList([]);
      }
    }, (err) => {
      console.warn("Real-time creator directory sync error:", err.message);
    });

    return () => {
      unsubscribeRes();
      unsubscribeId();
    };
  }, [identity]);

  const [isFocusTimerActive, setIsFocusTimerActive] = useState(false);
  const [focusTimeRemaining, setFocusTimeRemaining] = useState(1500);
  const [focusTimerDuration, setFocusTimerDuration] = useState(1500);

  useEffect(() => {
    let timerInterval = null;
    if (isFocusTimerActive) {
      timerInterval = window.setInterval(() => {
        setFocusTimeRemaining((prev) => {
          if (prev <= 1) {
            window.clearInterval(timerInterval);
            setIsFocusTimerActive(false);
            try {
              new Audio('https://assets.mixkit.co/active_storage/sfx/2869/2869-500.wav').play();
            } catch (e) {
              console.warn('Notification audio blocked by browser policy.');
            }
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => {
      if (timerInterval) {
        window.clearInterval(timerInterval);
      }
    };
  }, [isFocusTimerActive]);

  const onStartFocusTimer = (duration = 1500) => {
    setFocusTimerDuration(duration);
    setFocusTimeRemaining(duration);
    setIsFocusTimerActive(true);
  };

  const onPauseFocusTimer = () => {
    setIsFocusTimerActive(false);
  };

  const onResetFocusTimer = () => {
    setIsFocusTimerActive(false);
    setFocusTimeRemaining(focusTimerDuration);
  };

  const onEstablishIdentity = async (identityData) => {
    const defaultData = {
      handle: identityData.handle || 'creator',
      interests: identityData.interests || [],
      energyTag: identityData.energyTag || 'Digital Spark',
      socialMomentum: identityData.socialMomentum || '100% Kinetic',
      orbBlurb: identityData.orbBlurb || 'Orb presence synced successfully.',
      establishedAt: new Date().toISOString()
    };
    try {
      await registerIdentityOnServer(defaultData);
      if (db) {
        await set(ref(db, `mesh/identities/${defaultData.handle.toLowerCase()}`), defaultData);
      }
      window.localStorage.setItem('doer_identity', JSON.stringify(defaultData));
      setIdentity(defaultData);
    } catch (err) {
      console.error('Failed to persist identity to central database:', err.message);
      if (db) {
        try {
          await set(ref(db, `mesh/identities/${defaultData.handle.toLowerCase()}`), defaultData);
        } catch (dbErr) {
          console.warn('Real-time database backup identity save failed:', dbErr.message);
        }
      }
      window.localStorage.setItem('doer_identity', JSON.stringify(defaultData));
      setIdentity(defaultData);
    }
  };

  const onUpdateIdentity = async (updates) => {
    if (!identity) return;
    const updated = {
      ...identity,
      ...updates,
      updatedAt: new Date().toISOString()
    };
    try {
      await registerIdentityOnServer(updated);
      if (db) {
        await set(ref(db, `mesh/identities/${updated.handle.toLowerCase()}`), updated);
      }
      window.localStorage.setItem('doer_identity', JSON.stringify(updated));
      setIdentity(updated);
    } catch (err) {
      console.error('Failed to update identity in database:', err.message);
      if (db) {
        try {
          await set(ref(db, `mesh/identities/${updated.handle.toLowerCase()}`), updated);
        } catch (dbErr) {
          console.warn('Real-time database backup identity update failed:', dbErr.message);
        }
      }
      window.localStorage.setItem('doer_identity', JSON.stringify(updated));
      setIdentity(updated);
    }
  };

  const checkIdentityAvailability = async (name) => {
    try {
      return await checkIdentityAvailabilityOnServer(name);
    } catch (err) {
      console.warn('Identity availability database check failed, falling back to local scanner:', err.message);
      const regex = /^[a-z0-9_.]+$/;
      if (!name || name.length < 3 || !regex.test(name)) {
        return { available: false, reason: 'Must be 3+ chars, lowercase, numbers, underscores, or periods.' };
      }
      const taken = ['admin', 'doer', 'orb', 'assistant', 'root', 'antigravity'];
      if (taken.includes(name.toLowerCase())) {
        return { available: false, reason: 'Identity handle already reserved.' };
      }
      return { available: true };
    }
  };


  const bootStartedAt = useRef(performance.now());
  const targetDurationRef = useRef(2400);

  useEffect(() => {
    if (!firebaseAuth) {
      return undefined;
    }

    const unsubscribe = onAuthStateChanged(firebaseAuth, (user) => {
      setAuthState({
        error: null,
        isAuthenticated: Boolean(user),
        isAuthenticating: false,
        isLoading: false,
        user: mapFirebaseUser(user),
      });
    });

    return unsubscribe;
  }, []);

  function promoteWidget(widget) {
    if (!widget) {
      return;
    }

    startTransition(() => {
      setDashboard((current) => {
        if (!current) {
          return current;
        }

        return {
          ...current,
          widgets: upsertWidget(current.widgets, widget),
        };
      });
      setDismissedWidgets((current) =>
        current.filter((widgetId) => widgetId !== widget.id),
      );
    });
  }

  async function refreshAuthState({ silent = false } = {}) {
    if (firebaseAuth) {
      const signedInUser = mapFirebaseUser(firebaseAuth.currentUser);

      setAuthState({
        error: null,
        isAuthenticated: Boolean(signedInUser),
        isAuthenticating: false,
        isLoading: false,
        user: signedInUser,
      });

      return signedInUser;
    }

    if (!silent) {
      setAuthState((current) => ({
        ...current,
        error: null,
        isLoading: true,
      }));
    }

    try {
      const payload = await fetchAuthSession();

      setAuthState({
        error: null,
        isAuthenticated: Boolean(payload.authenticated && payload.user),
        isAuthenticating: false,
        isLoading: false,
        user: payload.user ?? null,
      });

      return payload.user ?? null;
    } catch (error) {
      setAuthState({
        ...DEFAULT_AUTH_STATE,
        error: silent ? null : error.message,
        isLoading: false,
      });

      return null;
    }
  }

  async function signInWithGoogle(credential) {
    setAuthState((current) => ({
      ...current,
      error: null,
      isAuthenticating: true,
      isLoading: false,
    }));

    try {
      if (firebaseAuth && googleProvider) {
        const popupResult = await signInWithPopup(firebaseAuth, googleProvider);
        const signedInUser = mapFirebaseUser(popupResult.user);
        const welcomeMessage = signedInUser?.name
          ? `Google sign-in verified. Welcome back, ${signedInUser.name}.`
          : 'Google sign-in verified. Your secure Doer session is now active.';

        setAuthState({
          error: null,
          isAuthenticated: Boolean(signedInUser),
          isAuthenticating: false,
          isLoading: false,
          user: signedInUser,
        });
        setAssistantHub((current) => ({
          ...current,
          activeLabel: 'Google sign-in',
          isExecuting: false,
          status: welcomeMessage,
          activity: trimActivity([
            ...current.activity,
            createActivityEntry('assistant', welcomeMessage, 'Google sign-in'),
          ]),
        }));
        await refreshAssistantLearning({ silent: true });

        return signedInUser;
      }

      if (!credential) {
        throw new Error('Google did not return a valid sign-in credential.');
      }

      const payload = await authenticateWithGoogle(credential);
      const signedInUser = payload.user ?? null;
      const welcomeMessage = signedInUser?.name
        ? `Google sign-in verified. Welcome back, ${signedInUser.name}.`
        : 'Google sign-in verified. Your secure Doer session is now active.';

      setAuthState({
        error: null,
        isAuthenticated: Boolean(payload.authenticated && signedInUser),
        isAuthenticating: false,
        isLoading: false,
        user: signedInUser,
      });
      setAssistantHub((current) => ({
        ...current,
        activeLabel: 'Google sign-in',
        isExecuting: false,
        status: welcomeMessage,
        activity: trimActivity([
          ...current.activity,
          createActivityEntry('assistant', welcomeMessage, 'Google sign-in'),
        ]),
      }));
      await refreshAssistantLearning({ silent: true });

      return signedInUser;
    } catch (error) {
      setAuthState((current) => ({
        ...current,
        error: error.message,
        isAuthenticating: false,
        isLoading: false,
      }));

      return null;
    }
  }

  async function signOut() {
    try {
      if (firebaseAuth) {
        await firebaseSignOut(firebaseAuth);
      } else {
        await logoutAuthSession();
      }
    } finally {
      window.localStorage.removeItem('doer_identity');
      setIdentity(null);
      setAuthState({
        ...DEFAULT_AUTH_STATE,
        isLoading: false,
      });
      setAssistantHub((current) => ({
        ...current,
        activeLabel: 'Signed out',
        isExecuting: false,
        status: 'Google session closed. The dashboard is back in guest mode.',
        activity: trimActivity([
          ...current.activity,
          createActivityEntry(
            'assistant',
            'Google session closed. The dashboard is back in guest mode.',
            'Signed out',
          ),
        ]),
      }));
      await refreshAssistantLearning({ silent: true });
    }
  }

  async function refreshAssistantLearning({ silent = false } = {}) {
    if (!silent) {
      setAssistantLearning((current) => ({
        ...current,
        error: null,
        isLoading: true,
      }));
    }

    try {
      const payload = await fetchAssistantProfile();

      setAssistantLearning({
        ...DEFAULT_ASSISTANT_LEARNING,
        ...(payload.profile ?? {}),
        error: null,
        isLoading: false,
        isSaving: false,
      });

      return payload.profile ?? null;
    } catch (error) {
      setAssistantLearning((current) => ({
        ...current,
        error: silent ? null : error.message,
        isLoading: false,
        isSaving: false,
      }));

      return null;
    }
  }

  async function saveAssistantLearningPreferences(updates) {
    setAssistantLearning((current) => ({
      ...current,
      error: null,
      isSaving: true,
    }));

    try {
      const payload = await updateAssistantProfile(updates);

      setAssistantLearning({
        ...DEFAULT_ASSISTANT_LEARNING,
        ...(payload.profile ?? {}),
        error: null,
        isLoading: false,
        isSaving: false,
      });

      return payload.profile ?? null;
    } catch (error) {
      setAssistantLearning((current) => ({
        ...current,
        error: error.message,
        isSaving: false,
      }));

      return null;
    }
  }

  async function learnFromAssistantInteraction(payload) {
    try {
      const response = await recordAssistantInteraction(payload);

      setAssistantLearning({
        ...DEFAULT_ASSISTANT_LEARNING,
        ...(response.profile ?? {}),
        error: null,
        isLoading: false,
        isSaving: false,
      });

      return response.profile ?? null;
    } catch (error) {
      return null;
    }
  }

  async function refreshSourceRegistry(connectors = sourceHub.connectors) {
    try {
      const payload = await searchFederatedSources('');
      const mergedRegistry = mergeSourceRegistry(
        payload.sourceRegistry,
        connectors,
      );

      setSourceHub((current) => ({
        ...current,
        sourceRegistry: mergedRegistry,
      }));

      return mergedRegistry;
    } catch (error) {
      const fallbackRegistry = mergeSourceRegistry(undefined, connectors);

      setSourceHub((current) => ({
        ...current,
        sourceRegistry: fallbackRegistry,
      }));

      return fallbackRegistry;
    }
  }

  async function refreshSourceConnectors({ silent = false } = {}) {
    try {
      const connectors = await fetchSourceConnectors();

      setSourceHub((current) => ({
        ...current,
        connectors,
        sourceRegistry: mergeSourceRegistry(current.sourceRegistry, connectors),
        error: null,
        status:
          silent || current.query
            ? current.status
            : connectors.length
              ? 'Live sources are synced and ready for search.'
              : 'Connect a public API, RSS feed, or website URL to start live sync.',
      }));
      await refreshSourceRegistry(connectors);

      return connectors;
    } catch (error) {
      setSourceHub((current) => ({
        ...current,
        error: error.message,
        status:
          'Live source syncing needs the backend API running on port 4000.',
      }));

      return [];
    }
  }

  async function connectSource({ name, url }) {
    setSourceHub((current) => ({
      ...current,
      isConnecting: true,
      error: null,
      status: 'Attaching source and generating an AI digest...',
    }));

    try {
      const connectors = await connectSourceConnector({ name, url });

      promoteWidget(buildSyncWidget(connectors));
      setSourceHub((current) => ({
        ...current,
        connectors,
        isConnecting: false,
        results: [],
        query: '',
        sourceRegistry: mergeSourceRegistry(current.sourceRegistry, connectors),
        status:
          'Source connected. Fresh results have been pulled into the dashboard.',
      }));
      await refreshSourceRegistry(connectors);

      return connectors;
    } catch (error) {
      setSourceHub((current) => ({
        ...current,
        isConnecting: false,
        error: error.message,
        status: error.message,
      }));
      throw error;
    }
  }

  async function syncSources() {
    setSourceHub((current) => ({
      ...current,
      isSyncing: true,
      error: null,
      status: 'Syncing connected sources and refreshing AI digests...',
    }));

    try {
      const connectors = await syncSourceConnectors();

      promoteWidget(buildSyncWidget(connectors));
      setSourceHub((current) => ({
        ...current,
        connectors,
        isSyncing: false,
        sourceRegistry: mergeSourceRegistry(current.sourceRegistry, connectors),
        status: 'Sources refreshed. Latest external data is now in the dashboard.',
      }));
      await refreshSourceRegistry(connectors);

      return connectors;
    } catch (error) {
      setSourceHub((current) => ({
        ...current,
        isSyncing: false,
        error: error.message,
        status: error.message,
      }));
      throw error;
    }
  }

  async function searchSources(query) {
    const normalizedQuery = query.trim();

    if (!normalizedQuery) {
      setSourceHub((current) => ({
        ...current,
        aiResponse: '',
        query: '',
        results: [],
        sourceBreakdown: [],
        sourceRegistry: current.sourceRegistry,
        status: current.connectors.length
          ? 'Showing the latest synced source results.'
          : current.status,
      }));

      return {
        query: '',
        results: [],
      };
    }

    const provisionalResults = searchLocalConnectorItems(
      normalizedQuery,
      sourceHub.connectors,
    );

    setSourceHub((current) => ({
      ...current,
      aiResponse: provisionalResults.length
        ? `Doer found ${provisionalResults.length} local signal${provisionalResults.length === 1 ? '' : 's'} and is cross-checking them against external sources now.`
        : '',
      isSearching: true,
      query: normalizedQuery,
      error: null,
      results: provisionalResults,
      sourceRegistry: current.sourceRegistry,
      sourceBreakdown: [],
      status: `Cross-checking "${normalizedQuery}" across live and external sources...`,
    }));

    try {
      const payload = await searchFederatedSources(normalizedQuery);
      const resultSet = payload.results ?? [];
      const trustedResultCount = resultSet.filter((result) =>
        ['Trusted', 'Validated'].includes(result.validationLabel),
      ).length;

      promoteWidget(buildSearchWidget(normalizedQuery, resultSet));
      setSourceHub((current) => ({
        ...current,
        aiResponse: payload.aiResponse ?? '',
        isSearching: false,
        results: resultSet,
        sourceRegistry: mergeSourceRegistry(
          payload.sourceRegistry,
          current.connectors,
        ),
        sourceBreakdown: payload.sourceBreakdown ?? [],
        status: resultSet.length
          ? `Found ${resultSet.length} cross-checked live results${trustedResultCount ? `, including ${trustedResultCount} trusted result${trustedResultCount === 1 ? '' : 's'}` : ''}.`
          : 'No matches yet. Sync more sources or try a broader query.',
      }));

      return {
        aiResponse: payload.aiResponse ?? '',
        query: normalizedQuery,
        results: resultSet,
        sourceBreakdown: payload.sourceBreakdown ?? [],
      };
    } catch (error) {
      setSourceHub((current) => ({
        ...current,
        isSearching: false,
        error: error.message,
        status: error.message,
      }));
      throw error;
    }
  }

  async function executeAssistantCommand(commandText, model = 'Gemini 3.5') {
    if (!dashboard) {
      return;
    }

    const taskPlan = buildTaskPlan(commandText, {
      agentMemory,
      services: dashboard.services,
    });
    const intent = interpretAssistantCommand(commandText, {
      services: dashboard.services,
      widgets: dashboard.widgets,
    });
    const userEntry = createActivityEntry('user', commandText, intent.label);

    setAssistantHub((current) => ({
      ...current,
      activeLabel: intent.label,
      isExecuting: true,
      status:
        intent.type === 'empty'
          ? DEFAULT_ASSISTANT_STATUS
          : `${intent.label}...`,
      activity: trimActivity([...current.activity, userEntry]),
    }));

    if (intent.type === 'empty') {
      setAssistantHub((current) => ({
        ...current,
        isExecuting: false,
      }));
      return;
    }

    try {
      let assistantText = DEFAULT_ASSISTANT_STATUS;
      let resultCards = [];

      if (taskPlan) {
        assistantText = formatAssistantReply(taskPlan.summary, assistantLearning);

        const assistantEntry = createActivityEntry(
          'assistant',
          assistantText,
          'Plan website task',
          {
            cometLinks: [],
          },
        );

        setAssistantHub((current) => ({
          ...current,
          activeLabel: 'Plan website task',
          isExecuting: false,
          resultCards: [],
          status: assistantText,
          taskPlan,
          activity: trimActivity([...current.activity, assistantEntry]),
        }));
        void learnFromAssistantInteraction({
          assistantReply: assistantText,
          commandOutcome: 'planned',
          intentType: 'task-plan',
          userMessage: commandText,
        });

        return {
          intentType: 'task-plan',
        };
      }

      let chatPayload = null;

      switch (intent.type) {
        case 'media-play': {
          if (intent.query) {
            const matched = CURATED_MP3S.find(t => 
              t.title.toLowerCase().includes(intent.query.toLowerCase()) || 
              t.artist.toLowerCase().includes(intent.query.toLowerCase())
            );
            if (matched) {
              audioContext.playTrack(matched);
              assistantText = `Sure, starting playback of "${matched.title}" by ${matched.artist}.`;
            } else {
              audioContext.togglePlay();
              assistantText = `I couldn't find a song matching "${intent.query}", but I've resumed your current track.`;
            }
          } else {
            if (!audioContext.isPlaying) {
              audioContext.togglePlay();
            }
            assistantText = audioContext.currentTrack 
              ? `Sure, playing "${audioContext.currentTrack.title}".` 
              : "Starting background ambient music.";
          }
          break;
        }

        case 'media-play-favorites': {
          if (audioContext.likedIds.length > 0) {
            const firstLiked = CURATED_MP3S.find(t => audioContext.likedIds.includes(t.id));
            if (firstLiked) {
              audioContext.playTrack(firstLiked);
              assistantText = `Starting playback of your favorite track: "${firstLiked.title}".`;
            } else {
              assistantText = "You have favorite tracks marked, but they aren't loaded in the current ambient list.";
            }
          } else {
            assistantText = "You haven't liked any tracks yet. Try clicking the heart icon on a song to add it to your favorites.";
          }
          break;
        }

        case 'media-pause': {
          if (audioContext.isPlaying) {
            audioContext.togglePlay();
          }
          assistantText = "I've paused the playback for you.";
          break;
        }

        case 'media-stop': {
          if (audioContext.isPlaying) {
            audioContext.togglePlay();
          }
          audioContext.seekTo(0);
          assistantText = "Stopped playback and reset track time.";
          break;
        }

        case 'media-next': {
          audioContext.playNext();
          assistantText = "Skipping to the next track.";
          break;
        }

        case 'media-prev': {
          audioContext.playPrevious();
          assistantText = "Returning to the previous track.";
          break;
        }

        case 'media-volume-up': {
          const nextVol = Math.min(100, audioContext.volume + 15);
          audioContext.changeVolume(nextVol);
          assistantText = `Increasing volume to ${nextVol}%.`;
          break;
        }

        case 'media-volume-down': {
          const nextVol = Math.max(0, audioContext.volume - 15);
          audioContext.changeVolume(nextVol);
          assistantText = `Decreasing volume to ${nextVol}%.`;
          break;
        }

        case 'media-volume-set': {
          const nextVol = Math.max(0, Math.min(100, intent.level));
          audioContext.changeVolume(nextVol);
          assistantText = `Setting volume to ${nextVol}%.`;
          break;
        }

        case 'media-shuffle': {
          audioContext.toggleShuffle();
          assistantText = `Shuffle mode is now ${!audioContext.isShuffle ? 'enabled' : 'disabled'}.`;
          break;
        }

        case 'media-repeat': {
          audioContext.toggleRepeat();
          assistantText = `Repeat mode is now ${!audioContext.isRepeat ? 'enabled' : 'disabled'}.`;
          break;
        }

        case 'media-recommend': {
          const recs = audioContext.recommendations || [];
          if (recs.length > 0) {
            assistantText = `Based on your listening history, I recommend: "${recs[0].title}" by ${recs[0].artist} or "${recs[1]?.title || recs[0].title}" by ${recs[1]?.artist || recs[0].artist}.`;
            resultCards = recs.slice(0, 3).map((track, i) => ({
              id: `rec-card-${i}-${Date.now().toString(36)}`,
              label: 'Recommended song',
              badge: 'Recommendation',
              footnote: `Genre: ${track.genre || 'Ambient'}`,
              title: track.title,
              detail: `By ${track.artist} · Album: ${track.album}`,
              actionLabel: 'Play Track',
              actionData: {
                command: `play ${track.title}`
              }
            }));
          } else {
            assistantText = "Listen to some tracks or like them to help me customize recommendations for you.";
          }
          break;
        }

        case 'chat': {
          const recentHistory = (assistantHub.activity ?? [])
            .slice(-6)
            .filter((entry) => entry && typeof entry.text === 'string' && entry.text.trim())
            .map((entry) => ({
              role: entry.role === 'assistant' ? 'assistant' : 'user',
              content: entry.text.trim(),
            }));

          // Synchronize live query across Run, Research, and ZenSpace immediately
          const detectedSpace = detectSpaceTopic(commandText);
          setLiveQueryContext({
            query: commandText,
            spaceTopic: detectedSpace || '',
            isSearching: true,
          });
          pushLiveRunEvent({
            stage: 'Router',
            source: 'Multi-Agent Orchestrator',
            detail: `Classifying "${commandText.slice(0, 60)}"`,
            status: 'running',
            query: commandText,
          });

          // Parallel open-knowledge & NASA ZenSpace sync (also grounds local Ollama!)
          const knowledgePromise = (async () => {
            try {
              const knowledge = await searchFreeStudentKnowledge(commandText);
              if (knowledge?.results?.length) {
                updateLiveResearch({
                  query: commandText,
                  results: knowledge.results,
                  sourceBreakdown: knowledge.sourceBreakdown,
                });
                pushLiveRunEvent({
                  stage: 'Research Sync',
                  source: Object.keys(knowledge.sourceBreakdown || {}).join(', ') || 'Open APIs',
                  detail: `Synced ${knowledge.results.length} live sources to Research & AI`,
                  status: 'done',
                  count: knowledge.results.length,
                  url: knowledge.results[0]?.url || '',
                });
                return knowledge.results;
              }
            } catch {
              // Non-blocking enrichment
            }
            return [];
          })();

          if (detectedSpace) {
            void fetchNasaSpaceImages(detectedSpace, 3)
              .then((imgs) => {
                if (imgs.length) {
                  updateLiveNasaImages({ topic: detectedSpace, images: imgs });
                  pushLiveRunEvent({
                    stage: 'NASA ZenSpace',
                    source: 'NASA Image Library',
                    detail: `Queued "${imgs[0].title}" for ZenSpace`,
                    status: 'done',
                    count: imgs.length,
                    url: imgs[0].url || '',
                  });
                }
              })
              .catch(() => {});
          }

          let payload;
          try {
            payload = await chatWithAssistant({
              input: commandText,
              language: assistantLearning.language ?? 'auto',
              model: model,
              history: recentHistory,
            });
          } catch (backendErr) {
            const isLocalHost =
              typeof window !== 'undefined' &&
              ['localhost', '127.0.0.1', '::1'].includes(window.location.hostname);

            const liveSources = await Promise.race([
              knowledgePromise,
              new Promise((resolve) => setTimeout(() => resolve([]), 3000)),
            ]);

            if (isLocalHost) {
              try {
                payload = await tryOllamaChat({
                  history: recentHistory,
                  input: commandText,
                  language: assistantLearning.language ?? 'auto',
                  model: model,
                  liveSources,
                });
              } catch (ollamaErr) {
                payload = await chatWithDirectCloudFallback({
                  history: assistantHub.activity ?? [],
                  input: commandText,
                  language: assistantLearning.language ?? 'auto',
                  model: model,
                });
              }
            } else {
              payload = await chatWithDirectCloudFallback({
                history: assistantHub.activity ?? [],
                input: commandText,
                language: assistantLearning.language ?? 'auto',
                model: model,
              });
            }
          }
          chatPayload = payload;
          pushLiveRunEvent({
            stage: payload?.meta?.cacheHit ? 'Cache Hit' : 'Response Ready',
            source: payload?.provider || 'Doer AI',
            detail: payload?.meta?.cacheHit
              ? `Served from semantic cache (0 LLM tokens · saved ~${payload?.meta?.tokensSaved || 0})`
              : `Tier: ${payload?.meta?.routeTier || 'chat'} · RAG hits: ${payload?.meta?.memoryHits || 0} · Saved ~${payload?.meta?.tokensSaved || 0} tokens`,
            status: payload?.meta?.cacheHit ? 'cached' : 'done',
            count: payload?.sources?.length ?? payload?.meta?.memoryHits ?? 0,
          });
          setLiveQueryContext({ query: commandText, isSearching: false });
          const baseAssistantReply = payload.answer ?? payload.result ?? '';
          assistantText =
            payload.mode === 'research' && payload.sources?.length
              ? buildChatBrief(baseAssistantReply, payload.sources, baseAssistantReply)
              : baseAssistantReply;
          resultCards = buildAssistantResponseCards(payload);
          break;
        }
        case 'open-page': {
          resultCards = buildPageCards(intent.pageId, {
            assistantName: dashboard.assistant?.codename ?? 'Doer',
            dashboard,
            ownerClaim,
            sourceHub,
            webWidgets,
          });
          assistantText = buildPageOpenMessage(
            intent.pageId,
            dashboard.assistant?.codename ?? 'Doer',
          );
          break;
        }

        case 'open-service': {
          const service = dashboard.services.find(
            (candidate) => candidate.id === intent.serviceId,
          );

          if (!service) {
            throw new Error('That service panel is not available right now.');
          }

          setActiveServiceId(service.id);
          resultCards = buildServiceCards(service);
          assistantText = buildServiceOpenMessage(service);
          break;
        }

        case 'open-widget': {
          const widget = dashboard.widgets.find(
            (candidate) => candidate.id === intent.widgetId,
          );

          if (!widget) {
            throw new Error('That widget is not available right now.');
          }

          resultCards = buildWidgetSurfaceCard(widget);
          assistantText = buildWidgetOpenMessage(widget);
          break;
        }

        case 'open-section': {
          resultCards = buildSectionCards(intent.sectionId, {
            dashboard,
            ownerClaim,
            sourceHub,
            webWidgets,
          });
          assistantText =
            intent.sectionId === 'sources'
              ? 'Opening the source explorer. Your live connectors and research tools are ready below.'
              : intent.sectionId === 'media'
                ? 'Opening the media controls. The orbit player is ready for music or video.'
                : intent.sectionId === 'legal'
                  ? 'Opening the legal notice so you can review ownership and proof details.'
                  : 'Returning to the main dashboard surface.';
          break;
        }

        case 'sync-sources': {
          const connectors = await syncSources();
          resultCards = buildConnectorCards(connectors);
          assistantText = connectors.length
            ? `I refreshed ${connectors.length} live source${connectors.length === 1 ? '' : 's'} and staged the newest signals in the dashboard.`
            : 'I tried to sync your sources, but none are connected yet.';
          break;
        }

        case 'connect-source': {
          const connectors = await connectSource({
            name: intent.name,
            url: intent.url,
          });
          resultCards = buildConnectorCards(connectors);
          assistantText = `Attached ${intent.name} and pulled it into the live dashboard stream.`;
          break;
        }

        case 'summarize-sources': {
          const connectors =
            sourceHub.connectors.length > 0
              ? sourceHub.connectors
              : await refreshSourceConnectors({ silent: true });
          const summary = buildSourceSummary(
            connectors,
            sourceHub.results,
            sourceHub.query,
          );

          promoteWidget(summary.widget);
          resultCards = summary.cards;
          assistantText = buildChatBrief(summary.text, sourceHub.results, summary.text);
          break;
        }

        case 'get-summary': {
          const summary = buildNotificationSummary(dashboard.services);

          promoteWidget(summary.widget);
          resultCards = summary.cards;
          assistantText = summary.text;
          break;
        }

        case 'open-web-widgets': {
          resultCards = buildWebWidgetCards(webWidgets);
          assistantText = webWidgets.some((widget) => widget.url)
            ? 'Opening the mini windows card deck. Your pinned web pages are ready on the homepage.'
            : 'Opening the mini windows card deck. Add a page URL to any slot and it will stay visible there.';
          break;
        }

        case 'search-sources':
        default: {
          const payload = await searchSources(intent.query);

          if (intent.preferredServiceId === 'browser') {
            setActiveServiceId('browser');
          }

          resultCards = buildSearchCards(payload.query, payload.results);
          assistantText = payload.results.length
            ? buildChatBrief(
                payload.aiResponse,
                payload.results,
                `I found ${payload.results.length} live match${payload.results.length === 1 ? '' : 'es'} for "${payload.query}" and staged the strongest signals below.`,
              )
            : `I searched the connected sources for "${payload.query}" but nothing meaningful surfaced yet. Try syncing more public sources or broadening the query.`;
          break;
        }
      }

      const assistantEntry = createActivityEntry(
        'assistant',
        formatAssistantReply(assistantText, assistantLearning),
        intent.label,
        {
          cometLinks: buildCometLinks(resultCards),
          isFallback: Boolean(chatPayload?.isFallback),
          imageUrl: chatPayload?.imageUrl || null,
          provider: chatPayload?.provider || null,
          model: chatPayload?.model || chatPayload?.meta?.modelUsed || null,
          followUps: chatPayload?.followUps ?? [],
          sources: chatPayload?.sources ?? [],
          query: commandText,
          contextUsed: chatPayload?.meta?.contextUsed ?? [],
          routeTier: chatPayload?.meta?.routeTier ?? null,
          cacheHit: Boolean(chatPayload?.meta?.cacheHit),
          tokensSaved: Number(chatPayload?.meta?.tokensSaved ?? 0),
        },
      );
      if (chatPayload) {
        recordLocalHealthEvent({
          cacheHit: Boolean(chatPayload?.meta?.cacheHit),
          tokensSaved: Number(chatPayload?.meta?.tokensSaved ?? 0),
          routeTier: chatPayload?.meta?.routeTier ?? 'chat',
        });
      }
      assistantText = formatAssistantReply(assistantText, assistantLearning);

      setAssistantHub((current) => ({
        ...current,
        activeLabel: intent.label,
        isExecuting: false,
        resultCards,
        status: assistantText,
        taskPlan: null,
        activity: trimActivity([...current.activity, assistantEntry]),
      }));
      void learnFromAssistantInteraction({
        assistantReply: assistantText,
        commandOutcome: 'completed',
        intentType: intent.type,
        pageId: intent.pageId ?? null,
        sectionId: intent.sectionId ?? null,
        serviceId: intent.serviceId ?? null,
        userMessage: commandText,
        widgetId: intent.widgetId ?? null,
      });

      return {
        answer: assistantText,
        pageId: intent.pageId ?? null,
        provider: chatPayload?.provider ?? null,
        sectionId: intent.sectionId ?? null,
        widgetId: intent.widgetId ?? null,
        intentType: intent.type,
      };
    } catch (error) {
      const assistantEntry = createActivityEntry(
        'assistant',
        error.message,
        intent.label,
        {
          cometLinks: [],
        },
      );

      setAssistantHub((current) => ({
        ...current,
        isExecuting: false,
        status: error.message,
        taskPlan: current.taskPlan,
        activity: trimActivity([...current.activity, assistantEntry]),
      }));
      void learnFromAssistantInteraction({
        assistantReply: error.message,
        commandOutcome: 'failed',
        intentType: intent.type,
        userMessage: commandText,
      });

      return {
        error: error.message,
        intentType: intent.type,
        sectionId: intent.sectionId ?? null,
        widgetId: intent.widgetId ?? null,
      };
    }
  }

  function approveTaskPlan() {
    const taskPlan = assistantHub.taskPlan;

    if (!taskPlan || !dashboard) {
      return null;
    }

    const service =
      dashboard.services.find((candidate) => candidate.id === taskPlan.serviceId) ??
      null;
    let draftEntry = null;
    let serviceName = taskPlan.serviceName;

    if (service) {
      serviceName = service.name;
      setActiveServiceId(service.id);
    }

    if (taskPlan.serviceId && taskPlan.content) {
      draftEntry = createVaultEntry(
        taskPlan.serviceId,
        `${taskPlan.target} draft`,
        taskPlan.content,
      );

      setServiceVault((current) => [draftEntry, ...current].slice(0, 12));
      promoteWidget(buildVaultWidget(draftEntry, serviceName));
    }

    const resultCards = [
      {
        id: `${taskPlan.id}-status`,
        label: 'Task approved',
        title: taskPlan.title,
        detail:
          taskPlan.platform === 'gmail'
            ? `Gmail is ready and the reply draft for ${taskPlan.target} has been staged for review before sending.`
            : `${serviceName} is ready and Doer has staged the next action flow for review.`,
        meta: serviceName,
      },
      draftEntry
        ? {
            id: `${taskPlan.id}-draft`,
            label: 'Generated draft',
            title: `${taskPlan.target} message`,
            detail: draftEntry.content,
            meta: 'Saved to vault',
          }
        : null,
      ...(service ? buildServiceCards(service).slice(0, 2) : []),
    ].filter(Boolean);
    const assistantText =
      taskPlan.platform === 'gmail'
        ? `Plan approved. I opened Gmail and staged the reply for ${taskPlan.target}. Review the draft, then send it from the official Gmail window.`
        : `Plan approved. I opened ${serviceName} and staged the next action flow for ${taskPlan.target}.`;
    const formattedAssistantText = formatAssistantReply(
      assistantText,
      assistantLearning,
    );
    const assistantEntry = createActivityEntry(
      'assistant',
      formattedAssistantText,
      'Approved task plan',
      {
        cometLinks: buildCometLinks(resultCards),
      },
    );

    setAgentMemory((current) => learnFromTaskPlan(current, taskPlan, 'approved'));
    setAssistantHub((current) => ({
      ...current,
      activeLabel: 'Approved task plan',
      isExecuting: false,
      resultCards,
      status: formattedAssistantText,
      taskPlan: null,
      activity: trimActivity([...current.activity, assistantEntry]),
    }));
    void learnFromAssistantInteraction({
      assistantReply: formattedAssistantText,
      commandOutcome: 'approved',
      intentType: taskPlan.action,
      serviceId: taskPlan.serviceId,
      userMessage: taskPlan.commandText,
    });

    return {
      intentType: 'approved-task-plan',
      serviceId: taskPlan.serviceId,
    };
  }

  function cancelTaskPlan() {
    const taskPlan = assistantHub.taskPlan;

    if (!taskPlan) {
      return;
    }

    const assistantText = formatAssistantReply(
      'Plan cancelled. Doer left the website unchanged.',
      assistantLearning,
    );
    const assistantEntry = createActivityEntry(
      'assistant',
      assistantText,
      'Cancelled task plan',
    );

    setAgentMemory((current) => learnFromTaskPlan(current, taskPlan, 'cancelled'));
    setAssistantHub((current) => ({
      ...current,
      activeLabel: 'Cancelled task plan',
      isExecuting: false,
      resultCards: [],
      status: assistantText,
      taskPlan: null,
      activity: trimActivity([...current.activity, assistantEntry]),
    }));
    void learnFromAssistantInteraction({
      assistantReply: assistantText,
      commandOutcome: 'cancelled',
      intentType: taskPlan.action,
      serviceId: taskPlan.serviceId,
      userMessage: taskPlan.commandText,
    });
  }

  function getSummary() {
    if (!dashboard) {
      return null;
    }

    const summary = buildNotificationSummary(dashboard.services);
    const formattedSummaryText = formatAssistantReply(
      summary.text,
      assistantLearning,
    );

    promoteWidget(summary.widget);

    const assistantEntry = createActivityEntry(
      'assistant',
      formattedSummaryText,
      'Get summary',
      {
        cometLinks: buildCometLinks(summary.cards),
      },
    );

    setAssistantHub((current) => ({
      ...current,
      activeLabel: 'Get summary',
      isExecuting: false,
      resultCards: summary.cards,
      status: formattedSummaryText,
      taskPlan: null,
      activity: trimActivity([...current.activity, assistantEntry]),
    }));
    void learnFromAssistantInteraction({
      assistantReply: formattedSummaryText,
      commandOutcome: 'completed',
      intentType: 'get-summary',
      userMessage: 'Get Summary',
    });

    return {
      ...summary,
      text: formattedSummaryText,
    };
  }

  useEffect(() => {
    if (isReady) {
      return undefined;
    }

    const labelTimer = window.setInterval(() => {
      setLoadingState((current) => {
        const currentIndex = LOADING_LABELS.indexOf(current.label);
        const nextLabel =
          LOADING_LABELS[(currentIndex + 1) % LOADING_LABELS.length];

        return {
          ...current,
          label: nextLabel,
        };
      });
    }, 1500);

    const progressTimer = window.setInterval(() => {
      const elapsed = performance.now() - bootStartedAt.current;
      const nextProgress = Math.min(elapsed / targetDurationRef.current, 0.97);

      setLoadingState((current) => ({
        ...current,
        progress:
          current.progress >= 1 ? 1 : Math.max(current.progress, nextProgress),
      }));
    }, 32);

    return () => {
      window.clearInterval(labelTimer);
      window.clearInterval(progressTimer);
    };
  }, [isReady]);

  useEffect(() => {
    refreshAuthState({ silent: true });
  }, []);

  useEffect(() => {
    refreshAssistantLearning({ silent: true });
  }, []);

  useEffect(() => {
    let isCancelled = false;
    let readyTimer = null;
    const failSafeTimer = window.setTimeout(() => {
      if (isCancelled) {
        return;
      }

      setLoadingState((current) => ({
        ...current,
        progress: 1,
      }));
      setIsReady(true);
    }, 9000);

    async function hydrateDashboard() {
      try {
        const snapshot = await bootstrapDashboard();

        if (isCancelled) {
          return;
        }

        setDashboard(snapshot.dashboard);
        await refreshSourceConnectors({ silent: true });
        targetDurationRef.current = snapshot.durationMs;

        setLoadingState((current) => ({
          ...current,
          durationMs: snapshot.durationMs,
          profile: snapshot.profile,
        }));

        const elapsed = performance.now() - bootStartedAt.current;
        const remainingTime = Math.max(snapshot.durationMs - elapsed, 0);

        readyTimer = window.setTimeout(() => {
          if (isCancelled) {
            return;
          }

          window.clearTimeout(failSafeTimer);
          setLoadingState((current) => ({
            ...current,
            progress: 1,
          }));
          setIsReady(true);
        }, remainingTime);
      } catch (error) {
        if (isCancelled) {
          return;
        }

        window.clearTimeout(failSafeTimer);
        setLoadingState((current) => ({
          ...current,
          progress: 1,
        }));
        setIsReady(true);
      }
    }

    hydrateDashboard();

    return () => {
      isCancelled = true;
      window.clearTimeout(failSafeTimer);
      window.clearTimeout(readyTimer);
    };
  }, []);

  useEffect(() => {
    if (!isReady) {
      return undefined;
    }

    const refreshTimer = window.setInterval(() => {
      refreshSourceConnectors({ silent: true });
    }, 90000);

    return () => {
      window.clearInterval(refreshTimer);
    };
  }, [isReady]);

  useEffect(() => {
    if (!dashboard) {
      return;
    }

    setAssistantHub((current) => {
      if (current.activity.length) {
        return current;
      }

      const bootMessage = sourceHub.connectors.length
        ? `${dashboard.assistant.summary} ${sourceHub.connectors.length} live source${sourceHub.connectors.length === 1 ? '' : 's'} are already in orbit.`
        : `${dashboard.assistant.summary} Attach a public source to begin pulling live updates into the workspace.`;

      return {
        ...current,
        resultCards: buildConnectorCards(sourceHub.connectors),
        status: DEFAULT_ASSISTANT_STATUS,
        activity: [createActivityEntry('assistant', bootMessage, 'Warm start')],
      };
    });
  }, [dashboard, sourceHub.connectors]);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          assistantActivity: assistantHub.activity,
          agentMemory,
          dismissedWidgets,
          serviceVault,
          webWidgets,
        }),
      );
    } catch (error) {
      return;
    }
  }, [agentMemory, assistantHub.activity, dismissedWidgets, serviceVault, webWidgets]);

  const visibleWidgets = useMemo(() => {
    if (!dashboard) {
      return [];
    }

    return dashboard.widgets.filter(
      (widget) => !dismissedWidgets.includes(widget.id),
    );
  }, [dashboard, dismissedWidgets]);

  const activeService = useMemo(() => {
    if (!dashboard || !activeServiceId) {
      return null;
    }

    return (
      dashboard.services.find((service) => service.id === activeServiceId) ??
      null
    );
  }, [dashboard, activeServiceId]);

  const recentSourceItems = useMemo(() => {
    return flattenConnectorItems(sourceHub.connectors).slice(0, 6);
  }, [sourceHub.connectors]);

  const clearAssistantChat = useCallback(() => {
    setAssistantHub((current) => ({
      ...current,
      activeLabel: 'Ready',
      activity: [],
      isExecuting: false,
      resultCards: [],
      status: 'Ready for your next command.',
      taskPlan: null,
    }));
  }, []);

  return {
    activeService,
    activeServiceId,
    approveTaskPlan,
    assistantLearning,
    authState,
    assistantHub: {
      ...assistantHub,
      commandSuggestions: dashboard?.assistant.commandStack ?? [],
    },
    cancelTaskPlan,
    clearAssistantChat,
    closeService: () => setActiveServiceId(null),
    connectSource,
    dashboard: dashboard
      ? {
          ...dashboard,
          widgets: visibleWidgets,
        }
      : null,
    dismissWidget: (widgetId) =>
      setDismissedWidgets((current) =>
        current.includes(widgetId) ? current : [...current, widgetId],
      ),
    executeAssistantCommand,
    forceReady: () => {
      setLoadingState((current) => ({
        ...current,
        progress: 1,
      }));
      setIsReady(true);
    },
    getSummary,
    isReady,
    loadingState,
    loginWithGoogle: signInWithGoogle,
    openService: (serviceId) => setActiveServiceId(serviceId),
    ownerClaim,
    updateAssistantLearningPreferences: saveAssistantLearningPreferences,
    resetLocalState: () => {
      if (typeof window !== 'undefined') {
        window.localStorage.removeItem(STORAGE_KEY);
        window.location.reload();
      }
    },
    removeVaultEntry: (entryId) =>
      setServiceVault((current) =>
        current.filter((entry) => entry.id !== entryId),
      ),
    saveVaultEntry: (serviceId, title, content) => {
      const normalizedTitle = title.trim();
      const normalizedContent = content.trim();

      if (!normalizedTitle || !normalizedContent) {
        return false;
      }

      const nextEntry = createVaultEntry(
        serviceId,
        normalizedTitle,
        normalizedContent,
      );
      const serviceName =
        dashboard?.services.find((service) => service.id === serviceId)?.name ??
        serviceId;

      setServiceVault((current) => [nextEntry, ...current].slice(0, 12));
      promoteWidget(buildVaultWidget(nextEntry, serviceName));

      return true;
    },
    searchSources,
    serviceVault,
    signOut,
    setWebWidget: async ({ slotId, reason, url }) => {
      const normalizedReason = reason.trim();
      const normalizedUrl = url.trim();

      if (!normalizedUrl) {
        throw new Error('Enter a valid website URL first.');
      }

      setWebWidgets((current) =>
        current.map((widget) =>
          widget.id === slotId
            ? {
                ...widget,
                reason: normalizedReason || widget.reason,
                status: 'Checking whether this page can run inside the dashboard...',
              }
            : widget,
        ),
      );

      const inspection = await inspectWebWidgetUrl(normalizedUrl);

      setWebWidgets((current) =>
        current.map((widget) =>
          widget.id === slotId
            ? {
                ...widget,
                embeddable: inspection.embeddable,
                finalUrl: inspection.finalUrl,
                reason: normalizedReason || widget.reason,
                title: inspection.title || widget.title,
                url: inspection.finalUrl,
                status: inspection.embeddable
                  ? 'This page can run inside the dashboard widget.'
                  : inspection.reasons?.[0] ??
                    'This page needs an external browser window.',
              }
            : widget,
        ),
      );

      return inspection;
    },
    clearWebWidget: (slotId) =>
      setWebWidgets((current) =>
        current.map((widget) =>
          widget.id === slotId
            ? EMPTY_WEB_WIDGETS.find((slot) => slot.id === slotId) ?? widget
            : widget,
        ),
      ),
    webWidgets,
    sourceHub: {
      ...sourceHub,
      recentItems: recentSourceItems,
    },
    syncSources,
    identity,
    onEstablishIdentity,
    onUpdateIdentity,
    checkIdentityAvailability,
    creatorsList,
    sharedResearches,
    isMeshSyncing,
    onSyncMeshNetwork,
    onShareResearch,
    isFocusTimerActive,
    focusTimeRemaining,
    focusTimerDuration,
    onStartFocusTimer,
    onPauseFocusTimer,
    onResetFocusTimer,
    submitMessageFeedback: submitAssistantFeedback,
  };
}
