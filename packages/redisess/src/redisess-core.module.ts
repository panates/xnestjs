import * as assert from 'node:assert';
import { omit } from '@jsopen/objects';
import {
  type DynamicModule,
  Inject,
  Logger,
  type OnApplicationShutdown,
  type Provider,
} from '@nestjs/common';
import * as crypto from 'crypto';
import { SessionManager } from 'redisess';
import { REDISESS_MODULE_ID, REDISESS_SESSION_OPTIONS } from './constants.js';
import { getRedisessConfig } from './get-redisess-config.js';
import type {
  RedisessModuleAsyncOptions,
  RedisessModuleOptions,
  RedisessSessionOptions,
} from './types.js';

const CLIENT_TOKEN = Symbol('CLIENT_TOKEN');

/**
 * Internal module behind `RedisessModule`. It creates the redisess
 * `SessionManager` and stops it at shutdown.
 *
 * @remarks
 * Use `RedisessModule` in your application. This class is not exported from
 * the package entry point.
 */
export class RedisessCoreModule implements OnApplicationShutdown {
  /**
   * Creates a dynamic module with options known at import time.
   *
   * @remarks
   * Reads the session options with `getRedisessConfig` right away.
   *
   * @param moduleOptions - Module options. Session options and the Redis
   * client go in `useValue`.
   * @returns The dynamic module.
   * @throws TypeError when a numeric environment variable is not an integer.
   */
  static forRoot(moduleOptions: RedisessModuleOptions): DynamicModule {
    const redisessOptions = getRedisessConfig(
      moduleOptions.useValue || {},
      moduleOptions.envPrefix,
    );
    return this._createDynamicModule(moduleOptions, {
      global: moduleOptions.global,
      providers: [
        {
          provide: REDISESS_SESSION_OPTIONS,
          useValue: redisessOptions,
        },
      ],
    });
  }

  /**
   * Creates a dynamic module whose session options come from a factory.
   *
   * @remarks
   * The factory result goes through `getRedisessConfig`, so environment
   * variables fill the fields it does not set.
   *
   * @param asyncOptions - Module options with `useFactory` and `inject`.
   * @returns The dynamic module.
   * @throws AssertionError when `useFactory` is not given.
   */
  // asyncOptions.imports is not passed to the dynamic module, so providers
  // listed in inject must be visible without it.
  static forRootAsync(asyncOptions: RedisessModuleAsyncOptions): DynamicModule {
    assert.ok(asyncOptions.useFactory, 'useFactory is required');
    return this._createDynamicModule(asyncOptions, {
      global: asyncOptions.global,
      providers: [
        {
          provide: REDISESS_SESSION_OPTIONS,
          inject: asyncOptions.inject,
          useFactory: async (...args) => {
            const opts = await asyncOptions.useFactory!(...args);
            return getRedisessConfig(opts, asyncOptions.envPrefix);
          },
        },
      ],
    });
  }

  private static _createDynamicModule(
    opts: RedisessModuleOptions | RedisessModuleAsyncOptions,
    metadata: Partial<DynamicModule>,
  ) {
    const token = opts.token ?? SessionManager;
    const providers: Provider[] = [
      ...(metadata.providers ?? []),
      {
        provide: token,
        inject: [REDISESS_SESSION_OPTIONS],
        useFactory: async (
          sessionOptions: RedisessSessionOptions,
        ): Promise<SessionManager> => {
          const redisessOptions = omit(sessionOptions, [
            'client',
          ]) as SessionManager.Options;
          return new SessionManager(sessionOptions.client, redisessOptions);
        },
      },
      {
        provide: CLIENT_TOKEN,
        useExisting: token,
      },
      {
        provide: Logger,
        useValue:
          typeof opts.logger === 'string'
            ? new Logger(opts.logger)
            : opts.logger,
      },
      {
        provide: REDISESS_MODULE_ID,
        useValue: crypto.randomUUID(),
      },
    ];
    return {
      global: opts.global,
      module: RedisessCoreModule,
      ...metadata,
      providers,
      exports: [REDISESS_SESSION_OPTIONS, token, ...(metadata.exports ?? [])],
    } as DynamicModule;
  }

  constructor(
    @Inject(CLIENT_TOKEN)
    private readonly sessionManager: SessionManager,
  ) {}

  /**
   * Called by NestJS at application shutdown. Stops the session wipe timer of
   * the `SessionManager`.
   *
   * @remarks
   * The Redis client stays open. Close it yourself.
   *
   * @returns A promise that resolves at once.
   */
  async onApplicationShutdown() {
    this.sessionManager.quit();
  }
}
