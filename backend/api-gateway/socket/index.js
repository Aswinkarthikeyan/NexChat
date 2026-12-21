import { Server } from 'socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import cookie from 'cookie';
import { env } from '../../shared/configuration/env.js';
import { SOCKET_EVENTS } from '../../shared/configuration/constants.js';
import { verifyAuthToken } from '../../shared/middleware/auth.js';
import { isValidObjectId } from '../../shared/utilities/sanitize.js';
import { conversationClient } from '../../shared/utilities/httpClient.js';
import { createLogger } from '../../shared/utilities/logger.js';
import {
  handleUserConnected,
  handleUserDisconnected,
  HEARTBEAT_INTERVAL_MS,
} from './presence.js';
import { convRoom, registerSocketHandlers, userRoom } from './handlers.js';

const log = createLogger('socket-io');

const extractSocketToken = (socket) => {
  const cookieHeader = socket.handshake.headers?.cookie;
  if (cookieHeader) {
    const parsed = cookie.parse(cookieHeader);
    if (parsed[env.cookieName]) {
      return parsed[env.cookieName];
    }
  }
  const authToken = socket.handshake.auth?.token;
  if (typeof authToken === 'string' && authToken.trim()) {
    return authToken.trim();
  }
  const authHeader = socket.handshake.headers?.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return null;
};

export const initializeSocketIO = (httpServer, redisContext) => {
  const io = new Server(httpServer, {
    cors: {
      origin: env.clientOrigins,
      credentials: true,
      methods: ['GET', 'POST'],
    },
    pingInterval: 20000,
    pingTimeout: 25000,
    maxHttpBufferSize: 1e6,
  });

  // Attach Redis Adapter for multi-instance horizontal scaling when Redis is active
  if (redisContext.mode === 'redis' && redisContext.pubClient && redisContext.subClient) {
    io.adapter(createAdapter(redisContext.pubClient, redisContext.subClient));
    log.info('Socket.IO Redis Adapter attached (distributed mode enabled)');
  } else {
    log.warn('Socket.IO running with default in-memory adapter (single-instance dev fallback)');
  }

  // Track ephemeral typing timers keyed by `${conversationId}:${userId}`
  const typingTracker = new Map();

  // Authenticate every socket handshake via JWT
  io.use((socket, next) => {
    const token = extractSocketToken(socket);
    if (!token) {
      return next(new Error('Authentication required'));
    }

    try {
      const decoded = verifyAuthToken(token);
      if (!decoded?.sub || !isValidObjectId(decoded.sub)) {
        return next(new Error('Invalid authentication token'));
      }
      socket.user = {
        id: decoded.sub,
        email: decoded.email || '',
        name: decoded.name || 'User',
      };
      return next();
    } catch {
      return next(new Error('Authentication failed or token expired'));
    }
  });

  io.on(SOCKET_EVENTS.CONNECTION, (socket) => {
    const userId = socket.user.id;
    log.debug(`Socket connected: ${socket.id} (user=${userId})`);

    // Register ALL event handlers SYNCHRONOUSLY before any awaits so early client events
    // emitted immediately after 'connect' are never missed (prevents ack race conditions).
    registerSocketHandlers({ io, socket, typingTracker });

    // Refresh Redis presence TTL periodically while connected
    const heartbeat = setInterval(() => {
      redisContext.presence.refreshConnection(userId, socket.id).catch(() => {});
    }, HEARTBEAT_INTERVAL_MS);

    socket.on(SOCKET_EVENTS.DISCONNECT, async (reason) => {
      clearInterval(heartbeat);
      log.debug(`Socket disconnected: ${socket.id} (user=${userId}, reason=${reason})`);
      try {
        await handleUserDisconnected({
          io,
          presence: redisContext.presence,
          userId,
          socketId: socket.id,
        });
      } catch (err) {
        log.error(`Presence disconnect error for ${userId}: ${err.message}`);
      }
    });

    // Perform async room pre-join & presence registration in background
    (async () => {
      // Join personal user room for targeted notifications across all tabs/devices
      await socket.join(userRoom(userId));

      // Automatically join all authorized conversation rooms for this user
      try {
        const res = await conversationClient.get(`/internal/conversations/user/${userId}/ids`);
        const convIds = res.data?.data?.conversationIds || [];
        await Promise.all(convIds.map((id) => socket.join(convRoom(id))));
      } catch (err) {
        log.warn(`Could not pre-join conversation rooms for ${userId}: ${err.message}`);
      }

      // Track multi-tab presence in Redis
      try {
        await handleUserConnected({
          io,
          presence: redisContext.presence,
          userId,
          socketId: socket.id,
        });
      } catch (err) {
        log.error(`Presence connect error for ${userId}: ${err.message}`);
      }
    })().catch((err) => {
      log.error(`Post-connect init error for ${userId}: ${err.message}`);
    });
  });

  return io;
};
