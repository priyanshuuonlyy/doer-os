const SERVICE_ALIASES = {
  instagram: ['instagram', 'insta', 'ig', 'reels', 'stories'],
  whatsapp: ['whatsapp', 'messages', 'message', 'voice note'],
  facebook: ['facebook', 'fb', 'messenger', 'meta'],
  gmail: ['gmail', 'mail', 'email', 'inbox', 'google mail'],
  chatgpt: ['chatgpt', 'gpt', 'openai', 'prompt'],
  notion: ['notion', 'notes', 'docs', 'documents', 'tasks', 'wiki'],
  browser: ['browser', 'web', 'internet', 'search', 'site', 'sites'],
};

const PAGE_ALIASES = {
  home: ['home', 'dashboard', 'overview', 'command center'],
  chat: [
    'chat',
    'conversation',
    'ai workspace',
    'ai chat',
    'assistant workspace',
    'doer',
    'assistant',
  ],
  voice: [
    'voice',
    'voice page',
    'voice mode',
    'voice command',
    'microphone',
    'mic',
    'listen',
    'listening',
    'speak',
    'talk',
  ],
  run: [
    'run',
    'run page',
    'execute',
    'execution',
    'approval',
    'task plan',
    'task runner',
    'action center',
  ],
  apps: ['apps', 'applications', 'services', 'dock', 'integrations'],
  research: [
    'research',
    'source explorer',
    'sources',
    'discovery',
    'verification',
    'verify',
    'fact check',
    'trusted search',
  ],
  media: ['media', 'music', 'player', 'youtube', 'video', 'orbit'],
  pages: [
    'pages',
    'mini windows',
    'mini window',
    'mini cards',
    'web cards',
    'pinned pages',
    'web pages',
    'browser pages',
    'tabs',
  ],
  legal: ['legal', 'ownership', 'owner', 'rights', 'copyright'],
};

const WIDGET_TYPE_ALIASES = {
  ai: ['ai affinity', 'ai digest', 'search pulse', 'affinity'],
  discovery: ['discovery', 'trend vector', 'trend', 'news signal', 'signal'],
  event: ['event', 'launch', 'breaking'],
  memory: ['focus graph', 'focus', 'memory', 'history'],
  security: ['security', 'vault', 'session'],
  system: ['pulse engine', 'system', 'performance', 'runtime'],
};

function stripKnownCommandPhrases(value) {
  return value
    .replace(
      /^(search|find|look up|lookup|track|show me|tell me about|what is|what's|open browser and search|open browser for|open the browser for|search for|find out about)\s+/i,
      '',
    )
    .replace(
      /\b(inside the dashboard|in the dashboard|for me|right now|please|sources|source|live results|the web)\b/gi,
      ' ',
    )
    .replace(/\s+/g, ' ')
    .trim();
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function containsAlias(command, alias) {
  return new RegExp(
    `(^|[^a-z0-9])${escapeRegExp(alias.toLowerCase())}($|[^a-z0-9])`,
    'i',
  ).test(command);
}

export function findPageFromCommand(command) {
  const normalizedCommand = command.toLowerCase();
  const aliasRegistry = Object.entries(PAGE_ALIASES)
    .flatMap(([pageId, aliases]) =>
      aliases.map((alias) => ({
        alias,
        pageId,
      })),
    )
    .sort((left, right) => right.alias.length - left.alias.length);

  return (
    aliasRegistry.find(({ alias }) => containsAlias(normalizedCommand, alias))?.pageId ??
    null
  );
}

function isDirectPageShortcut(command, pageId) {
  const aliases = PAGE_ALIASES[pageId] ?? [];

  return aliases.some((alias) => command === alias);
}

export function findServiceFromCommand(command, services = []) {
  const normalizedCommand = command.toLowerCase();

  return (
    services.find((service) => {
      const aliases = SERVICE_ALIASES[service.id] ?? [service.name];

      return aliases.some((alias) => containsAlias(normalizedCommand, alias));
    }) ?? null
  );
}

export function findWidgetFromCommand(command, widgets = []) {
  const normalizedCommand = command.toLowerCase();

  return (
    widgets.find((widget) => {
      const title = widget.title?.toLowerCase?.() ?? '';
      const aliases = WIDGET_TYPE_ALIASES[widget.type] ?? [];

      return (
        (title && containsAlias(normalizedCommand, title)) ||
        aliases.some((alias) => containsAlias(normalizedCommand, alias))
      );
    }) ?? null
  );
}

export function interpretAssistantCommand(command, context = {}) {
  const services = Array.isArray(context) ? context : context.services ?? [];
  const widgets = Array.isArray(context) ? [] : context.widgets ?? [];
  const input = command.trim();

  if (!input) {
    return {
      type: 'empty',
      label: 'Idle',
    };
  }

  const normalizedInput = input.toLowerCase().trim();
  const isGreeting = /^(hi|hello|hey|hii|namaste|hola)$/i.test(
    normalizedInput,
  );
  const isSmallTalk = /how are you|kya haal|kaise ho|kya kar rahe ho|what's up/.test(
    normalizedInput,
  );

  if (isGreeting || isSmallTalk) {
    return {
      type: 'chat',
      label: 'Chat',
      query: input,
    };
  }

  // Dedicated Media Agent Intent Detection
  if (/^(play|resume)\s+(the|my|a|an)?\s*(music|song|track|audio|playback)$/i.test(normalizedInput)) {
    return { type: 'media-play', label: 'Play media', query: '' };
  }
  if (/^play\s+(.+)$/i.test(normalizedInput)) {
    const songName = normalizedInput.replace(/^play\s+/i, '').trim();
    if (!/favorites|playlist|music|song|track|audio/i.test(songName)) {
      return { type: 'media-play', label: `Play ${songName}`, query: songName };
    }
  }
  if (/^(play\s+(the|my|a|an)?\s*favorites|play\s+(the|my|a|an)?\s*favorite\s*songs)$/i.test(normalizedInput)) {
    return { type: 'media-play-favorites', label: 'Play favorites' };
  }
  if (/^(pause|pause\s+(the|my|a|an)?\s*(music|song|track|audio|playback))$/i.test(normalizedInput)) {
    return { type: 'media-pause', label: 'Pause media' };
  }
  if (/^(stop|stop\s+(the|my|a|an)?\s*(music|song|track|audio|playback))$/i.test(normalizedInput)) {
    return { type: 'media-stop', label: 'Stop media' };
  }
  if (/^(next|next song|next track|skip|skip song|skip track|forward)$/i.test(normalizedInput)) {
    return { type: 'media-next', label: 'Next track' };
  }
  if (/^(previous|prev|previous song|previous track|prev song|prev track|back|go back)$/i.test(normalizedInput)) {
    return { type: 'media-prev', label: 'Previous track' };
  }
  if (/^(volume up|increase volume|raise volume|make it louder|louder)$/i.test(normalizedInput)) {
    return { type: 'media-volume-up', label: 'Increase volume' };
  }
  if (/^(volume down|decrease volume|lower volume|make it softer|softer|quieter)$/i.test(normalizedInput)) {
    return { type: 'media-volume-down', label: 'Decrease volume' };
  }
  const volumeMatch = normalizedInput.match(/^(set volume to|volume)\s+(\d+)\s*(percent|%)?$/i);
  if (volumeMatch) {
    return { type: 'media-volume-set', label: `Set volume to ${volumeMatch[2]}%`, level: parseInt(volumeMatch[2], 10) };
  }
  if (/^(shuffle|shuffle music|shuffle songs|toggle shuffle)$/i.test(normalizedInput)) {
    return { type: 'media-shuffle', label: 'Toggle shuffle' };
  }
  if (/^(repeat|repeat track|repeat song|loop this song|toggle repeat|repeat mode)$/i.test(normalizedInput)) {
    return { type: 'media-repeat', label: 'Toggle repeat' };
  }
  if (/^(recommend music|recommend songs|suggest music|suggest songs|give me music recommendations)$/i.test(normalizedInput)) {
    return { type: 'media-recommend', label: 'Recommend music' };
  }
  if (/^(open media|open music|open player|open media tab|open media dashboard)$/i.test(normalizedInput)) {
    return { type: 'open-page', label: 'Open media', pageId: 'media' };
  }

  const matchedService = findServiceFromCommand(normalizedInput, services);
  const matchedWidget = findWidgetFromCommand(normalizedInput, widgets);
  const matchedPage = findPageFromCommand(normalizedInput);
  const urlMatch = input.match(/https?:\/\/\S+/i);
  const wantsDashboardSummary = /get\s+summary|summary\s+mode|notification\s+summary/i.test(
    input,
  );
  const wantsSummary = /get\s+summary|summari[sz]e|digest|brief|recap|highlights|what('?s| is) new/i.test(
    input,
  );
  const wantsSync = /sync|refresh|update|reload|pull/i.test(input);
  const wantsMiniWindows = /mini\s+windows?|mini\s+window|mini\s+cards?|widget\s+cards?|web\s+cards?|pinned\s+web\s+pages?|mini\s+web\s+deck/i.test(
    input,
  );
  const wantsSearch = /search|find|look up|lookup|research|track|latest|news|trend/i.test(
    input,
  );
  const wantsOpen =
    /\b(open|launch|expand|focus|show|goto|enter|visit)\b|go to|switch to|take me to|bring up|move to/i.test(
      input,
    );
  const wantsPlay = /play|listen|start/i.test(input);
  const wantsHome = /home|dashboard|overview|main\s+(surface|stage|view)/i.test(input);
  const wantsSourceExplorer = /source\s+explorer|research\s+engine|live\s+sources?|source\s+console|connectors?|feeds?/i.test(
    input,
  );
  const wantsMedia = /media|music|player|youtube|video|orbit/i.test(input);
  const wantsLegal = /legal|ownership|owner|rights|copyright|vision\s+protection/i.test(
    input,
  );

  if (urlMatch) {
    const parsedUrl = new URL(urlMatch[0]);

    return {
      type: 'connect-source',
      label: 'Attach source',
      name: parsedUrl.hostname.replace(/^www\./, ''),
      url: parsedUrl.toString(),
    };
  }

  if (wantsSync) {
    return {
      type: 'sync-sources',
      label: 'Sync live sources',
    };
  }

  if (wantsDashboardSummary) {
    return {
      type: 'get-summary',
      label: 'Get summary',
    };
  }

  if (wantsSummary) {
    return {
      type: 'summarize-sources',
      label: 'Summarize live results',
    };
  }

  if (wantsHome && wantsOpen) {
    return {
      type: 'open-page',
      label: 'Open dashboard',
      pageId: 'home',
    };
  }

  if (wantsMiniWindows && (wantsOpen || /card|cards|widget|widgets/i.test(input))) {
    return {
      type: 'open-page',
      label: 'Open mini windows',
      pageId: 'pages',
    };
  }

  if (wantsSourceExplorer && (wantsOpen || wantsSync)) {
    return {
      type: 'open-page',
      label: 'Open research',
      pageId: 'research',
    };
  }

  if (wantsMedia && (wantsOpen || wantsPlay)) {
    return {
      type: 'open-page',
      label: 'Open media',
      pageId: 'media',
    };
  }

  if (wantsLegal && wantsOpen) {
    return {
      type: 'open-page',
      label: 'Open legal',
      pageId: 'legal',
    };
  }

  if (matchedService && wantsOpen) {
    return {
      type: 'open-service',
      label: `Open ${matchedService.name}`,
      serviceId: matchedService.id,
      serviceName: matchedService.name,
    };
  }

  if (matchedWidget && wantsOpen) {
    return {
      type: 'open-widget',
      label: `Open ${matchedWidget.title}`,
      widgetId: matchedWidget.id,
      widgetTitle: matchedWidget.title,
    };
  }

  if (matchedPage && (wantsOpen || isDirectPageShortcut(normalizedInput, matchedPage))) {
    return {
      type: 'open-page',
      label: `Open ${PAGE_ALIASES[matchedPage]?.[0] ?? matchedPage}`,
      pageId: matchedPage,
    };
  }

  if (matchedService && !wantsSearch) {
    return {
      type: 'open-service',
      label: `Open ${matchedService.name}`,
      serviceId: matchedService.id,
      serviceName: matchedService.name,
    };
  }

  if (matchedWidget && !wantsSearch) {
    return {
      type: 'open-widget',
      label: `Open ${matchedWidget.title}`,
      widgetId: matchedWidget.id,
      widgetTitle: matchedWidget.title,
    };
  }

  if (wantsSearch || matchedService) {
    const query = stripKnownCommandPhrases(input);

    return {
      type: 'search-sources',
      label: 'Search live sources',
      query: query || input,
      preferredServiceId: matchedService?.id ?? null,
    };
  }

  return {
    type: 'chat',
    label: 'Chat',
    query: input,
  };
}
