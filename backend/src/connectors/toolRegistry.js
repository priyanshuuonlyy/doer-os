/**
 * Doer OS - Unified Ollama Function-Calling Tool Registry & Dispatcher
 * Exposes JSON Schema `tools` definitions compatible with Ollama `/api/chat`
 * and executes tool calls safely with graceful offline fallbacks.
 */

import { searchWeb } from './researchConnector.js';
import {
  fetchNasaImage,
  fetchReferenceImage,
  recallMemoryCards,
  saveMemoryCard,
} from './visualMemoryConnector.js';
import {
  controlYouTubePlayer,
  playYouTubeTrack,
} from './youtubeConnector.js';

export const OLLAMA_TOOLS = [
  {
    type: 'function',
    function: {
      name: 'search_web',
      description:
        'Search live web research via Tavily API (with DuckDuckGo zero-key fallback) and Wikipedia REST API summaries. Use when answering current events, science, philosophy, neuroscience, or factual queries.',
      parameters: {
        type: 'object',
        properties: {
          query: {
            type: 'string',
            description: 'Focused search query.',
          },
          maxResults: {
            type: 'integer',
            description: 'Maximum web results to return (1-10). Default 5.',
          },
          includeWikipedia: {
            type: 'boolean',
            description: 'Include Wikipedia REST summary enrichment. Default true.',
          },
        },
        required: ['query'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'fetch_nasa_image',
      description:
        'Fetch high-resolution NASA Hubble, JWST, Mars, nebula, or Astronomy Picture of the Day imagery with descriptions and credits for inline visual cards.',
      parameters: {
        type: 'object',
        properties: {
          query: {
            type: 'string',
            description: 'Space or astronomy query (e.g. "pillars of creation hubble", "mars jezero").',
          },
          includeApod: {
            type: 'boolean',
            description: 'Include NASA Astronomy Picture of the Day card. Default false.',
          },
          limit: {
            type: 'integer',
            description: 'Number of image cards to fetch (1-8). Default 4.',
          },
        },
        required: ['query'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'fetch_reference_image',
      description:
        'Fetch general-topic reference images via Wikimedia Commons API (auto-prefers NASA for space queries). Use for anatomy, neuroscience, philosophy, history, or diagrams.',
      parameters: {
        type: 'object',
        properties: {
          query: {
            type: 'string',
            description: 'Topic name to illustrate visually.',
          },
          limit: {
            type: 'integer',
            description: 'Maximum images to return (1-8). Default 3.',
          },
        },
        required: ['query'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'save_memory_card',
      description:
        'Save a verified research fact paired with an example image URL into the persistent local visual memory layer (PII-masked) for cross-chat recall.',
      parameters: {
        type: 'object',
        properties: {
          topic: {
            type: 'string',
            description: 'Short topic title.',
          },
          fact: {
            type: 'string',
            description: 'Concise factual takeaway to remember.',
          },
          imageUrl: {
            type: 'string',
            description: 'Optional reference image URL paired with this fact.',
          },
          sourceUrl: {
            type: 'string',
            description: 'Optional source citation URL.',
          },
          credit: {
            type: 'string',
            description: 'Optional attribution/credit.',
          },
          tags: {
            type: 'array',
            items: { type: 'string' },
            description: 'Optional topic tags.',
          },
        },
        required: ['topic', 'fact'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'recall_memory_cards',
      description:
        'Recall saved visual research memory cards (facts + image URLs) from prior chats matching a topic query.',
      parameters: {
        type: 'object',
        properties: {
          query: {
            type: 'string',
            description: 'Keywords or topic to search in memory cards. Omit for most recent cards.',
          },
          limit: {
            type: 'integer',
            description: 'Maximum memory cards to return (1-20). Default 5.',
          },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'play_youtube_track',
      description:
        'Search embeddable YouTube music videos (type=video & videoEmbeddable=true) and load/play the top track in the Doer OS controllable YouTube mini-player.',
      parameters: {
        type: 'object',
        properties: {
          query: {
            type: 'string',
            description: 'Song, artist, or mood query (e.g. "interstellar ambient piano").',
          },
          videoId: {
            type: 'string',
            description: 'Optional direct YouTube video ID if already known.',
          },
          mode: {
            type: 'string',
            enum: ['audio', 'video'],
            description: 'Display mode in mini-player. Default "audio".',
          },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'control_youtube_player',
      description:
        'Programmatically control the active Doer OS YouTube mini-player while chatting or researching.',
      parameters: {
        type: 'object',
        properties: {
          command: {
            type: 'string',
            enum: ['play', 'pause', 'toggle', 'next', 'previous', 'stop', 'mute', 'unmute', 'set_volume', 'seek'],
            description: 'Playback control command.',
          },
          volume: {
            type: 'integer',
            description: 'Volume level 0-100 when command is "set_volume".',
          },
          seekSeconds: {
            type: 'number',
            description: 'Target time in seconds when command is "seek".',
          },
        },
        required: ['command'],
      },
    },
  },
];

function parseToolArgs(rawArgs) {
  if (!rawArgs) return {};
  if (typeof rawArgs === 'string') {
    try {
      return JSON.parse(rawArgs);
    } catch {
      return {};
    }
  }
  return typeof rawArgs === 'object' ? rawArgs : {};
}

export async function executeToolCall(name, rawArgs = {}, handlers = {}) {
  const args = parseToolArgs(rawArgs);
  const map = {
    search_web: handlers.search_web || searchWeb,
    fetch_nasa_image: handlers.fetch_nasa_image || fetchNasaImage,
    fetch_reference_image: handlers.fetch_reference_image || fetchReferenceImage,
    save_memory_card: handlers.save_memory_card || saveMemoryCard,
    recall_memory_cards: handlers.recall_memory_cards || recallMemoryCards,
    play_youtube_track: handlers.play_youtube_track || playYouTubeTrack,
    control_youtube_player: handlers.control_youtube_player || controlYouTubePlayer,
  };

  const fn = map[name];
  if (!fn) {
    throw new Error(`Unknown connector tool: ${name}`);
  }
  return fn(args);
}

/**
 * Optional multi-round Ollama `/api/chat` tool-calling loop.
 * Executes requested tool calls and collects visualCards + playerCommands for the frontend.
 */
export async function runOllamaToolLoop({
  baseUrl,
  model,
  messages,
  maxRounds = 3,
  fetchFn = fetch,
  handlers = {},
  timeoutMs = 60000,
} = {}) {
  const convo = [...(messages || [])];
  const toolResults = [];
  const visualCards = [];
  const playerCommands = [];
  let lastMessage = null;

  for (let round = 0; round < maxRounds; round += 1) {
    const response = await fetchFn(`${baseUrl.replace(/\/+$/, '')}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        messages: convo,
        tools: OLLAMA_TOOLS,
        stream: false,
      }),
      signal: typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
        ? AbortSignal.timeout(timeoutMs)
        : undefined,
    });

    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      throw new Error(`Ollama tool chat HTTP ${response.status}: ${detail || response.statusText}`);
    }

    const data = await response.json();
    const message = data?.message || {};
    lastMessage = message;
    convo.push(message);

    const calls = Array.isArray(message.tool_calls) ? message.tool_calls : [];
    if (!calls.length) break;

    for (const call of calls) {
      const toolName = call?.function?.name;
      const toolArgs = call?.function?.arguments;
      if (!toolName) continue;
      let result;
      try {
        result = await executeToolCall(toolName, toolArgs, handlers);
      } catch (error) {
        result = { error: error.message || 'Tool execution failed' };
      }
      toolResults.push({ name: toolName, args: parseToolArgs(toolArgs), result });
      if (Array.isArray(result?.images)) {
        visualCards.push(...result.images);
      }
      if (result?.playerCommand) {
        playerCommands.push(result.playerCommand);
      }
      convo.push({
        role: 'tool',
        name: toolName,
        content: JSON.stringify(result),
      });
    }
  }

  return {
    message: lastMessage,
    messages: convo,
    toolResults,
    visualCards,
    playerCommands,
  };
}
