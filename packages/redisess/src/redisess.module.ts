import { type DynamicModule, Module } from '@nestjs/common';
import { RedisessCoreModule } from './redisess-core.module.js';
import type {
  RedisessModuleAsyncOptions,
  RedisessModuleOptions,
} from './types.js';

/**
 * NestJS module that provides a redisess `SessionManager`, which stores user
 * sessions in Redis.
 *
 * @remarks
 * You give the ioredis client. Session options are read from the module
 * options first, then from environment variables that start with `SESSION_`
 * (see the package README). At shutdown the module stops the session wipe
 * timer but does not close the Redis client.
 */
@Module({})
export class RedisessModule {
  /**
   * Registers a `SessionManager` with options known at import time.
   *
   * @param options - Module options. Session options and the Redis client go
   * in `useValue`.
   * @returns The dynamic module to put in `imports`. It exports the
   * session manager, so providers of the importing module can inject it.
   * @throws TypeError when a numeric environment variable is not an integer.
   * When `client` is not a Redis client, application startup fails.
   *
   * @example
   * ```ts
   * const redis = new Redis();
   *
   * @Module({
   *   imports: [
   *     RedisessModule.forRoot({
   *       useValue: { client: redis, namespace: 'sessions', ttl: 1800 },
   *     }),
   *   ],
   * })
   * export class AppModule {}
   * ```
   */
  static forRoot(options: RedisessModuleOptions): DynamicModule {
    const core = RedisessCoreModule.forRoot(options);
    return {
      module: RedisessModule,
      imports: [core],
      exports: [core],
    };
  }

  /**
   * Registers a `SessionManager` whose options come from a factory, for
   * example from a config service.
   *
   * @param options - Module options. `useFactory` returns the session options
   * and the Redis client.
   * @returns The dynamic module to put in `imports`. It exports the
   * session manager, so providers of the importing module can inject it.
   * @throws AssertionError when `useFactory` is not given.
   *
   * @example
   * ```ts
   * @Module({
   *   imports: [
   *     RedisessModule.forRootAsync({
   *       imports: [ConfigModule],
   *       inject: [ConfigService],
   *       useFactory: (config: ConfigService) => ({
   *         client: new Redis(config.get<string>('REDIS_URL')),
   *         namespace: config.get<string>('SESSION_NAMESPACE'),
   *       }),
   *     }),
   *   ],
   * })
   * export class AppModule {}
   * ```
   */
  static forRootAsync(options: RedisessModuleAsyncOptions): DynamicModule {
    const core = RedisessCoreModule.forRootAsync(options);
    return {
      module: RedisessModule,
      imports: [core],
      exports: [core],
    };
  }
}
