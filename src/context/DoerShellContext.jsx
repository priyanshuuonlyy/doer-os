import React, { createContext, useContext, useState, useEffect } from 'react';
import { useNetworkMonitor } from '../hooks/useNetworkMonitor.js';
import { localCache } from '../services/localCache.js';

const DoerShellContext = createContext(undefined);

export const DoerShellProvider = ({ children }) => {
  const [activeTab, setActiveTab] = useState('CHAT');
  const [sidebarVisible, setSidebarVisible] = useState(true);
  const [currentTrack, setCurrentTrack] = useState(null);
  const [isListening, setIsListening] = useState(false);
  
  const { isOnline } = useNetworkMonitor();
  const [networkOffline, setNetworkOffline] = useState(!isOnline);

  // Keep state in sync with network monitor, while allowing manual toggles
  useEffect(() => {
    setNetworkOffline(!isOnline);
  }, [isOnline]);

  /**
   * Synchronize pending offline chat logs to the server.
   */
  const syncPendingLogs = async () => {
    try {
      const pending = await localCache.getPendingLogs();
      if (!pending || pending.length === 0) return;

      console.log(`[DoerShellContext] Synchronizing ${pending.length} pending offline logs...`);

      for (const log of pending) {
        const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL ?? '').trim();
        if (apiBaseUrl) {
          try {
            const response = await fetch(`${apiBaseUrl}/api/assistant/sync`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(log)
            });
            if (!response.ok) throw new Error(`Status ${response.status}`);
          } catch (err) {
            console.warn(`[DoerShellContext] Backend sync failed for log ${log.id}, keeping pending:`, err.message);
            continue; // Keep pending status
          }
        }
        // Mark as synced locally
        await localCache.updateLogStatus(log.id, 'synced');
      }

      console.log('[DoerShellContext] Offline sync completed.');
    } catch (err) {
      console.error('[DoerShellContext] Sync failed:', err);
    }
  };

  // Sync automatically when the network goes back online
  useEffect(() => {
    if (!networkOffline) {
      syncPendingLogs();
    }
  }, [networkOffline]);

  const toggleNetworkOffline = () => {
    setNetworkOffline(prev => !prev);
  };

  /**
   * Action Router: Map incoming agent actions directly to React UI states
   */
  const triggerSystemEvent = (payload) => {
    if (!payload || !payload.intent) return;

    console.log('[DoerShellContext] Executing UI action intent:', payload.intent);
    switch (payload.intent) {
      case 'OPEN_PAGE':
        if (payload.target) {
          // Normalize targets (e.g. SETTINGS, RESEARCH, MEDIA)
          setActiveTab(payload.target.toUpperCase());
        }
        break;

      case 'TOGGLE_SIDEBAR':
        if (payload.action === 'HIDE') setSidebarVisible(false);
        else if (payload.action === 'SHOW') setSidebarVisible(true);
        else setSidebarVisible(prev => !prev);
        break;

      case 'MEDIA_CONTROL':
        if (payload.action === 'PAUSE' && currentTrack) {
          setCurrentTrack(prev => prev ? { ...prev, isPlaying: false } : null);
        } else if (payload.action === 'PLAY' && currentTrack) {
          setCurrentTrack(prev => prev ? { ...prev, isPlaying: true } : null);
        }
        break;

      default:
        console.warn('Unhandled system event intent:', payload.intent);
    }
  };

  return (
    <DoerShellContext.Provider value={{
      activeTab,
      setActiveTab,
      sidebarVisible,
      setSidebarVisible,
      currentTrack,
      setCurrentTrack,
      isListening,
      setIsListening,
      networkOffline,
      setNetworkOffline,
      toggleNetworkOffline,
      syncPendingLogs,
      triggerSystemEvent
    }}>
      {children}
    </DoerShellContext.Provider>
  );
};

export const useDoerShell = () => {
  const context = useContext(DoerShellContext);
  if (context === undefined) {
    throw new Error('useDoerShell must be used inside a DoerShellProvider');
  }
  return context;
};

export default DoerShellContext;

