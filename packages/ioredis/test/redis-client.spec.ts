import { expect } from 'expect';
import { Redis } from 'ioredis';
import { RedisClient } from '../src/index.js';
import type { SharedLock } from '../src/types.js';

/**
 * Replaces acquire and release of the redis-semaphore lock under a SharedLock,
 * so that holding it needs no Redis server.
 */
function stubRedis(shared: SharedLock) {
  const inner = Object.getPrototypeOf(shared);
  inner.acquire = async () => undefined;
  inner.tryAcquire = async () => true;
  inner.release = async () => undefined;
  return shared;
}

describe('RedisClient', () => {
  let redis: Redis;
  let client: RedisClient;

  beforeEach(() => {
    redis = new Redis({ lazyConnect: true });
    client = new RedisClient({ standalone: redis });
  });

  afterEach(() => redis.disconnect());

  it('needs a cluster or a standalone connection', () => {
    expect(() => new RedisClient({})).toThrow(
      'One of "cluster" or "standalone" must be set',
    );
  });

  it('exposes the standalone connection', () => {
    expect(client.isCluster).toStrictEqual(false);
    expect(client.redis).toBe(redis);
  });

  it('builds a new mutex while none is held', () => {
    const lock1 = client.obtainMutex('key');
    expect(lock1.refCount).toStrictEqual(0);
    expect(client.obtainMutex('key')).not.toBe(lock1);
  });

  it('returns the held mutex for the same key', async () => {
    const lock = stubRedis(client.obtainMutex('key'));
    await lock.acquire();
    expect(client.obtainMutex('key')).toBe(lock);
    expect(client.obtainMutex('other-key')).not.toBe(lock);
  });

  it('builds a new mutex after the held one is released', async () => {
    const lock = stubRedis(client.obtainMutex('key'));
    await lock.acquire();
    await lock.release();
    expect(client.obtainMutex('key')).not.toBe(lock);
  });

  it('returns the held semaphore for the same key', async () => {
    const lock = stubRedis(client.obtainSemaphore('key', 3));
    await lock.acquire();
    expect(client.obtainSemaphore('key', 3)).toBe(lock);
  });

  it('builds a multi-semaphore that takes the given permits', () => {
    const inner = Object.getPrototypeOf(
      client.obtainMultiSemaphore('key', 5, 2),
    );
    expect(inner._kind).toStrictEqual('multi-semaphore');
    expect(inner._limit).toStrictEqual(5);
    expect(inner._permits).toStrictEqual(2);
  });

  it('takes one permit when no permits are given', () => {
    const lock = client.obtainMultiSemaphore('key', 5, { lockTimeout: 100 });
    const inner = Object.getPrototypeOf(lock);
    expect(inner._permits).toStrictEqual(1);
    expect(inner._acquireOptions.lockTimeout).toStrictEqual(100);
  });

  it('returns the held multi-semaphore for the same key', async () => {
    const lock = stubRedis(client.obtainMultiSemaphore('key', 5, 2));
    await lock.acquire();
    expect(client.obtainMultiSemaphore('key', 5, 2)).toBe(lock);
  });

  it('refuses a key that is held by another kind of lock', async () => {
    const lock = stubRedis(client.obtainMutex('key'));
    await lock.acquire();
    expect(() => client.obtainSemaphore('key', 3)).toThrow(
      'Lock "key" is already in use by a different kind of lock (mutex)',
    );
  });
});
