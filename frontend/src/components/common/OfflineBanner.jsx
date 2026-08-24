import React from 'react';
import { useConnectivity } from '../../contexts/ConnectivityContext';

export const OfflineBanner = () => {
  const { isOnline, pendingCount } = useConnectivity();

  if (isOnline && pendingCount === 0) return null;

  return (
    <div
      style={{
        width: '100%',
        padding: '6px 16px',
        textAlign: 'center',
        fontSize: '13px',
        fontWeight: 500,
        color: '#fff',
        background: isOnline ? '#f59e0b' : '#ef4444',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '8px'
      }}
    >
      <span className="material-icons-outlined" style={{ fontSize: '18px' }}>
        {isOnline ? 'sync' : 'wifi_off'}
      </span>
      <span>
        {isOnline
          ? `Modo en linea - ${pendingCount} operacion(es) pendiente(s) por sincronizar`
          : 'Modo sin conexion - Las ventas se guardan localmente y se sincronizaran al reconectar'}
      </span>
    </div>
  );
};
