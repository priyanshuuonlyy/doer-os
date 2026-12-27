import { useEffect, useState } from 'react';

const defaultIntent = {
  theme: {
    accent: '#7cf3d7',
    glow: '#93d9ff',
    mode: 'dark',
  },
  layout: {
    spotlightPage: 'chat',
    showWidgetDeck: true,
  },
  motion: {
    dnaSpeed: 1,
    tabSpin: false,
  },
  copy: {
    heroTitle: '',
    heroKicker: '',
  },
};

export function useUiIntent() {
  const [intent, setIntent] = useState(defaultIntent);
  const [enabled, setEnabled] = useState(true);

  useEffect(() => {
    const saved = window.localStorage.getItem('doer-ui-intent');
    const savedEnabled = window.localStorage.getItem('doer-ui-intent-enabled');
    if (saved) {
      try {
        setIntent(JSON.parse(saved));
      } catch {
        setIntent(defaultIntent);
      }
    }
    if (savedEnabled) {
      setEnabled(savedEnabled === 'true');
    }
  }, []);

  useEffect(() => {
    window.localStorage.setItem('doer-ui-intent', JSON.stringify(intent));
  }, [intent]);

  useEffect(() => {
    window.localStorage.setItem('doer-ui-intent-enabled', String(enabled));
  }, [enabled]);

  function applyMockIntent(queryText = '') {
    // Lightweight mock that reacts to the current search query
    const accent =
      queryText.length > 12 ? '#ffb37d' : queryText.length > 4 ? '#7cf3d7' : '#93d9ff';
    const heroTitle = queryText ? `Live research on “${queryText}”` : '';
    const heroKicker = queryText ? 'Live AI styling' : '';
    const tabSpin = queryText.length % 2 === 0;

    const next = {
      ...intent,
      theme: { ...intent.theme, accent },
      motion: { ...intent.motion, tabSpin },
      copy: { heroTitle, heroKicker },
    };
    setIntent(next);
  }

  function resetIntent() {
    setIntent(defaultIntent);
  }

  return {
    intent,
    enabled,
    setEnabled,
    applyMockIntent,
    resetIntent,
  };
}
