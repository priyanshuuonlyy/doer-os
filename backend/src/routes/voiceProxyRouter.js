/**
 * Doer OS - Voice WebSocket Proxy Router
 * Upgrades HTTP connections to secure streaming WebSockets routed directly to OpenAI Realtime.
 */
import { WebSocketServer } from 'ws';
import WebSocket from 'ws';
import { env } from '../config/env.js';

export function setupVoiceWebSocket(server) {
  const wss = new WebSocketServer({ noServer: true });

  // Bind upgrade pipeline specifically to voice streaming endpoint
  server.on('upgrade', (request, socket, head) => {
    const url = new URL(request.url, `http://${request.headers.host}`);
    if (url.pathname === '/api/v2/voice/stream') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    }
  });

  wss.on('connection', (clientWs) => {
    console.log('[VoiceProxy] Client WebSocket stream opened');

    if (!env.openaiApiKey) {
      console.warn('[VoiceProxy] OpenAI API key is missing. Rejecting stream request.');
      clientWs.send(JSON.stringify({ type: 'error', message: 'API key is missing.' }));
      clientWs.close();
      return;
    }

    // Connect to OpenAI Realtime WebSocket interface
    const openAiUrl = 'wss://api.openai.com/v1/realtime?model=gpt-4o-realtime-preview-2024-10-01';
    const openAiWs = new WebSocket(openAiUrl, {
      headers: {
        Authorization: `Bearer ${env.openaiApiKey}`,
        'OpenAI-Beta': 'realtime=v1',
      },
    });

    // Pipe OpenAI frames back to React client
    openAiWs.on('message', (data) => {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(data.toString());
      }
    });

    // Pipe client base64 PCM frames to OpenAI Realtime API
    clientWs.on('message', (data) => {
      if (openAiWs.readyState === WebSocket.OPEN) {
        openAiWs.send(data.toString());
      }
    });

    openAiWs.on('open', () => {
      console.log('[VoiceProxy] Concurrence connection to OpenAI established');
      
      // Initialize default session config parameter parameters
      const sessionConfig = {
        type: 'session.update',
        session: {
          modalities: ['audio', 'text'],
          instructions: 'You are Doer, the premium voice assistant in Doer OS. Respond warmly and concisely.',
          voice: 'alloy',
          input_audio_format: 'pcm16',
          output_audio_format: 'pcm16',
          turn_detection: {
            type: 'server_vad',
            threshold: 0.5,
            prefix_padding_ms: 300,
            silence_duration_ms: 500,
          },
        },
      };
      openAiWs.send(JSON.stringify(sessionConfig));
    });

    clientWs.on('close', () => {
      console.log('[VoiceProxy] Client closed connection');
      if (openAiWs.readyState === WebSocket.OPEN) {
        openAiWs.close();
      }
    });

    openAiWs.on('close', () => {
      console.log('[VoiceProxy] OpenAI closed connection');
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.close();
      }
    });

    clientWs.on('error', (err) => console.error('[VoiceProxy] Client Error:', err.message));
    openAiWs.on('error', (err) => console.error('[VoiceProxy] OpenAI Error:', err.message));
  });
}
