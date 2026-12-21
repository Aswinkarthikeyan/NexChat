import { userClient } from '../../shared/utilities/httpClient.js';
import { SOCKET_EVENTS } from '../../shared/configuration/constants.js';
import { createLogger } from '../../shared/utilities/logger.js';

const log = createLogger('socket-presence');

export const HEARTBEAT_INTERVAL_MS = 25000;

export const handleUserConnected = async ({ io, presence, userId, socketId }) => {
  const { activeConnections, becameOnline } = await presence.addConnection(userId, socketId);

  // Send the newly connected socket a snapshot of currently online users
  const onlineUserIds = await presence.getAllOnlineUserIds();
  io.to(socketId).emit(SOCKET_EVENTS.PRESENCE_SNAPSHOT, { onlineUserIds });

  if (becameOnline) {
    io.emit(SOCKET_EVENTS.USER_ONLINE, {
      userId,
      isOnline: true,
      timestamp: new Date().toISOString(),
    });
  }

  return { activeConnections, becameOnline };
};

export const handleUserDisconnected = async ({ io, presence, userId, socketId }) => {
  const { activeConnections, becameOffline } = await presence.removeConnection(userId, socketId);

  if (becameOffline) {
    const lastSeen = new Date().toISOString();
    try {
      await userClient.patch(`/internal/users/${userId}/last-seen`);
    } catch (err) {
      log.warn(`Failed to persist lastSeen for user ${userId}: ${err.message}`);
    }

    io.emit(SOCKET_EVENTS.USER_OFFLINE, {
      userId,
      isOnline: false,
      lastSeen,
    });
  }

  return { activeConnections, becameOffline };
};
