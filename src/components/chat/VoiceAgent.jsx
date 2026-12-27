import React, { useEffect, useRef, useState } from 'react';
import { useDoerShell } from '../../context/DoerShellContext';

export function VoiceAgent() {
  const { isListening, setIsListening, networkOffline, triggerSystemEvent } = useDoerShell();
  const [status, setStatus] = useState('Idle');
  
  const wsRef = useRef(null);
  const audioContextRef = useRef(null);
  const mediaStreamRef = useRef(null);
  const workletNodeRef = useRef(null);
  const playbackQueueRef = useRef([]);
  const isPlayingRef = useRef(false);

  const startVoiceSession = async () => {
    try {
      setStatus('Initializing audio...');
      
      // Initialize browser AudioContext
      audioContextRef.current = new (window.AudioContext || window.webkitAudioContext)({
        sampleRate: 24000,
      });

      // Fetch user microphone media stream
      mediaStreamRef.current = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          sampleRate: 24000,
          echoCancellation: true,
          noiseSuppression: true,
        },
      });

      // Load background AudioWorklet processor file from public folder
      await audioContextRef.current.audioWorklet.addModule('/pcm-processor.js');

      // Establish secure WebSocket connection to backend proxy gateway
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const proxyUrl = `${protocol}//${window.location.host}/api/v2/voice/stream`;
      wsRef.current = new WebSocket(proxyUrl);

      wsRef.current.onopen = () => {
        setStatus('Connected');
        setIsListening(true);
        startRecording();
      };

      wsRef.current.onmessage = (event) => {
        const payload = JSON.parse(event.data);
        handleServerEvent(payload);
      };

      wsRef.current.onclose = () => {
        stopVoiceSession();
      };

      wsRef.current.onerror = (err) => {
        console.error('[VoiceAgent] Socket Error:', err);
        setStatus('Connection Error');
      };

    } catch (error) {
      console.error('Voice setup failed:', error.message);
      setStatus('Initialization Failed');
    }
  };

  const startRecording = () => {
    if (!audioContextRef.current || !mediaStreamRef.current) return;

    const source = audioContextRef.current.createMediaStreamSource(mediaStreamRef.current);
    workletNodeRef.current = new AudioWorkletNode(audioContextRef.current, 'pcm-processor');

    // Handle incoming PCM data buffers posted from worklet background thread
    workletNodeRef.current.port.onmessage = (event) => {
      if (wsRef.current?.readyState !== WebSocket.OPEN) return;

      const buffer = event.data;
      const pcm16 = new Int16Array(buffer);

      // Convert buffer array to base64 encoding chunk
      const base64Audio = btoa(
        String.fromCharCode(...new Uint8Array(pcm16.buffer))
      );

      wsRef.current.send(JSON.stringify({
        type: 'input_audio_buffer.append',
        audio: base64Audio,
      }));
    };

    source.connect(workletNodeRef.current);
    workletNodeRef.current.connect(audioContextRef.current.destination);
    setStatus('Listening...');
  };

  const handleServerEvent = (event) => {
    switch (event.type) {
      // Clear playback queue immediately if user speaks (Interruption)
      case 'input_audio_buffer.speech_started':
        console.log('[VoiceAgent] Interruption event triggered.');
        clearPlaybackQueue();
        setStatus('User speaking...');
        break;

      // Queue and schedule incoming output audio chunks
      case 'response.audio.delta':
        if (event.delta) {
          const rawBin = atob(event.delta);
          const arrayBuffer = new ArrayBuffer(rawBin.length);
          const uint8View = new Uint8Array(arrayBuffer);
          for (let i = 0; i < rawBin.length; i++) {
            uint8View[i] = rawBin.charCodeAt(i);
          }
          const pcmData = new Int16Array(arrayBuffer);
          playbackQueueRef.current.push(pcmData);
          if (!isPlayingRef.current) {
            playNextQueueItem();
          }
        }
        break;

      // Handle direct layout/system commands
      case 'response.function_call_arguments.done':
        try {
          const args = JSON.parse(event.arguments);
          triggerSystemEvent({ intent: event.name.toUpperCase(), ...args });
        } catch {
          console.warn('Failed parsing tool execution arguments.');
        }
        break;

      default:
        break;
    }
  };

  const playNextQueueItem = () => {
    if (playbackQueueRef.current.length === 0 || !audioContextRef.current) {
      isPlayingRef.current = false;
      setStatus('Listening...');
      return;
    }

    isPlayingRef.current = true;
    setStatus('Responding...');
    const pcmData = playbackQueueRef.current.shift();
    
    const audioBuffer = audioContextRef.current.createBuffer(1, pcmData.length, 24000);
    const channelData = audioBuffer.getChannelData(0);
    for (let i = 0; i < pcmData.length; i++) {
      channelData[i] = pcmData[i] / 0x8000;
    }

    const bufferSource = audioContextRef.current.createBufferSource();
    bufferSource.buffer = audioBuffer;
    bufferSource.connect(audioContextRef.current.destination);
    bufferSource.onended = () => {
      playNextQueueItem();
    };
    bufferSource.start();
  };

  const clearPlaybackQueue = () => {
    playbackQueueRef.current = [];
    isPlayingRef.current = false;
  };

  const stopVoiceSession = () => {
    setStatus('Idle');
    setIsListening(false);
    clearPlaybackQueue();

    if (workletNodeRef.current) {
      workletNodeRef.current.disconnect();
      workletNodeRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    if (audioContextRef.current) {
      audioContextRef.current.close();
      audioContextRef.current = null;
    }
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
  };

  return (
    <div className="flex flex-col items-center justify-center p-6 bg-slate-900/80 rounded-2xl border border-slate-700/50 backdrop-blur-xl">
      <div className="flex items-center space-x-2">
        <span className={`w-3 h-3 rounded-full ${isListening ? 'bg-emerald-500 animate-pulse' : 'bg-slate-600'}`} />
        <h4 className="text-md font-semibold text-slate-100">Doer Voice Shell</h4>
      </div>
      <p className="text-xs text-slate-400 mt-1 mb-4">Pipeline Status: <span className="text-cyan-400">{status}</span></p>

      {!isListening ? (
        <button
          onClick={startVoiceSession}
          disabled={networkOffline}
          className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:bg-slate-800 text-white text-sm font-medium rounded-lg transition duration-200"
        >
          {networkOffline ? 'Network Offline' : 'Start Stream'}
        </button>
      ) : (
        <button
          onClick={stopVoiceSession}
          className="w-full py-2.5 bg-rose-600 hover:bg-rose-500 text-white text-sm font-medium rounded-lg transition duration-200"
        >
          Disconnect Stream
        </button>
      )}
    </div>
  );
}
export default VoiceAgent;
