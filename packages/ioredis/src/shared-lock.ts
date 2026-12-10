import type { LockLostCallback } from 'redis-semaphore';
import type { SharedLock } from './types.js';

// redis-semaphore exports no Lock type, and from 6.0 its exports map blocks the deep import of
// lib/Lock.js. LockLostCallback carries the Lock type as its `this`.
type Lock = ThisParameterType<LockLostCallback>;

/**
 * Wraps a lock so that holders in the same process share it: the first acquire takes the
 * lock in Redis, the others only count, and the last release gives it back. The wrapper
 * reads every other property from the lock it wraps.
 */
export function sharedLock(lock: Lock): SharedLock {
  let refCount = 0;
  const _sharedLock = {
    get refCount(): number {
      return refCount;
    },

    async acquire(this: SharedLock, callback?: () => any): Promise<any> {
      if (callback) {
        await this.acquire();
        try {
          return await callback();
        } finally {
          await this.release();
        }
      }
      if (refCount > 0) {
        refCount++;
        return;
      }
      refCount = 1;
      try {
        await lock.acquire();
      } catch (e) {
        refCount = 0;
        throw e;
      }
    },

    async tryAcquire(this: SharedLock, callback?: () => any): Promise<boolean> {
      if (callback) {
        if (!(await this.tryAcquire())) return false;
        try {
          return await callback();
        } finally {
          await this.release();
        }
      }
      if (refCount > 0) {
        refCount++;
        return true;
      }
      refCount = 1;
      try {
        if (await lock.tryAcquire()) return true;
      } catch (e) {
        refCount = 0;
        throw e;
      }
      refCount = 0;
      return false;
    },

    async release(force?: boolean): Promise<void> {
      if (refCount <= 0) return;
      if (force || refCount === 1) {
        refCount = 0;
        try {
          await lock.release();
        } catch {
          // redis-semaphore stops refreshing the lock before it releases it, so the key
          // expires after lockTimeout even when the release fails
        }
        return;
      }
      refCount--;
    },
  } as SharedLock;

  Object.setPrototypeOf(_sharedLock, lock);
  return _sharedLock;
}
