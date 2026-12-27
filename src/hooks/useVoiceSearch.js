import { useEffect, useRef, useState } from 'react';

function pickPreferredVoice(voices = []) {
  const englishVoices = voices.filter((voice) => /^en(-|$)/i.test(voice.lang ?? ''));
  const rankedVoices = englishVoices.length ? englishVoices : voices;
  const preferredNames = [
    'eve',
    'natural',
    'online',
    'google uk english female',
    'aria',
    'jenny',
    'neerja',
    'prabhat',
    'sonia',
    'natasha',
    'samantha',
    'zira',
    'google us english',
    'allison',
    'ava',
  ];

  return [...rankedVoices].sort((left, right) => {
    const leftName = `${left.name ?? ''}`.toLowerCase();
    const rightName = `${right.name ?? ''}`.toLowerCase();
    const leftNatural = /natural|online/.test(leftName) ? 1 : 0;
    const rightNatural = /natural|online/.test(rightName) ? 1 : 0;
    const leftIndex = preferredNames.findIndex((name) => leftName.includes(name));
    const rightIndex = preferredNames.findIndex((name) => rightName.includes(name));
    const leftRank = leftIndex === -1 ? preferredNames.length : leftIndex;
    const rightRank = rightIndex === -1 ? preferredNames.length : rightIndex;

    return rightNatural - leftNatural || leftRank - rightRank;
  })[0] ?? null;
}

function pickRecognitionLanguage() {
  if (typeof navigator === 'undefined') {
    return 'en-US';
  }

  const languagePool = Array.isArray(navigator.languages)
    ? navigator.languages.filter(Boolean)
    : [navigator.language].filter(Boolean);
  const preferredLanguages = ['en-IN', 'en-US', 'en-GB'];

  for (const preferredLanguage of preferredLanguages) {
    if (
      languagePool.some(
        (language) =>
          `${language}`.toLowerCase() === preferredLanguage.toLowerCase(),
      )
    ) {
      return preferredLanguage;
    }
  }

  return (
    languagePool.find((language) => /^en(-|$)/i.test(language)) ?? 'en-US'
  );
}

function detectLanguageFromText(text = '') {
  const normalized = `${text}`.toLowerCase();
  const hasDevanagari = /[\u0900-\u097F]/.test(normalized);
  const hasHindiWords = /(hai|hain|nahi|kya|kr|karna|mujhe|tum|aap|bhai|haan|kyu|kyon|kaise)/.test(
    normalized,
  );

  if (hasDevanagari || hasHindiWords) {
    return { tag: 'hi-IN', label: hasDevanagari ? 'Hindi' : 'Hinglish' };
  }

  return { tag: 'en-IN', label: 'English (India)' };
}

function createRecognitionErrorMessage(errorCode) {
  if (errorCode === 'not-allowed') {
    return 'Microphone access was blocked by the browser.';
  }

  if (errorCode === 'no-speech') {
    return 'No speech was detected. Try again in a quieter moment.';
  }

  if (errorCode === 'audio-capture') {
    return 'No microphone was detected for Doer voice control.';
  }

  return 'Voice capture hit an unexpected issue.';
}

function compactSpeech(text = '') {
  return `${text}`
    .replace(/Important:/gi, "Here's what matters most.")
    .replace(/Action Required:/gi, 'What needs your attention next.')
    .replace(/Other Updates:/gi, 'Other updates.')
    .replace(/Validated lead:/gi, 'The strongest verified lead is')
    .replace(/Trusted lead:/gi, 'A trusted lead is')
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 360);
}

function inferSpeechStyle(text = '') {
  const normalized = `${text}`.toLowerCase();

  // Grok Eve signature: Confident, fast-processing (1.07x speed) and clear, warm pitch (1.02x)
  if (/error|failed|could not|warning|blocked|unavailable/.test(normalized)) {
    return {
      pitch: 0.92,
      rate: 1.02,
      volume: 1,
    };
  }

  if (/welcome|ready|online|complete|done|found|live|great|love/.test(normalized)) {
    return {
      pitch: 1.04,
      rate: 1.08,
      volume: 1,
    };
  }

  if (/\?$/.test(normalized)) {
    return {
      pitch: 1.02,
      rate: 1.05,
      volume: 1,
    };
  }

  return {
    pitch: 1.02,
    rate: 1.07,
    volume: 1,
  };
}

export function useVoiceSearch({ onTranscript } = {}) {
  const recognitionRef = useRef(null);
  const restartTimerRef = useRef(null);
  const partialCommitTimerRef = useRef(null);
  const transcriptHandlerRef = useRef(onTranscript);
  const liveModeRef = useRef(false);
  const isListeningRef = useRef(false);
  const isSpeakingRef = useRef(false);
  const pauseForSpeechRef = useRef(false);
  const voiceRef = useRef(null);
  const analyserRef = useRef(null);
  const audioContextRef = useRef(null);
  const audioStreamRef = useRef(null);
  const audioFrameRef = useRef(null);
  const lastCommittedTranscriptRef = useRef({
    text: '',
    timestamp: 0,
  });
  const recognitionLanguageRef = useRef(pickRecognitionLanguage());
  const autoLanguageRef = useRef(true);
  const [voiceState, setVoiceState] = useState({
    audioLevel: 0,
    error: null,
    interimTranscript: '',
    isListening: false,
    isLiveMode: false,
    isSpeaking: false,
    isSpeechSupported: false,
    isSupported: false,
    voiceName: 'System voice',
    languageTag: recognitionLanguageRef.current,
    languageLabel: recognitionLanguageRef.current === 'en-IN' ? 'English (India)' : recognitionLanguageRef.current,
    autoLanguage: true,
    availableVoices: [],
  });

  useEffect(() => {
    transcriptHandlerRef.current = onTranscript;
  }, [onTranscript]);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return undefined;
    }

    const speechSynthesisApi = window.speechSynthesis;

    if (!speechSynthesisApi) {
      return undefined;
    }

    const syncVoices = () => {
      const allVoices = speechSynthesisApi.getVoices();
      const voice = voiceRef.current || pickPreferredVoice(allVoices);
      voiceRef.current = voice;

      setVoiceState((current) => ({
        ...current,
        isSpeechSupported: true,
        voiceName: voice?.name ?? 'System voice',
        availableVoices: allVoices,
      }));
    };

    syncVoices();
    speechSynthesisApi.addEventListener?.('voiceschanged', syncVoices);

    return () => {
      speechSynthesisApi.cancel();
      speechSynthesisApi.removeEventListener?.('voiceschanged', syncVoices);
    };
  }, []);

  function clearRestartTimer() {
    window.clearTimeout(restartTimerRef.current);
  }

  function clearPartialCommitTimer() {
    window.clearTimeout(partialCommitTimerRef.current);
  }

  function stopAudioMonitor() {
    if (typeof window !== 'undefined') {
      window.cancelAnimationFrame(audioFrameRef.current);
    }

    audioFrameRef.current = null;
    analyserRef.current = null;

    if (audioStreamRef.current) {
      audioStreamRef.current.getTracks().forEach((track) => track.stop());
      audioStreamRef.current = null;
    }

    if (audioContextRef.current) {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }

    setVoiceState((current) => ({
      ...current,
      audioLevel: 0,
    }));
  }

  async function ensureAudioMonitor() {
    if (
      typeof window === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      audioStreamRef.current
    ) {
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          autoGainControl: true,
          echoCancellation: true,
          noiseSuppression: true,
        },
      });
      const AudioContextConstructor =
        window.AudioContext ?? window.webkitAudioContext;

      if (!AudioContextConstructor) {
        audioStreamRef.current = stream;
        return;
      }

      const context = new AudioContextConstructor();
      const analyser = context.createAnalyser();
      const source = context.createMediaStreamSource(stream);

      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.82;
      source.connect(analyser);

      audioContextRef.current = context;
      analyserRef.current = analyser;
      audioStreamRef.current = stream;

      const sampleBuffer = new Uint8Array(analyser.fftSize);

      const updateAudioLevel = () => {
        if (!analyserRef.current) {
          return;
        }

        analyserRef.current.getByteTimeDomainData(sampleBuffer);

        let sum = 0;
        for (let index = 0; index < sampleBuffer.length; index += 1) {
          const normalizedSample = (sampleBuffer[index] - 128) / 128;
          sum += normalizedSample * normalizedSample;
        }

        const rms = Math.sqrt(sum / sampleBuffer.length);
        const nextAudioLevel = Math.min(rms * 5.4, 1);

        setVoiceState((current) => {
          if (Math.abs(current.audioLevel - nextAudioLevel) < 0.02) {
            return current;
          }

          return {
            ...current,
            audioLevel: nextAudioLevel,
          };
        });

        audioFrameRef.current = window.requestAnimationFrame(updateAudioLevel);
      };

      updateAudioLevel();
    } catch (error) {
      return;
    }
  }

  function commitTranscript(text, { final = true } = {}) {
    const normalizedText = `${text}`.trim();

    if (!normalizedText) {
      return;
    }

    const now = Date.now();
    if (
      normalizedText === lastCommittedTranscriptRef.current.text &&
      now - lastCommittedTranscriptRef.current.timestamp < 1800
    ) {
      return;
    }

    lastCommittedTranscriptRef.current = {
      text: normalizedText,
      timestamp: now,
    };

    if (autoLanguageRef.current && final) {
      const detected = detectLanguageFromText(normalizedText);

      if (detected.tag !== recognitionLanguageRef.current) {
        recognitionLanguageRef.current = detected.tag;
        setVoiceState((current) => ({
          ...current,
          languageTag: detected.tag,
          languageLabel: detected.label,
        }));

        if (recognitionRef.current) {
          recognitionRef.current.lang = detected.tag;
        }
      }
    }

    transcriptHandlerRef.current?.(normalizedText, { final });
  }

  useEffect(() => {
    if (typeof window === 'undefined') {
      return undefined;
    }

    const SpeechRecognition =
      window.SpeechRecognition ?? window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setVoiceState((current) => ({
        ...current,
        isSupported: false,
      }));
      return undefined;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = recognitionLanguageRef.current;
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      isListeningRef.current = true;
      setVoiceState((current) => ({
        ...current,
        error: null,
        isListening: true,
        isSupported: true,
        interimTranscript: '',
      }));
    };

    recognition.onresult = (event) => {
      let interimTranscript = '';
      let finalTranscript = '';

      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const transcript = event.results[index][0]?.transcript?.trim();

        if (!transcript) {
          continue;
        }

        if (event.results[index].isFinal) {
          finalTranscript = `${finalTranscript} ${transcript}`.trim();
        } else {
          interimTranscript = `${interimTranscript} ${transcript}`.trim();
        }
      }

      clearPartialCommitTimer();
      setVoiceState((current) => ({
        ...current,
        interimTranscript: finalTranscript ? '' : interimTranscript,
      }));

      if (finalTranscript) {
        commitTranscript(finalTranscript, { final: true });
        return;
      }

      if (!interimTranscript) {
        return;
      }

      transcriptHandlerRef.current?.(interimTranscript, { final: false });
      partialCommitTimerRef.current = window.setTimeout(() => {
        commitTranscript(interimTranscript, { final: true });
        setVoiceState((current) => ({
          ...current,
          interimTranscript: '',
        }));
      }, liveModeRef.current ? 620 : 820);
    };

    recognition.onerror = (event) => {
      if (event.error === 'aborted') {
        return;
      }

      if (event.error === 'no-speech' && liveModeRef.current) {
        setVoiceState((current) => ({
          ...current,
          error: null,
          isListening: false,
        }));
        return;
      }

      setVoiceState((current) => ({
        ...current,
        error: createRecognitionErrorMessage(event.error),
        isListening: false,
      }));
    };

    recognition.onend = () => {
      isListeningRef.current = false;
      clearPartialCommitTimer();

      setVoiceState((current) => ({
        ...current,
        interimTranscript: '',
        isListening: false,
      }));

      clearRestartTimer();

      if (!liveModeRef.current || isSpeakingRef.current || pauseForSpeechRef.current) {
        stopAudioMonitor();
        return;
      }

      restartTimerRef.current = window.setTimeout(() => {
        startListening();
      }, 220);
    };

    recognitionRef.current = recognition;
    setVoiceState((current) => ({
      ...current,
      isSupported: true,
    }));

    return () => {
      clearRestartTimer();
      clearPartialCommitTimer();
      stopAudioMonitor();
      recognition.stop();
      recognitionRef.current = null;
    };
  }, []);

  function startListening() {
    if (!recognitionRef.current) {
      setVoiceState((current) => ({
        ...current,
        error: 'Voice search is not supported in this browser.',
      }));
      return;
    }

    clearRestartTimer();
    clearPartialCommitTimer();
    pauseForSpeechRef.current = false;
    void ensureAudioMonitor();

    try {
      recognitionRef.current.lang = recognitionLanguageRef.current;
      recognitionRef.current.start();
    } catch (error) {
      setVoiceState((current) => ({
        ...current,
        error: current.isListening
          ? current.error
          : 'Voice capture could not start. Try again.',
      }));
    }
  }

  function stopListening() {
    liveModeRef.current = false;
    pauseForSpeechRef.current = false;
    clearRestartTimer();
    clearPartialCommitTimer();
    recognitionRef.current?.stop();
    stopAudioMonitor();

    setVoiceState((current) => ({
      ...current,
      audioLevel: 0,
      isLiveMode: false,
    }));
  }

  function speakText(text, options = {}) {
    if (typeof window === 'undefined' || !window.speechSynthesis) {
      return false;
    }

    const spokenText = compactSpeech(text);

    if (!spokenText) {
      return false;
    }

    const inferredStyle = inferSpeechStyle(spokenText);

    clearRestartTimer();
    clearPartialCommitTimer();
    window.speechSynthesis.cancel();

    if (isListeningRef.current) {
      pauseForSpeechRef.current = true;
      recognitionRef.current?.stop();
    }

    const utterance = new SpeechSynthesisUtterance(spokenText);
    utterance.voice = voiceRef.current;
    utterance.lang = voiceRef.current?.lang ?? recognitionLanguageRef.current;
    utterance.pitch = options.pitch ?? inferredStyle.pitch;
    utterance.rate = options.rate ?? inferredStyle.rate;
    utterance.volume = options.volume ?? inferredStyle.volume;

    utterance.onstart = () => {
      isSpeakingRef.current = true;
      setVoiceState((current) => ({
        ...current,
        isSpeaking: true,
      }));
    };

    const finishSpeech = () => {
      isSpeakingRef.current = false;
      pauseForSpeechRef.current = false;
      setVoiceState((current) => ({
        ...current,
        isSpeaking: false,
      }));

      if (liveModeRef.current) {
        restartTimerRef.current = window.setTimeout(() => {
          startListening();
        }, 180);
      }
    };

    utterance.onend = finishSpeech;
    utterance.onerror = finishSpeech;

    window.speechSynthesis.speak(utterance);
    return true;
  }

  function stopSpeaking() {
    if (typeof window === 'undefined' || !window.speechSynthesis) {
      return;
    }

    window.speechSynthesis.cancel();
    isSpeakingRef.current = false;
    pauseForSpeechRef.current = false;

    setVoiceState((current) => ({
      ...current,
      isSpeaking: false,
    }));

    if (liveModeRef.current && !isListeningRef.current) {
      restartTimerRef.current = window.setTimeout(() => {
        startListening();
      }, 180);
    }
  }

  function enableLiveMode() {
    liveModeRef.current = true;
    setVoiceState((current) => ({
      ...current,
      error: null,
      isLiveMode: true,
    }));
    startListening();
  }

  function disableLiveMode() {
    liveModeRef.current = false;
    clearRestartTimer();
    clearPartialCommitTimer();
    recognitionRef.current?.stop();
    stopSpeaking();
    stopAudioMonitor();

    setVoiceState((current) => ({
      ...current,
      audioLevel: 0,
      interimTranscript: '',
      isLiveMode: false,
      isListening: false,
      isSpeaking: false,
    }));
  }

  function clearVoiceError() {
    setVoiceState((current) => ({
      ...current,
      error: null,
    }));
  }

  function setLanguage(languageTag) {
    const detected = detectLanguageFromText(languageTag);
    recognitionLanguageRef.current = languageTag;
    autoLanguageRef.current = false;

    if (recognitionRef.current) {
      recognitionRef.current.lang = languageTag;
    }

    setVoiceState((current) => ({
      ...current,
      autoLanguage: false,
      languageLabel: detected.label,
      languageTag,
    }));
  }

  function setAutoLanguage(enabled) {
    autoLanguageRef.current = enabled;
    setVoiceState((current) => ({
      ...current,
      autoLanguage: enabled,
    }));
  }

  function setVoiceByName(name) {
    if (typeof window === 'undefined' || !window.speechSynthesis) return false;
    const allVoices = window.speechSynthesis.getVoices();
    const matched = allVoices.find(v => v.name === name);
    if (matched) {
      voiceRef.current = matched;
      setVoiceState((current) => ({
        ...current,
        voiceName: matched.name,
      }));
      return true;
    }
    return false;
  }

  return {
    ...voiceState,
    clearVoiceError,
    disableLiveMode,
    enableLiveMode,
    setAutoLanguage,
    setLanguage,
    speakText,
    startListening,
    stopListening,
    stopSpeaking,
    setVoiceByName,
  };
}
