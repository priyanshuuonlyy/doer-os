import { useEffect, useRef, useState, useCallback } from 'react';
import { emitCosmicPulse, updateCosmicVoice } from '../services/cosmicNeuralBus.js';
import {
  fetchDoerTtsStatus,
  getDoerVoiceProfile,
  loadSavedDoerVoiceId,
  pickBrowserVoiceForProfile,
  requestQwenTtsAudio,
  saveDoerVoiceId,
} from '../services/doerVoiceProfiles.js';

const SECTOR_ALIASES = {
  chat: 'chat',
  home: 'home',
  voice: 'voice',
  'voice room': 'voice',
  run: 'run',
  apps: 'apps',
  research: 'research',
  media: 'media',
  pages: 'pages',
  gesture: 'gesture',
  'gesture lab': 'gesture',
  legal: 'legal',
  mesh: 'mesh',
  'creator mesh': 'mesh',
  mars: 'mars',
  'mars flight': 'mars',
  'ares 4': 'mars',
  'ares-4': 'mars',
  ares: 'mars',
  zen: 'zen',
  'zen space': 'zen',
  customize: 'customize',
  social: 'social',
  colosseum: 'colosseum',
  sandbox: 'sandbox',
};

function stripMarkdownForSpeech(value = '') {
  return `${value}`
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[*_`>#~]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Highly optimized voice selection utility prioritizing high-fidelity natural voices
 * like "Eve" for premium vocal confirmation signatures.
 */
function pickVoiceSignature(voices = []) {
  const englishVoices = voices.filter((voice) => /^en(-|$)/i.test(voice.lang ?? ''));
  const rankedPool = englishVoices.length ? englishVoices : voices;
  const preferredSignatures = [
    'eve',
    'natural',
    'online',
    'google uk english female',
    'aria',
    'jenny',
    'neerja',
    'natasha',
    'samantha',
    'google us english',
  ];

  return (
    [...rankedPool].sort((left, right) => {
      const leftName = `${left.name ?? ''}`.toLowerCase();
      const rightName = `${right.name ?? ''}`.toLowerCase();
      const leftNatural = /natural|online/.test(leftName) ? 1 : 0;
      const rightNatural = /natural|online/.test(rightName) ? 1 : 0;
      const leftIndex = preferredSignatures.findIndex((name) => leftName.includes(name));
      const rightIndex = preferredSignatures.findIndex((name) => rightName.includes(name));
      const leftRank = leftIndex === -1 ? preferredSignatures.length : leftIndex;
      const rightRank = rightIndex === -1 ? preferredSignatures.length : rightIndex;

      return rightNatural - leftNatural || leftRank - rightRank;
    })[0] ?? null
  );
}

/**
 * Conversational + System Neural Operator hook:
 * Connects continuous Web Speech Recognition, natural TTS, mic decibel analysis,
 * gesture/skydive/sector commands, and live AI dialogue into the shared Cosmic Neural Bus.
 */
export function useLiveVoiceOperator({
  onNavigate,
  onSearch,
  onMusicCommand,
  onTriggerTraining,
  onGenerateImage,
  onAiConversation,
  onToggleGesture,
  onToggleSkydive,
  onCosmosControl,
  activePage = 'home',
}) {
  const [isListening, setIsListening] = useState(false);
  const [voicePhase, setVoicePhase] = useState('idle'); // 'idle' | 'listening' | 'thinking' | 'speaking'
  const [interimTranscript, setInterimTranscript] = useState('');
  const [finalTranscript, setFinalTranscript] = useState('');
  const [lastAssistantReply, setLastAssistantReply] = useState('');
  const [lastProvider, setLastProvider] = useState('');
  const [audioLevel, setAudioLevel] = useState(0); // 0 to 100
  const [errorMsg, setErrorMsg] = useState(null);
  const [voiceProfileId, setVoiceProfileId] = useState(loadSavedDoerVoiceId);
  const [brainstormMode, setBrainstormMode] = useState(false);
  const [ttsStatus, setTtsStatus] = useState({ qwenConfigured: false, endpointMode: 'browser-fallback' });
  const [lastTtsEngine, setLastTtsEngine] = useState('browser');

  const activeVoiceProfile = getDoerVoiceProfile(voiceProfileId);

  const recognitionRef = useRef(null);
  const audioContextRef = useRef(null);
  const analyserRef = useRef(null);
  const streamRef = useRef(null);
  const animationFrameRef = useRef(null);
  const speakingWaveRafRef = useRef(null);
  const ttsAudioRef = useRef(null);
  const ttsAbortRef = useRef(null);
  const ttsObjectUrlRef = useRef(null);
  const isSpeakingRef = useRef(false);
  const isListeningRef = useRef(false);
  const voicePhaseRef = useRef('idle');
  const voiceProfileRef = useRef(activeVoiceProfile);
  const brainstormModeRef = useRef(brainstormMode);
  const evaluateCommandsRef = useRef(null);
  const lastReplyRef = useRef('');

  voiceProfileRef.current = activeVoiceProfile;
  brainstormModeRef.current = brainstormMode;

  useEffect(() => {
    let cancelled = false;
    fetchDoerTtsStatus().then((status) => {
      if (!cancelled && status) {
        setTtsStatus(status);
        setLastTtsEngine(status.qwenConfigured ? 'qwen3-tts' : 'browser');
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const syncPhase = useCallback((nextPhase) => {
    voicePhaseRef.current = nextPhase;
    setVoicePhase(nextPhase);
    updateCosmicVoice({
      active: isListeningRef.current || nextPhase !== 'idle',
      phase: nextPhase,
    });
  }, []);

  const stopSpeakingWave = useCallback(() => {
    if (speakingWaveRafRef.current) {
      cancelAnimationFrame(speakingWaveRafRef.current);
      speakingWaveRafRef.current = null;
    }
  }, []);

  const startSpeakingWave = useCallback(() => {
    stopSpeakingWave();
    const startTs = performance.now();
    const tick = (now) => {
      if (!isSpeakingRef.current) {
        return;
      }
      const t = (now - startTs) / 1000;
      const wave =
        46 +
        Math.sin(t * 7.2) * 18 +
        Math.sin(t * 13.5) * 10 +
        Math.cos(t * 3.8) * 6;
      const clamped = Math.max(22, Math.min(82, Math.round(wave)));
      setAudioLevel(clamped);
      updateCosmicVoice({
        active: true,
        phase: 'speaking',
        level: clamped / 100,
      });
      speakingWaveRafRef.current = requestAnimationFrame(tick);
    };
    speakingWaveRafRef.current = requestAnimationFrame(tick);
  }, [stopSpeakingWave]);

  // Clean-up audio analyzer tree
  const shutdownAudioLevelTracker = useCallback(() => {
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
    if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (!isSpeakingRef.current) {
      setAudioLevel(0);
      updateCosmicVoice({ level: 0 });
    }
  }, []);

  // Sets up audio level analyzer to capture realtime vocal intensities
  const startAudioLevelTracker = useCallback(async () => {
    shutdownAudioLevelTracker();

    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      streamRef.current = stream;

      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      const audioContext = new AudioContextClass();
      audioContextRef.current = audioContext;

      const source = audioContext.createMediaStreamSource(stream);
      const analyser = audioContext.createAnalyser();
      analyser.fftSize = 256;
      analyserRef.current = analyser;

      source.connect(analyser);

      const bufferLength = analyser.frequencyBinCount;
      const dataArray = new Uint8Array(bufferLength);

      const pollLevels = () => {
        if (!analyserRef.current) return;
        analyserRef.current.getByteFrequencyData(dataArray);

        let total = 0;
        for (let i = 0; i < bufferLength; i += 1) {
          total += dataArray[i] * dataArray[i];
        }
        const rms = Math.sqrt(total / bufferLength);
        const mappedLevel = Math.min(100, Math.floor((rms / 128) * 100));

        if (!isSpeakingRef.current) {
          setAudioLevel(mappedLevel);
          updateCosmicVoice({
            active: isListeningRef.current || voicePhaseRef.current !== 'idle',
            phase: voicePhaseRef.current,
            level: mappedLevel / 100,
          });
        }
        animationFrameRef.current = requestAnimationFrame(pollLevels);
      };

      pollLevels();
    } catch (e) {
      console.warn('[LiveVoice] Failed to establish mic decibel analyser:', e);
    }
  }, [shutdownAudioLevelTracker]);

  const resumeRecognitionIfArmed = useCallback(() => {
    if (isListeningRef.current && recognitionRef.current) {
      syncPhase('listening');
      try {
        recognitionRef.current.start();
      } catch {
        // Already running or restarting via onend
      }
    } else {
      syncPhase('idle');
    }
  }, [syncPhase]);

  const stopTtsPlayback = useCallback(() => {
    if (ttsAbortRef.current) {
      try { ttsAbortRef.current.abort(); } catch {}
      ttsAbortRef.current = null;
    }
    if (ttsAudioRef.current) {
      try {
        ttsAudioRef.current.pause();
        ttsAudioRef.current.src = '';
      } catch {}
      ttsAudioRef.current = null;
    }
    if (ttsObjectUrlRef.current) {
      try { URL.revokeObjectURL(ttsObjectUrlRef.current); } catch {}
      ttsObjectUrlRef.current = null;
    }
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
  }, []);

  const interruptSpeech = useCallback(() => {
    stopSpeakingWave();
    stopTtsPlayback();
    isSpeakingRef.current = false;
    setAudioLevel(0);
    updateCosmicVoice({ level: 0 });
    resumeRecognitionIfArmed();
  }, [resumeRecognitionIfArmed, stopSpeakingWave, stopTtsPlayback]);

  // Robust vocal response synthesizer: Qwen3-TTS primary -> tuned persona browser voice fallback
  const speakFeedback = useCallback(
    async (message, profileOverride = null) => {
      const cleanText = stripMarkdownForSpeech(message);
      if (!cleanText) {
        resumeRecognitionIfArmed();
        return;
      }

      const profile = profileOverride || voiceProfileRef.current;
      lastReplyRef.current = cleanText;
      setLastAssistantReply(cleanText);
      updateCosmicVoice({ lastReply: cleanText });

      stopTtsPlayback();

      if (isListeningRef.current && recognitionRef.current) {
        isSpeakingRef.current = true;
        try {
          recognitionRef.current.stop();
        } catch {
          // Ignore stop race
        }
      } else {
        isSpeakingRef.current = true;
      }

      const finishSpeech = () => {
        stopSpeakingWave();
        isSpeakingRef.current = false;
        setAudioLevel(0);
        updateCosmicVoice({ level: 0 });
        resumeRecognitionIfArmed();
      };

      syncPhase('speaking');
      startSpeakingWave();
      emitCosmicPulse({
        color: profile.accentRgb || '56, 189, 248',
        kind: 'voice-speak',
      });

      // 1. Try Qwen3-TTS backend endpoint (`qwen3-tts-flash` or self-hosted Colab endpoint)
      const abortCtrl = new AbortController();
      ttsAbortRef.current = abortCtrl;
      try {
        const ttsRes = await requestQwenTtsAudio({
          text: cleanText,
          profile,
          signal: abortCtrl.signal,
        });
        if (ttsAbortRef.current !== abortCtrl) return; // Interrupted while fetching
        if (ttsRes?.ok && (ttsRes.audioUrl || ttsRes.audioBase64)) {
          setLastTtsEngine('qwen3-tts');
          let audioSrc = ttsRes.audioUrl || '';
          if (!audioSrc && ttsRes.audioBase64) {
            const binary = atob(ttsRes.audioBase64);
            const bytes = new Uint8Array(binary.length);
            for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
            const blob = new Blob([bytes], { type: ttsRes.mimeType || 'audio/wav' });
            audioSrc = URL.createObjectURL(blob);
            ttsObjectUrlRef.current = audioSrc;
          }
          const audioEl = new Audio(audioSrc);
          ttsAudioRef.current = audioEl;
          audioEl.onended = () => {
            if (ttsAudioRef.current === audioEl) {
              stopTtsPlayback();
              finishSpeech();
            }
          };
          audioEl.onerror = () => {
            if (ttsAudioRef.current === audioEl) {
              stopTtsPlayback();
              finishSpeech();
            }
          };
          await audioEl.play();
          return;
        }
      } catch (err) {
        if (err?.name === 'AbortError') return;
        // Graceful fallback to tuned browser Web Speech voice
      } finally {
        if (ttsAbortRef.current === abortCtrl) {
          ttsAbortRef.current = null;
        }
      }

      // 2. Fallback: Persona-tuned browser Web Speech Synthesis (works zero-key immediately!)
      setLastTtsEngine('browser');
      if (typeof window === 'undefined' || !window.speechSynthesis) {
        finishSpeech();
        return;
      }

      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(cleanText);
      utterance.voice = pickBrowserVoiceForProfile(window.speechSynthesis.getVoices(), profile);
      utterance.rate = profile.webSpeech?.rate ?? 1.02;
      utterance.pitch = profile.webSpeech?.pitch ?? 0.96;
      utterance.onend = finishSpeech;
      utterance.onerror = finishSpeech;
      window.speechSynthesis.speak(utterance);
    },
    [resumeRecognitionIfArmed, startSpeakingWave, stopSpeakingWave, stopTtsPlayback, syncPhase],
  );

  const selectVoiceProfile = useCallback(
    (nextId, { preview = true } = {}) => {
      const nextProfile = getDoerVoiceProfile(nextId);
      setVoiceProfileId(nextProfile.id);
      voiceProfileRef.current = nextProfile;
      saveDoerVoiceId(nextProfile.id);
      emitCosmicPulse({ color: nextProfile.accentRgb, kind: 'voice-switch' });
      if (preview) {
        void speakFeedback(nextProfile.greeting, nextProfile);
      }
    },
    [speakFeedback],
  );

  // Intent parsing logic + conversational AI fallback
  const evaluateCommands = useCallback(
    async (speechText) => {
      const rawText = `${speechText}`.trim();
      if (!rawText) {
        return false;
      }
      const text = rawText.toLowerCase();
      console.log('[LiveVoice] Evaluating Command Transcript:', text, 'sector:', activePage);

      // 1. Live Skydive toggle
      if (/(enter|open|start|launch|activate)\s+(?:the\s+)?(?:live\s+)?(skydive|sky\s*dive|live\s*sky|live\s*mode)/i.test(text)) {
        emitCosmicPulse({ color: '56, 189, 248', kind: 'skydive-enter' });
        onToggleSkydive?.(true);
        speakFeedback('Entering Cosmic Live Skydive.');
        return true;
      }
      if (/(exit|close|leave|stop)\s+(?:the\s+)?(?:live\s+)?(skydive|sky\s*dive|live\s*sky|live\s*mode)/i.test(text)) {
        emitCosmicPulse({ color: '56, 189, 248', kind: 'skydive-exit' });
        onToggleSkydive?.(false);
        speakFeedback('Exiting Live Skydive.');
        return true;
      }

      // 2. Hand Gesture Control toggle
      if (/(enable|turn on|start|activate)\s+(?:the\s+)?(hand\s*control|gestures?|hand\s*gestures?)/i.test(text)) {
        emitCosmicPulse({ color: '0, 229, 170', kind: 'gesture-on' });
        onToggleGesture?.(true);
        speakFeedback('Activating hand gesture control.');
        return true;
      }
      if (/(disable|turn off|stop)\s+(?:the\s+)?(hand\s*control|gestures?|hand\s*gestures?)/i.test(text)) {
        onToggleGesture?.(false);
        speakFeedback('Hand gesture control turned off.');
        return true;
      }

      // 3. Cosmos starfield motion control
      if (/(pause|freeze|stop)\s+(?:the\s+)?(cosmos|stars|starfield)/i.test(text)) {
        onCosmosControl?.('pause');
        speakFeedback('Freezing the starfield drift.');
        return true;
      }
      if (/(resume|unfreeze|start)\s+(?:the\s+)?(cosmos|stars|starfield)/i.test(text)) {
        onCosmosControl?.('resume');
        speakFeedback('Resuming cosmic starfield motion.');
        return true;
      }

      // 4. Image Generation Intent ("generate image [prompt]")
      const imageMatch = text.match(/^(?:generate image|create image|paint image|make image)\s+(.+)$/);
      if (imageMatch?.[1]) {
        const prompt = imageMatch[1].trim();
        speakFeedback(`Launching Nano Banana studio to render ${prompt}.`);
        onGenerateImage?.(prompt);
        return true;
      }

      // 5. Sector / Tab Navigation Intent across all 12 sectors
      const navMatch = text.match(
        /^(?:open|go to|show|navigate to|warp to|switch to)\s+(?:sector\s+)?([a-z\s]+)$/,
      );
      if (navMatch?.[1]) {
        const targetKey = navMatch[1].trim();
        const mappedSector = SECTOR_ALIASES[targetKey];
        if (mappedSector) {
          emitCosmicPulse({ color: '124, 243, 215', kind: 'sector-warp' });
          speakFeedback(`Warping to the ${targetKey} sector.`);
          onNavigate?.(mappedSector);
          return true;
        }
      }

      // 6. Search Engine Matrix Intent ("search for [query]")
      const searchMatch = text.match(/^(?:search for|lookup|research|look up)\s+(.+)$/);
      if (searchMatch?.[1]) {
        const query = searchMatch[1].trim();
        speakFeedback(`Initiating cosmic research for ${query}.`);
        onSearch?.(query);
        return true;
      }

      // 7. Music Player Intents
      if (/(next|skip)\s+(?:the\s+)?(song|track|music)/i.test(text)) {
        speakFeedback('Skipping to the next track.');
        onMusicCommand?.({ action: 'next' });
        return true;
      }
      if (/(previous|last|back)\s+(?:the\s+)?(song|track|music)/i.test(text)) {
        speakFeedback('Playing previous track.');
        onMusicCommand?.({ action: 'previous' });
        return true;
      }
      if (/(like|favorite|save)\s+(?:this\s+)?(song|track|music)/i.test(text)) {
        speakFeedback('Liked and added to your learning profile.');
        onMusicCommand?.({ action: 'like' });
        return true;
      }
      if (/(play|start|generate)\s+(?:my\s+)?(smart\s+playlist|research\s+mix|cosmic\s+mix|smart\s+mix)/i.test(text)) {
        speakFeedback('Curating your smart cosmic YouTube mix now.');
        onMusicCommand?.({ action: 'smart-playlist' });
        return true;
      }
      if (text.includes('pause music') || text.includes('pause audio') || text.includes('stop music')) {
        speakFeedback('Pausing deep focus stream.');
        onMusicCommand?.({ action: 'pause' });
        return true;
      }
      if (text.includes('resume music') || text.includes('play music') || text.includes('resume audio')) {
        speakFeedback('Resuming focus ambient sound.');
        onMusicCommand?.({ action: 'resume' });
        return true;
      }
      const musicMatch = text.match(/^(?:play|start song|play song)\s+(.+)$/);
      if (musicMatch?.[1]) {
        const songName = musicMatch[1].trim();
        speakFeedback(`Queuing focus track ${songName}.`);
        onMusicCommand?.({ action: 'play', track: songName });
        return true;
      }

      // 8. Synaptic LLM Training Trigger
      if (
        text.includes('start training') ||
        text.includes('train synapse') ||
        text.includes('run synaptic training') ||
        text.includes('execute training')
      ) {
        speakFeedback('Executing local synaptic training optimization.');
        onTriggerTraining?.();
        return true;
      }

      // 9. Conversational AI Turn (Ollama / Cloud AI / Local fallback) — with optional Brainstorm framing
      if (typeof onAiConversation === 'function') {
        syncPhase('thinking');
        emitCosmicPulse({ color: voiceProfileRef.current.accentRgb || '129, 140, 248', kind: 'voice-thinking' });
        const promptForAi = brainstormModeRef.current
          ? `[DOER BRAINSTORM MODE — act as Doer (${voiceProfileRef.current.fullName}), a calm razor-sharp strategic co-pilot. Answer concisely for speech: give 3 bold distinct angles, 1 unexpected twist, and 1 immediate next step.]\n${rawText}`
          : `[Respond naturally and concisely as Doer (${voiceProfileRef.current.fullName}), a sleek tactical AI co-pilot.]\n${rawText}`;
        try {
          const result = await onAiConversation(promptForAi);
          const replyText =
            typeof result === 'string'
              ? result
              : result?.answer || result?.result || '';
          if (result?.provider) {
            setLastProvider(result.provider);
          }
          if (replyText && replyText.trim()) {
            speakFeedback(replyText.trim());
            return true;
          }
        } catch (err) {
          console.warn('[LiveVoice] Conversational AI error:', err);
        }
        speakFeedback('I could not reach the AI engine just now. Try again in a moment.');
        return false;
      }

      speakFeedback(`I heard you say: ${rawText}.`);
      return false;
    },
    [
      activePage,
      onAiConversation,
      onCosmosControl,
      onGenerateImage,
      onMusicCommand,
      onNavigate,
      onSearch,
      onToggleGesture,
      onToggleSkydive,
      onTriggerTraining,
      speakFeedback,
      syncPhase,
    ],
  );

  useEffect(() => {
    evaluateCommandsRef.current = evaluateCommands;
  }, [evaluateCommands]);

  const startListening = useCallback(() => {
    setErrorMsg(null);
    if (!recognitionRef.current) {
      setErrorMsg('Web Speech API is not supported on this browser.');
      return;
    }
    if (isSpeakingRef.current) {
      interruptSpeech();
    }
    try {
      isListeningRef.current = true;
      setIsListening(true);
      syncPhase('listening');
      recognitionRef.current.start();
      startAudioLevelTracker();
    } catch (e) {
      if (e?.name === 'InvalidStateError') {
        syncPhase('listening');
        startAudioLevelTracker();
      } else {
        console.error('[LiveVoice] Failed to launch recognition instance:', e);
        isListeningRef.current = false;
        setIsListening(false);
        syncPhase('idle');
        setErrorMsg('Failed to arm microphone capture.');
      }
    }
  }, [interruptSpeech, startAudioLevelTracker, syncPhase]);

  const stopListening = useCallback(() => {
    isListeningRef.current = false;
    setIsListening(false);
    setInterimTranscript('');
    updateCosmicVoice({ interim: '' });
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore stop race
      }
    }
    shutdownAudioLevelTracker();
    if (!isSpeakingRef.current) {
      syncPhase('idle');
    }
  }, [shutdownAudioLevelTracker, syncPhase]);

  const toggleListening = useCallback(() => {
    if (isListeningRef.current) {
      stopListening();
    } else {
      startListening();
    }
  }, [startListening, stopListening]);

  const submitTextTurn = useCallback(async (rawInput) => {
    const trimmed = `${rawInput ?? ''}`.trim();
    if (!trimmed) {
      return false;
    }
    setErrorMsg(null);
    setFinalTranscript(trimmed);
    setInterimTranscript('');
    updateCosmicVoice({ interim: '' });
    return Boolean(await evaluateCommandsRef.current?.(trimmed));
  }, []);

  // Initialize SpeechRecognition once on mount
  useEffect(() => {
    const SpeechRecognitionClass =
      typeof window !== 'undefined' &&
      (window.SpeechRecognition || window.webkitSpeechRecognition);
    if (!SpeechRecognitionClass) {
      setErrorMsg('Web Speech API recognition is not supported in this browser.');
      return undefined;
    }

    const recognition = new SpeechRecognitionClass();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = 'en-US';

    recognition.onstart = () => {
      isListeningRef.current = true;
      setIsListening(true);
      if (!isSpeakingRef.current && voicePhaseRef.current === 'idle') {
        syncPhase('listening');
      }
    };

    recognition.onresult = (event) => {
      if (isSpeakingRef.current) return;

      let interim = '';
      let final = '';

      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const transcriptSegment = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          final += transcriptSegment;
        } else {
          interim += transcriptSegment;
        }
      }

      if (interim) {
        setInterimTranscript(interim);
        updateCosmicVoice({ interim });
      }
      if (final) {
        setFinalTranscript(final);
        setInterimTranscript('');
        updateCosmicVoice({ interim: '' });
        void evaluateCommandsRef.current?.(final);
      }
    };

    recognition.onerror = (event) => {
      console.warn('[LiveVoice] Recognition loop error:', event.error);
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        setErrorMsg('Microphone permissions blocked.');
        isListeningRef.current = false;
        setIsListening(false);
        syncPhase('idle');
        shutdownAudioLevelTracker();
      }
    };

    recognition.onend = () => {
      if (isListeningRef.current && !isSpeakingRef.current) {
        try {
          recognition.start();
        } catch (e) {
          console.warn('[LiveVoice] Continuous restart conflict:', e);
        }
      } else if (!isSpeakingRef.current) {
        isListeningRef.current = false;
        setIsListening(false);
        syncPhase('idle');
        shutdownAudioLevelTracker();
      }
    };

    recognitionRef.current = recognition;

    return () => {
      isListeningRef.current = false;
      stopSpeakingWave();
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // Ignore
        }
        recognitionRef.current = null;
      }
      if (typeof window !== 'undefined' && window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
      stopTtsPlayback();
      shutdownAudioLevelTracker();
      updateCosmicVoice({ active: false, phase: 'idle', level: 0, interim: '' });
    };
  }, [shutdownAudioLevelTracker, stopSpeakingWave, stopTtsPlayback, syncPhase]);

  return {
    isListening,
    voicePhase,
    interimTranscript,
    finalTranscript,
    lastAssistantReply,
    lastProvider,
    audioLevel,
    errorMsg,
    voiceProfileId,
    activeVoiceProfile,
    selectVoiceProfile,
    brainstormMode,
    setBrainstormMode,
    ttsStatus,
    lastTtsEngine,
    startListening,
    stopListening,
    toggleListening,
    interruptSpeech,
    submitTextTurn,
    speakFeedback,
  };
}
