import { type DynamicModule, Module } from '@nestjs/common';
import { RabbitmqCoreModule } from './rabbitmq-core.module.js';
import type {
  RabbitmqModuleAsyncOptions,
  RabbitmqModuleOptions,
} from './types.js';

/**
 * NestJS module that provides a RabbitMQ connection (`RmqClient`) from the
 * `rabbitmq-client` package.
 *
 * @remarks
 * Options are read from the module options first, then from environment
 * variables that start with `RMQ_` (see the package README).
 * At startup the module waits for the connection, unless `lazyConnect` is
 * true. At shutdown it closes the connection.
 */
@Module({})
export class RabbitmqModule {
  /**
   * Registers a RabbitMQ connection with options known at import time.
   *
   * @param options - Module options. Connection options go in `useValue`.
   * @returns The dynamic module to put in `imports`.
   *
   * @example
   * ```ts
   * @Module({
   *   imports: [
   *     RabbitmqModule.forRoot({
   *       global: true,
   *       useValue: { hosts: ['localhost:5672'], username: 'guest' },
   *     }),
   *   ],
   * })
   * export class AppModule {}
   * ```
   */
  static forRoot(options: RabbitmqModuleOptions): DynamicModule {
    return {
      module: RabbitmqModule,
      imports: [RabbitmqCoreModule.forRoot(options)],
    };
  }

  /**
   * Registers a RabbitMQ connection whose options come from a factory, for
   * example from a config service.
   *
   * @param options - Module options. `useFactory` returns the connection
   * options.
   * @returns The dynamic module to put in `imports`.
   * @throws AssertionError when `useFactory` is not given.
   *
   * @example
   * ```ts
   * @Module({
   *   imports: [
   *     RabbitmqModule.forRootAsync({
   *       global: true,
   *       imports: [ConfigModule],
   *       inject: [ConfigService],
   *       useFactory: (config: ConfigService) => ({
   *         hosts: config.get<string>('RABBITMQ_HOSTS').split(','),
   *         username: config.get<string>('RABBITMQ_USERNAME'),
   *       }),
   *     }),
   *   ],
   * })
   * export class AppModule {}
   * ```
   */
  static forRootAsync(options: RabbitmqModuleAsyncOptions): DynamicModule {
    return {
      module: RabbitmqModule,
      imports: [RabbitmqCoreModule.forRootAsync(options)],
    };
  }
}
