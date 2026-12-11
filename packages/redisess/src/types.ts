import type {
  InjectionToken,
  LoggerService,
  ModuleMetadata,
} from '@nestjs/common';
import type { Cluster, Redis } from 'ioredis';
import type { SessionManager } from 'redisess';

/**
 * Options for the redisess `SessionManager`, plus the Redis client it uses.
 */
export interface RedisessSessionOptions extends SessionManager.Options {
  /**
   * ioredis client or cluster that stores the sessions.
   *
   * @remarks
   * The module does not close this client at shutdown. Close it yourself.
   */
  client: Redis | Cluster;
}

/**
 * Options for `RedisessModule.forRoot`.
 */
export interface RedisessModuleOptions extends BaseModuleOptions {
  /**
   * Session options and the Redis client. Values set here win over
   * environment variables.
   *
   * @remarks
   * When not set, the session options come from environment variables only.
   * The `SessionManager` still needs a Redis client, so creating it fails
   * without `client`.
   */
  useValue?: RedisessSessionOptions;
}

/**
 * Options for `RedisessModule.forRootAsync`.
 */
export interface RedisessModuleAsyncOptions
  extends BaseModuleOptions, Pick<ModuleMetadata, 'imports'> {
  /**
   * Returns the session options and the Redis client, or a promise of them.
   * Gets the providers listed in `inject` as arguments. Values it returns win
   * over environment variables.
   */
  useFactory: (
    ...args: any[]
  ) => Promise<RedisessSessionOptions> | RedisessSessionOptions;
  /**
   * Providers to inject into `useFactory`, in the order of its arguments.
   */
  inject?: any[];
}

interface BaseModuleOptions {
  /**
   * Injection token the `SessionManager` is registered under. Default is the
   * redisess `SessionManager` class.
   * Give each module a different token to use more than one session manager.
   */
  token?: InjectionToken;

  /**
   * Prefix of the environment variables to read the session options from.
   * Default is `SESSION_`.
   */
  envPrefix?: string;

  /**
   * A `LoggerService`, or a string that is used as the context name of a new
   * NestJS `Logger`. The module does not log anything yet, so this option has
   * no effect.
   */
  logger?: LoggerService | string;

  /**
   * When true, the module is registered as a global module, so every module
   * can inject the session manager. Without it, providers of the module that
   * imports `RedisessModule` can inject the session manager.
   */
  global?: boolean;
}
