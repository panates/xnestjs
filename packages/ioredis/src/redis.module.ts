import { type DynamicModule, Module } from '@nestjs/common';
import { RedisCoreModule } from './redis-core.module.js';
import type { RedisAsyncModuleOptions, RedisModuleOptions } from './types.js';

/**
 * NestJS module that creates a {@link RedisClient} for a standalone Redis
 * server or a Redis cluster. Values not set in the options are read from
 * environment variables (see {@link getRedisConfig}).
 */
@Module({})
export class RedisModule {
  /**
   * Registers the module with options known at startup.
   *
   * @param options - Module and connection options. With none, the connection
   * comes only from environment variables.
   * @returns The dynamic module to put in `imports`.
   * @example
   * ```ts
   * @Module({
   *   imports: [RedisModule.forRoot({ useValue: { host: 'localhost' } })],
   * })
   * export class AppModule {}
   * ```
   */
  static forRoot(options?: RedisModuleOptions): DynamicModule {
    return {
      module: RedisModule,
      imports: [RedisCoreModule.forRoot(options || {})],
    };
  }

  /**
   * Registers the module with connection options that a factory makes at
   * startup, for example from a config service.
   *
   * @param options - Module options with `useFactory` and its `inject` and
   * `imports`.
   * @returns The dynamic module to put in `imports`.
   * @throws `AssertionError` when `useFactory` is not given.
   * @example
   * ```ts
   * @Module({
   *   imports: [
   *     RedisModule.forRootAsync({
   *       imports: [ConfigModule],
   *       inject: [ConfigService],
   *       useFactory: (config: ConfigService) => ({
   *         host: config.get('CACHE_HOST'),
   *       }),
   *     }),
   *   ],
   * })
   * export class AppModule {}
   * ```
   */
  static forRootAsync(options: RedisAsyncModuleOptions): DynamicModule {
    return {
      module: RedisModule,
      imports: [RedisCoreModule.forRootAsync(options)],
    };
  }
}
