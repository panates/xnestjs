import { expect } from 'expect';
import { sharedLock } from '../src/shared-lock.js';

/** A stand-in for a redis-semaphore lock that counts the calls it gets. */
function createFakeLock(options?: { failAcquire?: boolean; free?: boolean }) {
  return {
    identifier: 'fake-lock',
    acquired: false,
    calls: { acquire: 0, tryAcquire: 0, release: 0 },
    get isAcquired() {
      return this.acquired;
    },
    async acquire() {
      this.calls.acquire++;
      if (options?.failAcquire) throw new Error('Acquire timeout');
      this.acquired = true;
    },
    async tryAcquire() {
      this.calls.tryAcquire++;
      if (options?.free === false) return false;
      this.acquired = true;
      return true;
    },
    async release() {
      this.calls.release++;
      this.acquired = false;
    },
  };
}

describe('sharedLock', () => {
  it('reads the properties of the wrapped lock', () => {
    const lock = createFakeLock();
    const shared = sharedLock(lock as any);
    expect(shared.identifier).toStrictEqual('fake-lock');
    expect(shared.refCount).toStrictEqual(0);
  });

  it('acquires the wrapped lock once and counts the holders', async () => {
    const lock = createFakeLock();
    const shared = sharedLock(lock as any);
    await shared.acquire();
    await shared.acquire();
    expect(shared.refCount).toStrictEqual(2);
    expect(lock.calls.acquire).toStrictEqual(1);
    expect(shared.isAcquired).toStrictEqual(true);
  });

  it('releases the wrapped lock when the last holder releases', async () => {
    const lock = createFakeLock();
    const shared = sharedLock(lock as any);
    await shared.acquire();
    await shared.acquire();
    await shared.release();
    expect(shared.refCount).toStrictEqual(1);
    expect(lock.calls.release).toStrictEqual(0);
    await shared.release();
    expect(shared.refCount).toStrictEqual(0);
    expect(lock.calls.release).toStrictEqual(1);
    await shared.release();
    expect(lock.calls.release).toStrictEqual(1);
  });

  it('releases the wrapped lock at once when forced', async () => {
    const lock = createFakeLock();
    const shared = sharedLock(lock as any);
    await shared.acquire();
    await shared.acquire();
    await shared.release(true);
    expect(shared.refCount).toStrictEqual(0);
    expect(lock.calls.release).toStrictEqual(1);
  });

  it('acquires again after a full release', async () => {
    const lock = createFakeLock();
    const shared = sharedLock(lock as any);
    await shared.acquire();
    await shared.release();
    await shared.acquire();
    expect(shared.refCount).toStrictEqual(1);
    expect(lock.calls.acquire).toStrictEqual(2);
  });

  it('holds nothing when acquiring the wrapped lock fails', async () => {
    const lock = createFakeLock({ failAcquire: true });
    const shared = sharedLock(lock as any);
    await expect(shared.acquire()).rejects.toThrow('Acquire timeout');
    expect(shared.refCount).toStrictEqual(0);
  });

  it('runs a callback while holding the lock', async () => {
    const lock = createFakeLock();
    const shared = sharedLock(lock as any);
    const result = await shared.acquire(async () => {
      expect(shared.refCount).toStrictEqual(1);
      return 42;
    });
    expect(result).toStrictEqual(42);
    expect(shared.refCount).toStrictEqual(0);
    expect(lock.calls.release).toStrictEqual(1);
  });

  it('tryAcquire counts holders and returns false when the lock is taken', async () => {
    const shared = sharedLock(createFakeLock() as any);
    expect(await shared.tryAcquire()).toStrictEqual(true);
    expect(await shared.tryAcquire()).toStrictEqual(true);
    expect(shared.refCount).toStrictEqual(2);

    const taken = sharedLock(createFakeLock({ free: false }) as any);
    expect(await taken.tryAcquire()).toStrictEqual(false);
    expect(taken.refCount).toStrictEqual(0);
  });
});
