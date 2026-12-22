import Redis from 'ioredis';
import { env } from './env.js';
import { createLogger } from '../utilities/logger.js';

const log = createLogger('redis');

const ONLINE_USERS_KEY = 'howdy:presence:online';
const userSocketsKey = (userId) => `howdy:presence:user:${userId}:sockets`;
const socketUserKey = (socketId) => `howdy:presence:socket:${socketId}`;

/**
 * In-memory fallback used ONLY when Redis server is unreachable AND
 * ALLOW_REDIS_FALLBACK=true in development. Logs a clear warning.
 */
class MemoryPresenceStore {
  constructor() {
    this.mode = 'memory-fallback';
    this.userSockets = new Map(); // userId -> Map<socketId, expiresAt>
    this.socketToUser = new Map(); // socketId -> { userId, expiresAt }
  }

  _pruneUser(userId) {
    const now = Date.now();
    const map = this.userSockets.get(userId);
    if (!map) return 0;
    for (const [sid, exp] of map.entries()) {
      if (exp <= now) {
        map.delete(sid);
        this.socketToUser.delete(sid);
      }
    }
    if (map.size === 0) {
      this.userSockets.delete(userId);
      return 0;
    }
    return map.size;
  }

  async addConnection(userId, socketId) {
    const uid = String(userId);
    const exp = Date.now() + env.presenceTtlSeconds * 1000;
    if (!this.userSockets.has(uid)) {
      this.userSockets.set(uid, new Map());
    }
    this.userSockets.get(uid).set(socketId, exp);
    this.socketToUser.set(socketId, { userId: uid, expiresAt: exp });
    const count = this._pruneUser(uid);
    return { activeConnections: count, becameOnline: count === 1 };
  }

  async refreshConnection(userId, socketId) {
    const uid = String(userId);
    const exp = Date.now() + env.presenceTtlSeconds * 1000;
    if (!this.userSockets.has(uid)) {
      this.userSockets.set(uid, new Map());
    }
    this.userSockets.get(uid).set(socketId, exp);
    this.socketToUser.set(socketId, { userId: uid, expiresAt: exp });
  }

  async removeConnection(userId, socketId) {
    const uid = String(userId);
    const map = this.userSockets.get(uid);
    if (map) {
      map.delete(socketId);
    }
    this.socketToUser.delete(socketId);
    const remaining = this._pruneUser(uid);
    return { activeConnections: remaining, becameOffline: remaining === 0 };
  }

  async isUserOnline(userId) {
    return this._pruneUser(String(userId)) > 0;
  }

  async getOnlineMap(userIds = []) {
    const map = {};
    for (const id of userIds) {
      const uid = String(id);
      map[uid] = this._pruneUser(uid) > 0;
    }
    return map;
  }

  async getAllOnlineUserIds() {
    const ids = [];
    for (const uid of [...this.userSockets.keys()]) {
      if (this._pruneUser(uid) > 0) ids.push(uid);
    }
    return ids;
  }

  async ping() {
    return 'MEMORY_FALLBACK';
  }

  async quit() { }
}

class RedisPresenceStore {
  constructor(client) {
    this.mode = 'redis';
    this.client = client;
  }

  async addConnection(userId, socketId) {
    const uid = String(userId);
    const uKey = userSocketsKey(uid);
    const sKey = socketUserKey(socketId);
    const ttl = env.presenceTtlSeconds;

    await this.client
      .multi()
      .sadd(uKey, socketId)
      .expire(uKey, ttl)
      .set(sKey, uid, 'EX', ttl)
      .sadd(ONLINE_USERS_KEY, uid)
      .exec();

    const activeConnections = await this.client.scard(uKey);
    return { activeConnections, becameOnline: activeConnections === 1 };
  }

  async refreshConnection(userId, socketId) {
    const uid = String(userId);
    const uKey = userSocketsKey(uid);
    const sKey = socketUserKey(socketId);
    const ttl = env.presenceTtlSeconds;

    await this.client
      .multi()
      .sadd(uKey, socketId)
      .expire(uKey, ttl)
      .set(sKey, uid, 'EX', ttl)
      .sadd(ONLINE_USERS_KEY, uid)
      .exec();
  }

  async removeConnection(userId, socketId) {
    const uid = String(userId);
    const uKey = userSocketsKey(uid);
    const sKey = socketUserKey(socketId);

    await this.client.multi().srem(uKey, socketId).del(sKey).exec();

    // Clean up stale sockets whose TTL keys have expired
    const sockets = await this.client.smembers(uKey);
    let alive = 0;
    if (sockets.length > 0) {
      const checks = await this.client.mget(sockets.map((sid) => socketUserKey(sid)));
      const stale = [];
      checks.forEach((val, idx) => {
        if (val) alive += 1;
        else stale.push(sockets[idx]);
      });
      if (stale.length > 0) {
        await this.client.srem(uKey, ...stale);
      }
    }

    if (alive === 0) {
      await this.client.multi().del(uKey).srem(ONLINE_USERS_KEY, uid).exec();
    }

    return { activeConnections: alive, becameOffline: alive === 0 };
  }

  async isUserOnline(userId) {
    const uid = String(userId);
    const count = await this.client.scard(userSocketsKey(uid));
    if (count === 0) {
      await this.client.srem(ONLINE_USERS_KEY, uid);
      return false;
    }
    return true;
  }

  async getOnlineMap(userIds = []) {
    const unique = [...new Set(userIds.map((id) => String(id)).filter(Boolean))];
    if (unique.length === 0) return {};

    const pipeline = this.client.pipeline();
    unique.forEach((uid) => pipeline.scard(userSocketsKey(uid)));
    const results = await pipeline.exec();

    const map = {};
    unique.forEach((uid, idx) => {
      const [err, count] = results[idx] || [null, 0];
      map[uid] = !err && Number(count) > 0;
    });
    return map;
  }

  async getAllOnlineUserIds() {
    const members = await this.client.smembers(ONLINE_USERS_KEY);
    if (members.length === 0) return [];
    const map = await this.getOnlineMap(members);
    const active = [];
    const stale = [];
    for (const uid of members) {
      if (map[uid]) active.push(uid);
      else stale.push(uid);
    }
    if (stale.length > 0) {
      await this.client.srem(ONLINE_USERS_KEY, ...stale);
    }
    return active;
  }

  async ping() {
    return this.client.ping();
  }

  async quit() {
    await this.client.quit();
  }
}

const createRedisClient = (label = 'client') =>
  new Redis(env.redisUrl, {
    lazyConnect: true,
    maxRetriesPerRequest: 2,
    enableOfflineQueue: false,
    retryStrategy: (times) => {
      if (times > 3) return null;
      return Math.min(times * 250, 1200);
    },
    tls: env.redisUrl.startsWith('rediss://') ? {} : undefined,
  }).on('error', (err) => {
    log.warn(`Redis (${label}) error: ${err.message}`);
  });

/**
 * Attempts to connect to Redis. Returns:
 *   { mode: 'redis', client, pubClient, subClient, presence }
 * Or, if Redis is unavailable and ALLOW_REDIS_FALLBACK=true (dev only):
 *   { mode: 'memory-fallback', client: null, pubClient: null, subClient: null, presence }
 */
export const createRedisContext = async ({ withPubSub = false, serviceName = 'service' } = {}) => {
  const sLog = createLogger(serviceName);
  let client;
  let pubClient = null;
  let subClient = null;

  try {
    client = createRedisClient(`${serviceName}:main`);
    await client.connect();
    await client.ping();

    if (withPubSub) {
      pubClient = createRedisClient(`${serviceName}:pub`);
      subClient = createRedisClient(`${serviceName}:sub`);
      await Promise.all([pubClient.connect(), subClient.connect()]);
      sLog.info('Redis connected with Pub/Sub clients ready for Socket.IO Adapter');
    } else {
      sLog.info('Redis connected successfully');
    }

    return {
      mode: 'redis',
      client,
      pubClient,
      subClient,
      presence: new RedisPresenceStore(client),
    };
  } catch (err) {
    for (const c of [client, pubClient, subClient]) {
      try {
        c?.disconnect();
      } catch {
        // ignore disconnect cleanup errors
      }
    }

    if (env.allowRedisFallback) {
      sLog.warn(
        `Redis unavailable at ${env.redisUrl} (${err.message}). Using IN-MEMORY fallback because ALLOW_REDIS_FALLBACK=true (development only). Start Redis for distributed adapter & presence.`
      );
      return {
        mode: 'memory-fallback',
        client: null,
        pubClient: null,
        subClient: null,
        presence: new MemoryPresenceStore(),
      };
    }

    throw new Error(`Redis connection failed at ${env.redisUrl}: ${err.message}`);
  }
};
