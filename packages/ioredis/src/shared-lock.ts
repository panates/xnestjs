import type { LockLostCallback } from 'redis-semaphore';
import type { SharedLock } from './types.js';

// redis-semaphore exports no Lock type, and from 6.0 its exports map blocks the deep import of
// lib/Lock.js. LockLostCallback carries the Lock type as its `this`.
type Lock = ThisParameterType<LockLostCallback>;

/**
 * Wraps a lock so that holders in the same process share it: the first acquire takes the
 * lock in Redis, the others only count, and the last release gives it back. Callers that
 * come while the first one still waits for Redis wait for the same call and get its result:
 * they all hold the lock, or all get `false` or the same error. The wrapper reads every
 * other property from the lock it wraps.
 */
export function sharedLock(lock: Lock): SharedLock {
  let refCount = 0;
  // The call to the wrapped lock that is still waiting for Redis, if any. Callers
  // that come meanwhile wait for the same call and share its result.
  let pending: { promise: Promise<boolean>; waiters: number } | undefined;

  // Takes one hold. Resolves to false when tryAcquire of the wrapped lock found
  // the lock taken.
  const take = async (useTry: boolean): Promise<boolean> => {
    if (refCount > 0) {
      refCount++;
      return true;
    }
    if (!pending) {
      const call = { waiters: 0 } as {
        promise: Promise<boolean>;
        waiters: number;
      };
      call.promise = (async () => {
        let ok: boolean;
        try {
          ok = useTry
            ? await lock.tryAcquire()
            : await lock.acquire().then(() => true);
        } finally {
          pending = undefined;
        }
        // Counts every waiter in the same tick that clears `pending`, so a
        // caller that comes next sees the lock held and does not acquire again.
        if (ok) refCount += call.waiters;
        return ok;
      })();
      pending = call;
    }
    pending.waiters++;
    return pending.promise;
  };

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
      // A tryAcquire that this call joined may find the lock taken: then wait
      // for the lock with acquire.
      while (!(await take(false))) {
        /* empty */
      }
    },

    async tryAcquire(this: SharedLock, callback?: () => any): Promise<any> {
      if (callback) {
        if (!(await this.tryAcquire())) return false;
        try {
          return await callback();
        } finally {
          await this.release();
        }
      }
      return take(true);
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
