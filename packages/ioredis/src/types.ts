import type { InjectionToken, Logger, ModuleMetadata } from '@nestjs/common';
import type { ClusterOptions, RedisOptions } from 'ioredis';
import type { ClusterNode } from 'ioredis/built/cluster/index.js';
import type { LockLostCallback } from 'redis-semaphore';

// redis-semaphore exports no Lock type, and from 6.0 its exports map blocks the deep import of
// lib/Lock.js. LockLostCallback carries the Lock type as its `this`.
type Lock = ThisParameterType<LockLostCallback>;

/**
 * ioredis options of a connection to a single Redis server.
 *
 * `host` may also be a URL such as `rediss://user:pass@host:6380/2`; the module
 * then takes the host, port, user name, password, database and TLS from it.
 */
export interface RedisStandaloneConnectionOptions extends RedisOptions {}

/**
 * ioredis options of a connection to a Redis cluster. Options of each node
 * connection go in `redisOptions`.
 */
export interface RedisClusterConnectionOptions extends ClusterOptions {
  /**
   * Startup nodes of the cluster: `host:port` strings, port numbers on
   * `localhost`, or objects with `host` and `port`.
   */
  nodes: ClusterNode[];
}

/** Options of a standalone or a cluster connection. */
export type RedisConnectionOptions =
  RedisStandaloneConnectionOptions | RedisClusterConnectionOptions;

/** Options of `RedisModule.forRoot` for a standalone connection. */
export interface RedisStandaloneModuleOptions extends BaseRedisModuleOptions {
  /**
   * Connection options. Values not set here are read from environment
   * variables.
   */
  useValue?: RedisStandaloneConnectionOptions;
}

/**
 * Options of `RedisModule.forRootAsync` for a standalone connection. Use
 * `imports` for the modules that export what `inject` lists.
 */
export interface RedisStandaloneAsyncModuleOptions
  extends BaseRedisModuleOptions, Pick<ModuleMetadata, 'imports'> {
  /** Providers to pass to `useFactory`, in order. */
  inject?: InjectionToken[];
  /**
   * Returns the connection options, or a promise of them. It gets the
   * providers listed in `inject`. Values it does not set are read from
   * environment variables.
   */
  useFactory: (
    ...args: any[]
  ) =>
    | Promise<RedisStandaloneConnectionOptions>
    | RedisStandaloneConnectionOptions;
}

/** Options of `RedisModule.forRoot` for a cluster connection. */
export interface RedisClusterModuleOptions extends BaseRedisModuleOptions {
  /**
   * Connection options. Values not set here are read from environment
   * variables.
   */
  useValue?: RedisClusterConnectionOptions;
}

/**
 * Options of `RedisModule.forRootAsync` for a cluster connection. Use
 * `imports` for the modules that export what `inject` lists.
 */
export interface RedisClusterAsyncModuleOptions
  extends BaseRedisModuleOptions, Pick<ModuleMetadata, 'imports'> {
  /** Providers to pass to `useFactory`, in order. */
  inject?: InjectionToken[];
  /**
   * Returns the connection options, or a promise of them. It gets the
   * providers listed in `inject`. Values it does not set are read from
   * environment variables.
   */
  useFactory: (
    ...args: any[]
  ) => Promise<RedisClusterConnectionOptions> | RedisClusterConnectionOptions;
}

/** Options of `RedisModule.forRoot`. */
export type RedisModuleOptions =
  RedisStandaloneModuleOptions | RedisClusterModuleOptions;
/** Options of `RedisModule.forRootAsync`. */
export type RedisAsyncModuleOptions =
  RedisStandaloneAsyncModuleOptions | RedisClusterAsyncModuleOptions;

/** Options that `RedisModule.forRoot` and `forRootAsync` share. */
export interface BaseRedisModuleOptions {
  /**
   * Injection token of the {@link RedisClient}. The `RedisClient` class when not
   * set. Give each registration its own token to use more than one connection.
   */
  token?: InjectionToken;
  /**
   * Prefix of the environment variables to read, such as `REDIS_` in
   * `REDIS_HOST`. `REDIS_` when not set.
   */
  envPrefix?: string;
  /**
   * Logger for connection messages, or a context name for a new NestJS
   * `Logger`. A `Logger` with the context `Redis` when not set.
   */
  logger?: Logger | string;
  /**
   * Makes the client available in every module without importing this one.
   * `false` when not set.
   */
  global?: boolean;
}

// export interface LockSettings {
//   /**
//    * This parameter is only used if lock has been acquired without leaseTimeout parameter definition.
//    * Lock expires after `lockWatchdogTimeout` if watchdog
//    * didn't extend it to next `lockWatchdogTimeout` time interval.
//    *
//    * This prevents against infinity locked locks due to Redisson client crush or
//    * any other reason when lock can't be released in proper way.
//    *
//    * - Unit: milliseconds
//    * - Default: 30000 milliseconds
//    */
//   lockWatchdogTimeout?: bigint;
// }

/**
 * A redis-semaphore lock that holders in the same process share. See
 * {@link sharedLock}.
 */
export interface SharedLock extends Lock {
  /** Number of holders in this process. 0 when the lock is free here. */
  readonly refCount: number;

  /**
   * Waits for the lock. A holder in this process that already has it lets the
   * call return at once and only counts the new holder. While another call in
   * this process still waits for Redis, this one waits for the same call and
   * gets its result. Call `release()` once for each `acquire()`.
   *
   * @throws `TimeoutError` from redis-semaphore when the lock is not free within
   * `acquireTimeout`.
   */
  acquire(): Promise<void>;

  /**
   * Waits for the lock, runs `callback` and releases the lock, also when the
   * callback throws.
   *
   * @param callback - Function to run while the lock is held.
   * @returns What `callback` returns.
   * @throws `TimeoutError` from redis-semaphore when the lock is not free within
   * `acquireTimeout`, or what `callback` throws.
   */
  acquire(callback: () => any): Promise<any>;

  /**
   * Takes the lock if it is free, without waiting for it. A holder in this
   * process that already has it makes the call return `true` at once and only
   * counts the new holder. While another call in this process still waits for
   * Redis, this one waits for the same call and gets its result. Call
   * `release()` once for each `tryAcquire()` that returns `true`.
   *
   * @returns `true` when the lock is held, `false` when another process has it.
   */
  tryAcquire(): Promise<boolean>;

  /**
   * Takes the lock if it is free, runs `callback` and releases the lock, also
   * when the callback throws. Does not run `callback` when another process has
   * the lock.
   *
   * @param callback - Function to run while the lock is held.
   * @returns What `callback` returns, or `false` when the lock is taken.
   * @throws What `callback` throws.
   */
  tryAcquire(callback: () => any): Promise<any>;

  /**
   * Gives back one hold. The last one releases the lock in Redis. Does nothing
   * when the lock is not held. Errors from Redis are ignored: the key expires
   * after `lockTimeout` anyway.
   *
   * @param force - Releases the lock in Redis at once, whatever the count.
   */
  release(force?: boolean): Promise<void>;
}
