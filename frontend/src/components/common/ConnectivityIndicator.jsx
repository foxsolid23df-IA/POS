import React from 'react';
import { useConnectivity } from '../../contexts/ConnectivityContext';
import { syncService } from '../../services/syncService';

export const ConnectivityIndicator = () => {
  const { isOnline, isSyncing, pendingCount, lastSyncTime, syncError } = useConnectivity();

  const statusColor = isOnline ? (pendingCount > 0 ? '#f59e0b' : '#22c55e') : '#ef4444';
  const statusLabel = isOnline
    ? (isSyncing ? 'Sincronizando...' : (pendingCount > 0 ? 'En linea (pendientes)' : 'En linea'))
    : 'Sin conexion';
  const statusIcon = isOnline ? (isSyncing ? 'sync' : 'wifi') : 'wifi_off';

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '6px',
        padding: '4px 8px',
        borderRadius: '6px',
        fontSize: '12px',
        fontWeight: 500,
        background: isOnline ? '#f0fdf4' : '#fef2f2',
        color: isOnline ? '#16a34a' : '#dc2626',
        border: `1px solid ${isOnline ? '#bbf7d0' : '#fecaca'}`,
        cursor: 'default',
        whiteSpace: 'nowrap',
        userSelect: 'none'
      }}
      title={
        `Estado: ${statusLabel}\n` +
        `Pendientes: ${pendingCount}\n` +
        (lastSyncTime ? `Ultima sincronizacion: ${new Date(lastSyncTime).toLocaleString()}` : '') +
        (syncError ? `\nError: ${syncError}` : '')
      }
    >
      <span className="material-icons-outlined" style={{ fontSize: '16px', color: statusColor }}>
        {statusIcon}
      </span>
      <span>{statusLabel}</span>
      {pendingCount > 0 && (
        <span style={{
          background: statusColor,
          color: '#fff',
          borderRadius: '10px',
          padding: '0 6px',
          fontSize: '10px',
          fontWeight: 700,
          minWidth: '18px',
          textAlign: 'center',
          lineHeight: '18px'
        }}>
          {pendingCount}
        </span>
      )}
      {lastSyncTime && (
        <span style={{ fontSize: '10px', color: '#9ca3af' }}>
          {new Date(lastSyncTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
        </span>
      )}
    </div>
  );
};
