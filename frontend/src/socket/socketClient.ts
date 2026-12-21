import { io, Socket } from 'socket.io-client';

import { API_BASE_URL } from '../utils/format';

// Socket.IO is served by the same API gateway, so default to the API URL.
const SOCKET_URL = (import.meta.env.VITE_SOCKET_URL as string) || API_BASE_URL || undefined;

let socketInstance: Socket | null = null;

export const getSocket = (): Socket | null => socketInstance;

export const connectSocket = (): Socket => {
  if (socketInstance) {
    if (!socketInstance.connected) {
      socketInstance.connect();
    }
    return socketInstance;
  }

  socketInstance = io(SOCKET_URL || window.location.origin, {
    withCredentials: true,
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 8000,
  });

  return socketInstance;
};

export const disconnectSocket = () => {
  if (socketInstance) {
    socketInstance.removeAllListeners();
    socketInstance.disconnect();
    socketInstance = null;
  }
};
