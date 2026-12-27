import Redis from 'ioredis';
import { env } from './env.js';

let redis = null;
let isRedisConnected = false;

if (env.redisUrl) {
  try {
    redis = new Redis(env.redisUrl, {
      maxRetriesPerRequest: 1,
      connectTimeout: 2000,
    });

    redis.on('connect', () => {
      console.log('Redis connected successfully.');
      isRedisConnected = true;
    });

    redis.on('error', (err) => {
      console.warn('Redis connection failed. Falling back to in-memory cache layer.', err.message);
      isRedisConnected = false;
    });
  } catch (err) {
    console.warn('Redis client creation failed:', err.message);
  }
}

export { redis, isRedisConnected };
