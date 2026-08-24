import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '../supabase';
import { config } from '../config';
import { setConnectivityState } from '../services/apiRouter';

const ConnectivityContext = createContext();

export const useConnectivity = () => {
  const context = useContext(ConnectivityContext);
  if (!context) {
    throw new Error('useConnectivity debe usarse dentro de un ConnectivityProvider');
  }
  return context;
};

const PING_INTERVAL = 10000; // 10 segundos
const FAST_PING_INTERVAL = 3000; // 3 segundos cuando esta offline

export const ConnectivityProvider = ({ children }) => {
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [isSyncing, setIsSyncing] = useState(false);
  const [pendingCount, setPendingCount] = useState(0);
  const [lastSyncTime, setLastSyncTime] = useState(null);
  const [syncError, setSyncError] = useState(null);
  const [lastOnlineTime, setLastOnlineTime] = useState(null);

  const pingRef = useRef(null);
  const wasOnlineRef = useRef(navigator.onLine);

  const checkConnectivity = useCallback(async () => {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5000);

      const backendUrl = config.api.baseUrl.replace(/\/+$/, '');
      const response = await fetch(`${backendUrl}/api/health`, {
        signal: controller.signal,
        cache: 'no-store'
      });
      clearTimeout(timeoutId);

      const online = response.ok;
      if (online !== wasOnlineRef.current) {
        wasOnlineRef.current = online;
        if (online) {
          setLastOnlineTime(new Date().toISOString());
          setSyncError(null);
        }
      }
      setIsOnline(online);
      setConnectivityState(online);

      if (online) {
        try {
          await supabase.auth.getSession();
        } catch { /* ignorar error si Supabase no responde */ }
      }
    } catch {
      if (wasOnlineRef.current) {
        wasOnlineRef.current = false;
      }
      setIsOnline(false);
      setConnectivityState(false);
    }
  }, []);

  const fetchQueueStats = useCallback(async () => {
    try {
      const backendUrl = config.api.baseUrl.replace(/\/+$/, '');
      const response = await fetch(`${backendUrl}/api/offline/queue/stats`);
      if (response.ok) {
        const stats = await response.json();
        setPendingCount(stats.pending || 0);
      }
    } catch {
      // No hay backend disponible, no se puede obtener stats
    }
  }, []);

  useEffect(() => {
    checkConnectivity();
    fetchQueueStats();

    const interval = setInterval(() => {
      checkConnectivity();
      fetchQueueStats();
    }, isOnline ? PING_INTERVAL : FAST_PING_INTERVAL);

    const handleOnline = () => {
      checkConnectivity();
    };
    const handleOffline = () => {
      setIsOnline(false);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      clearInterval(interval);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [isOnline, checkConnectivity, fetchQueueStats]);

  const value = {
    isOnline,
    isSyncing,
    setIsSyncing,
    pendingCount,
    setPendingCount,
    lastSyncTime,
    setLastSyncTime,
    syncError,
    setSyncError,
    lastOnlineTime,
    refreshStatus: checkConnectivity,
    refreshQueueStats: fetchQueueStats
  };

  return (
    <ConnectivityContext.Provider value={value}>
      {children}
    </ConnectivityContext.Provider>
  );
};
