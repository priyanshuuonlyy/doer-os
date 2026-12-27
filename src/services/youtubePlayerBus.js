/**
 * Doer OS - YouTube Player Control Bus
 * Lightweight pub/sub bridge allowing chat agents, Ollama tool calls, and voice commands
 * to programmatically control the active YouTube IFrame Player API mini-player.
 */

const ALLOWED_TYPES = new Set([
  'load',
  'play',
  'pause',
  'toggle',
  'next',
  'previous',
  'stop',
  'mute',
  'unmute',
  'set_volume',
  'seek',
]);

const commandListeners = new Set();
const stateListeners = new Set();

let lastCommand = null;
let currentState = {
  videoId: null,
  title: '',
  channel: '',
  thumb: '',
  mode: 'audio',
  isPlaying: false,
  muted: false,
  volume: 75,
  currentTime: 0,
  duration: 0,
  queueLength: 0,
  lastError: null,
};

export function normalizePlayerCommand(input) {
  if (!input || typeof input !== 'object') return null;
  const type = `${input.type || input.command || ''}`.trim().toLowerCase().replace(/-/g, '_');
  if (!ALLOWED_TYPES.has(type)) return null;

  const cmd = {
    ...input,
    type,
    issuedAt: input.issuedAt || Date.now(),
  };

  if (type === 'set_volume') {
    const vol = Number(input.volume);
    cmd.volume = Number.isFinite(vol) ? Math.min(100, Math.max(0, Math.round(vol))) : 75;
  }

  if (type === 'seek') {
    const sec = Number(input.seekSeconds ?? input.seconds);
    cmd.seekSeconds = Number.isFinite(sec) ? Math.max(0, sec) : 0;
  }

  return cmd;
}

export function dispatchPlayerCommand(rawCommand) {
  const cmd = normalizePlayerCommand(rawCommand);
  if (!cmd) return null;
  lastCommand = cmd;
  for (const listener of commandListeners) {
    try {
      listener(cmd);
    } catch {
      // Keep bus resilient to individual subscriber errors
    }
  }
  return cmd;
}

export function subscribePlayerCommands(listener) {
  if (typeof listener !== 'function') return () => {};
  commandListeners.add(listener);
  return () => {
    commandListeners.delete(listener);
  };
}

export function reportPlayerState(partial = {}) {
  currentState = {
    ...currentState,
    ...partial,
    updatedAt: Date.now(),
  };
  for (const listener of stateListeners) {
    try {
      listener(currentState);
    } catch {
      // Ignore subscriber errors
    }
  }
  return currentState;
}

export function getLastPlayerState() {
  return currentState;
}

export function getLastPlayerCommand() {
  return lastCommand;
}

export function subscribePlayerState(listener) {
  if (typeof listener !== 'function') return () => {};
  stateListeners.add(listener);
  return () => {
    stateListeners.delete(listener);
  };
}
