import React from 'react';
import ReactDOM from 'react-dom/client';

import App from './App.jsx';
import './index.css';
import './doerDesignSystem.css';
import { app as firebaseApp } from './firebase.js';
import { BackgroundAudioProvider } from './components/BackgroundAudioProvider.jsx';

const appTree = (
  <React.StrictMode>
    <BackgroundAudioProvider>
      <App googleAuthEnabled={Boolean(firebaseApp)} />
    </BackgroundAudioProvider>
  </React.StrictMode>
);

ReactDOM.createRoot(document.getElementById('root')).render(appTree);
console.log('Firebase Connected:', Boolean(firebaseApp));
