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

/** A promise with its resolve and reject functions. */
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

/**
 * A stand-in for a redis-semaphore lock whose acquire and tryAcquire wait until
 * the test settles the promise of the call.
 */
function createDeferredLock() {
  const acquires: ReturnType<typeof deferred<void>>[] = [];
  const tryAcquires: ReturnType<typeof deferred<boolean>>[] = [];
  return {
    identifier: 'deferred-lock',
    acquires,
    tryAcquires,
    releases: 0,
    acquire() {
      const d = deferred<void>();
      acquires.push(d);
      return d.promise;
    },
    tryAcquire() {
      const d = deferred<boolean>();
      tryAcquires.push(d);
      return d.promise;
    },
    async release() {
      this.releases++;
    },
  };
}

/** Lets pending promise callbacks run. */
const flush = () => new Promise(resolve => setImmediate(resolve));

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

  it('tryAcquire with a callback runs it while holding the lock and releases after', async () => {
    const lock = createFakeLock();
    const shared = sharedLock(lock as any);
    const result = await shared.tryAcquire(async () => {
      expect(shared.refCount).toStrictEqual(1);
      return 'done';
    });
    expect(result).toStrictEqual('done');
    expect(shared.refCount).toStrictEqual(0);
    expect(lock.calls.release).toStrictEqual(1);
  });

  it('tryAcquire with a callback returns false without calling it when the lock is taken', async () => {
    const lock = createFakeLock({ free: false });
    const shared = sharedLock(lock as any);
    let called = false;
    const result = await shared.tryAcquire(() => {
      called = true;
    });
    expect(result).toStrictEqual(false);
    expect(called).toStrictEqual(false);
    expect(lock.calls.release).toStrictEqual(0);
  });

  it('tryAcquire with a callback releases the lock when the callback throws', async () => {
    const lock = createFakeLock();
    const shared = sharedLock(lock as any);
    await expect(
      shared.tryAcquire(() => {
        throw new Error('job failed');
      }),
    ).rejects.toThrow('job failed');
    expect(shared.refCount).toStrictEqual(0);
    expect(lock.calls.release).toStrictEqual(1);
  });

  it('ignores errors of the wrapped release and holds nothing after', async () => {
    const lock = createFakeLock();
    lock.release = async function () {
      this.calls.release++;
      throw new Error('Connection lost');
    };
    const shared = sharedLock(lock as any);
    await shared.acquire();
    await shared.acquire();
    await expect(shared.release(true)).resolves.toBeUndefined();
    expect(shared.refCount).toStrictEqual(0);
    expect(lock.calls.release).toStrictEqual(1);
  });

  describe('concurrent callers', () => {
    it('a second acquire waits until the first gets the lock', async () => {
      const lock = createDeferredLock();
      const shared = sharedLock(lock as any);
      let firstDone = false;
      let secondDone = false;
      const first = shared.acquire().then(() => (firstDone = true));
      const second = shared.acquire().then(() => (secondDone = true));
      await flush();
      expect(secondDone).toStrictEqual(false);
      expect(firstDone).toStrictEqual(false);
      expect(shared.refCount).toStrictEqual(0);
      expect(lock.acquires.length).toStrictEqual(1);
      lock.acquires[0].resolve();
      await Promise.all([first, second]);
      expect(shared.refCount).toStrictEqual(2);
      expect(lock.acquires.length).toStrictEqual(1);
    });

    it('all waiting acquire calls reject when the wrapped acquire rejects', async () => {
      const lock = createDeferredLock();
      const shared = sharedLock(lock as any);
      const first = shared.acquire();
      const second = shared.acquire();
      await flush();
      lock.acquires[0].reject(new Error('Acquire timeout'));
      await expect(first).rejects.toThrow('Acquire timeout');
      await expect(second).rejects.toThrow('Acquire timeout');
      expect(shared.refCount).toStrictEqual(0);
      expect(lock.acquires.length).toStrictEqual(1);
    });

    it('a second tryAcquire waits for the first and shares its result', async () => {
      const lock = createDeferredLock();
      const shared = sharedLock(lock as any);
      const first = shared.tryAcquire();
      const second = shared.tryAcquire();
      await flush();
      expect(shared.refCount).toStrictEqual(0);
      expect(lock.tryAcquires.length).toStrictEqual(1);
      lock.tryAcquires[0].resolve(true);
      expect(await first).toStrictEqual(true);
      expect(await second).toStrictEqual(true);
      expect(shared.refCount).toStrictEqual(2);
    });

    it('all waiting tryAcquire calls return false when the lock is taken', async () => {
      const lock = createDeferredLock();
      const shared = sharedLock(lock as any);
      const first = shared.tryAcquire();
      const second = shared.tryAcquire();
      await flush();
      lock.tryAcquires[0].resolve(false);
      expect(await first).toStrictEqual(false);
      expect(await second).toStrictEqual(false);
      expect(shared.refCount).toStrictEqual(0);
      expect(lock.tryAcquires.length).toStrictEqual(1);
    });

    it('all waiting tryAcquire calls reject when the wrapped tryAcquire rejects', async () => {
      const lock = createDeferredLock();
      const shared = sharedLock(lock as any);
      const first = shared.tryAcquire();
      const second = shared.tryAcquire();
      await flush();
      lock.tryAcquires[0].reject(new Error('Connection lost'));
      await expect(first).rejects.toThrow('Connection lost');
      await expect(second).rejects.toThrow('Connection lost');
      expect(shared.refCount).toStrictEqual(0);
    });

    it('an acquire that joins a tryAcquire which gets false takes the lock itself', async () => {
      const lock = createDeferredLock();
      const shared = sharedLock(lock as any);
      const first = shared.tryAcquire();
      const second = shared.acquire();
      await flush();
      lock.tryAcquires[0].resolve(false);
      expect(await first).toStrictEqual(false);
      await flush();
      expect(lock.acquires.length).toStrictEqual(1);
      lock.acquires[0].resolve();
      await second;
      expect(shared.refCount).toStrictEqual(1);
    });

    it('a caller that comes after the wrapped acquire resolves does not acquire again', async () => {
      const lock = createDeferredLock();
      const shared = sharedLock(lock as any);
      const first = shared.acquire();
      await flush();
      lock.acquires[0].resolve();
      // Starts while the first caller has not resumed yet
      const late = lock.acquires[0].promise.then(() => shared.acquire());
      await Promise.all([first, late]);
      expect(lock.acquires.length).toStrictEqual(1);
      expect(shared.refCount).toStrictEqual(2);
    });

    it('the last of the concurrent holders releases the wrapped lock', async () => {
      const lock = createDeferredLock();
      const shared = sharedLock(lock as any);
      const first = shared.acquire();
      const second = shared.acquire();
      await flush();
      lock.acquires[0].resolve();
      await Promise.all([first, second]);
      await shared.release();
      expect(lock.releases).toStrictEqual(0);
      await shared.release();
      expect(lock.releases).toStrictEqual(1);
      expect(shared.refCount).toStrictEqual(0);
    });
  });
});
