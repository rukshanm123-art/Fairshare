import { PrismaClient } from '@prisma/client';
import Redis from 'ioredis';

// ── Prisma singleton ──────────────────────────────────────────────────────────
const globalForPrisma = globalThis;

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['query', 'warn', 'error'] : ['error'],
  });

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}

// ── Redis client ──────────────────────────────────────────────────────────────
const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';

export const redis = new Redis(redisUrl, {
  maxRetriesPerRequest: 3,
  enableReadyCheck: true,
  retryStrategy(times) {
    if (times > 5) {
      console.error('[Redis] Max reconnection attempts reached. Giving up.');
      return null; // stop retrying
    }
    const delay = Math.min(times * 200, 2000);
    console.warn(`[Redis] Reconnecting in ${delay}ms (attempt ${times})…`);
    return delay;
  },
});

redis.on('connect', () => console.log('[Redis] Connected'));
redis.on('ready', () => console.log('[Redis] Ready'));
redis.on('error', (err) => console.error('[Redis] Error:', err.message));
redis.on('close', () => console.warn('[Redis] Connection closed'));
redis.on('reconnecting', () => console.warn('[Redis] Reconnecting…'));

// ── Graceful disconnect helpers ───────────────────────────────────────────────
export async function disconnectDb() {
  await prisma.$disconnect();
  redis.disconnect();
}
