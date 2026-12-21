import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { Socket } from 'socket.io-client';
import { connectSocket, disconnectSocket } from '../socket/socketClient';
import { useAuth } from './AuthContext';

export type SocketStatus = 'disconnected' | 'connecting' | 'connected' | 'reconnecting';

interface SocketContextValue {
  socket: Socket | null;
  status: SocketStatus;
  onlineUserIds: Set<string>;
  lastSeenMap: Record<string, string>;
  isUserOnline: (userId?: string | null) => boolean;
  getLastSeen: (userId?: string | null, fallback?: string | null) => string | null;
}

const SocketContext = createContext<SocketContextValue | undefined>(undefined);

export const SocketProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const [socket, setSocket] = useState<Socket | null>(null);
  const [status, setStatus] = useState<SocketStatus>('disconnected');
  const [onlineUserIds, setOnlineUserIds] = useState<Set<string>>(new Set());
  const [lastSeenMap, setLastSeenMap] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!user) {
      disconnectSocket();
      setSocket(null);
      setStatus('disconnected');
      setOnlineUserIds(new Set());
      return;
    }

    setStatus('connecting');
    const s = connectSocket();
    setSocket(s);

    const onConnect = () => setStatus('connected');
    const onDisconnect = () => setStatus('reconnecting');
    const onConnectError = () => setStatus('reconnecting');

    const onPresenceSnapshot = ({ onlineUserIds: ids }: { onlineUserIds: string[] }) => {
      setOnlineUserIds(new Set(ids || []));
    };

    const onUserOnline = ({ userId }: { userId: string }) => {
      setOnlineUserIds((prev) => {
        const next = new Set(prev);
        next.add(userId);
        return next;
      });
    };

    const onUserOffline = ({ userId, lastSeen }: { userId: string; lastSeen?: string }) => {
      setOnlineUserIds((prev) => {
        const next = new Set(prev);
        next.delete(userId);
        return next;
      });
      if (lastSeen) {
        setLastSeenMap((prev) => ({ ...prev, [userId]: lastSeen }));
      }
    };

    s.on('connect', onConnect);
    s.on('disconnect', onDisconnect);
    s.on('connect_error', onConnectError);
    s.on('presence_snapshot', onPresenceSnapshot);
    s.on('user_online', onUserOnline);
    s.on('user_offline', onUserOffline);

    if (s.connected) setStatus('connected');

    return () => {
      s.off('connect', onConnect);
      s.off('disconnect', onDisconnect);
      s.off('connect_error', onConnectError);
      s.off('presence_snapshot', onPresenceSnapshot);
      s.off('user_online', onUserOnline);
      s.off('user_offline', onUserOffline);
    };
  }, [user?.id]);

  const isUserOnline = useCallback(
    (userId?: string | null) => {
      if (!userId) return false;
      if (userId === user?.id) return status === 'connected';
      return onlineUserIds.has(userId);
    },
    [onlineUserIds, status, user?.id]
  );

  const getLastSeen = useCallback(
    (userId?: string | null, fallback?: string | null) => {
      if (!userId) return fallback || null;
      return lastSeenMap[userId] || fallback || null;
    },
    [lastSeenMap]
  );

  return (
    <SocketContext.Provider
      value={{ socket, status, onlineUserIds, lastSeenMap, isUserOnline, getLastSeen }}
    >
      {children}
    </SocketContext.Provider>
  );
};

export const useSocket = () => {
  const ctx = useContext(SocketContext);
  if (!ctx) throw new Error('useSocket must be used within SocketProvider');
  return ctx;
};
