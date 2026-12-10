import type {
  Cluster as IORedisCluster,
  Redis as IORedisClient,
} from 'ioredis';
import {
  type LockOptions,
  MultiSemaphore,
  Mutex,
  Semaphore,
} from 'redis-semaphore';
import { sharedLock } from './shared-lock.js';
import type { SharedLock } from './types.js';

/**
 * Types that belong to {@link RedisClient}.
 */
export namespace RedisClient {
  /**
   * Options of the {@link RedisClient} constructor. Set one of the two.
   */
  export interface Options {
    /** ioredis cluster connection to use. Wins over `standalone`. */
    cluster?: IORedisCluster;
    /** ioredis connection to a single Redis server. */
    standalone?: IORedisClient;
  }
}

/**
 * Holds an ioredis connection (standalone or cluster) and hands out Redis
 * based locks. `RedisModule` provides it; inject it by its class, or by the
 * `token` given in the module options.
 *
 * @example
 * ```ts
 * constructor(private readonly redisClient: RedisClient) {}
 *
 * async run() {
 *   await this.redisClient.redis.set('key', 'value');
 *   await this.redisClient.obtainMutex('job').acquire(() => doJob());
 * }
 * ```
 */
export class RedisClient {
  private locks = new Map<string, SharedLock>();
  /** The cluster connection, or `undefined` for a standalone connection. */
  cluster?: IORedisCluster;
  /** The standalone connection, or `undefined` for a cluster connection. */
  standalone?: IORedisClient;

  constructor(options: RedisClient.Options) {
    this.cluster = options.cluster;
    this.standalone = options.standalone;
    if (!(this.cluster || this.standalone))
      throw new TypeError('One of "cluster" or "standalone" must be set');
  }

  /** `true` when the client holds a cluster connection. */
  get isCluster(): boolean {
    return !!this.cluster;
  }

  /**
   * The ioredis connection to run commands on: the cluster when there is one,
   * otherwise the standalone connection.
   */
  get redis(): IORedisCluster | IORedisClient {
    return (this.cluster || this.standalone) as IORedisClient | IORedisCluster;
  }

  /**
   * Closes the connection after the pending replies arrive (Redis `QUIT`).
   *
   * @returns A promise that resolves with the reply to `QUIT`.
   */
  quit() {
    return this.redis.quit();
  }

  /**
   * Returns the lock kept for `key` while somebody holds it.
   *
   * @param kind - Kind of lock the caller wants: `mutex`, `semaphore` or
   * `multi-semaphore`.
   * @param key - Lock key.
   * @returns The kept lock when its holder count is above zero, otherwise
   * `undefined`. A kept lock that nobody holds is dropped.
   * @throws `Error` when the held lock for `key` is of another kind.
   */
  protected _getLock(kind: string, key: string): SharedLock | undefined {
    const lock = this.locks.get(key);
    if (lock) {
      if (lock.refCount > 0) {
        if ((lock as any)._kind !== kind)
          throw new Error(
            `Lock "${key}" is already in use by a different kind of lock (${(lock as any)._kind})`,
          );
        return lock;
      }
      this.locks.delete(key);
    }
  }

  /**
   * Returns a mutex for `key`: one holder at a time across all processes.
   * Callers in this process that ask for the same key while the mutex is held
   * get the same lock and share it (see {@link sharedLock}).
   *
   * @param key - Redis key of the lock.
   * @param options - redis-semaphore lock options, such as `lockTimeout` and
   * `acquireTimeout` (both 10 seconds when not set). Ignored when a held lock
   * is returned.
   * @returns The lock. Call `acquire()` or `tryAcquire()` on it. `acquire()`
   * rejects with a `TimeoutError` when it cannot get the lock in
   * `acquireTimeout`.
   * @throws `Error` when another kind of lock holds `key`.
   * @example
   * ```ts
   * const lock = redisClient.obtainMutex('report');
   * await lock.acquire(async () => {
   *   // only one process runs this at a time
   * });
   * ```
   */
  obtainMutex(key: string, options?: LockOptions): SharedLock {
    let lock = this._getLock('mutex', key);
    if (lock) return lock;
    lock = sharedLock(new Mutex(this.redis, key, options));
    this.locks.set(key, lock);
    return lock;
  }

  /**
   * Returns a semaphore for `key`: at most `limit` holders at a time across all
   * processes. Callers in this process that ask for the same key while the
   * semaphore is held get the same lock and share one slot.
   *
   * @param key - Redis key of the lock.
   * @param limit - Number of holders allowed at a time.
   * @param options - redis-semaphore lock options.
   * @returns The lock. Call `acquire()` or `tryAcquire()` on it.
   * @throws `Error` when another kind of lock holds `key`.
   */
  obtainSemaphore(
    key: string,
    limit: number,
    options?: LockOptions,
  ): SharedLock {
    let lock = this._getLock('semaphore', key);
    if (lock) return lock;
    lock = sharedLock(new Semaphore(this.redis, key, limit, options));
    this.locks.set(key, lock);
    return lock;
  }

  /**
   * Returns a semaphore of `limit` slots of which each holder takes `permits`
   * slots. Callers in this process that ask for the same key while it is held
   * get the same lock, which keeps its own `limit`, `permits` and options.
   *
   * @param key - Redis key of the lock.
   * @param limit - Number of slots.
   * @param permits - Slots that one holder takes. 1 when not given.
   * @param options - redis-semaphore lock options.
   * @returns The lock. Call `acquire()` or `tryAcquire()` on it.
   * @throws `Error` when another kind of lock holds `key`.
   */
  obtainMultiSemaphore(
    key: string,
    limit: number,
    permits?: number,
    options?: LockOptions,
  ): SharedLock;
  /**
   * Returns a semaphore of `limit` slots of which each holder takes one slot.
   * Same as the signature above with `permits` set to 1.
   *
   * @param key - Redis key of the lock.
   * @param limit - Number of slots.
   * @param options - redis-semaphore lock options.
   * @returns The lock. Call `acquire()` or `tryAcquire()` on it.
   * @throws `Error` when another kind of lock holds `key`.
   */
  obtainMultiSemaphore(
    key: string,
    limit: number,
    options?: LockOptions,
  ): SharedLock;
  /** Takes the arguments of either signature above. */
  obtainMultiSemaphore(
    key: string,
    limit: number,
    permitsOrOptions?: number | LockOptions,
    options?: LockOptions,
  ): SharedLock {
    let lock = this._getLock('multi-semaphore', key);
    if (lock) return lock;
    let permits = 1;
    if (typeof permitsOrOptions === 'number') permits = permitsOrOptions;
    else if (permitsOrOptions) options = permitsOrOptions;
    lock = sharedLock(
      new MultiSemaphore(this.redis, key, limit, permits, options),
    );
    this.locks.set(key, lock);
    return lock;
  }
}
