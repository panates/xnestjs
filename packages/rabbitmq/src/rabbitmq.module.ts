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
   * @returns The dynamic module to put in `imports`. It exports the client,
   * so providers of the importing module can inject it.
   *
   * @example
   * ```ts
   * @Module({
   *   imports: [
   *     RabbitmqModule.forRoot({
   *       useValue: { hosts: ['localhost:5672'], username: 'guest' },
   *     }),
   *   ],
   * })
   * export class AppModule {}
   * ```
   */
  static forRoot(options: RabbitmqModuleOptions): DynamicModule {
    const core = RabbitmqCoreModule.forRoot(options);
    return {
      module: RabbitmqModule,
      imports: [core],
      exports: [core],
    };
  }

  /**
   * Registers a RabbitMQ connection whose options come from a factory, for
   * example from a config service.
   *
   * @param options - Module options. `useFactory` returns the connection
   * options.
   * @returns The dynamic module to put in `imports`. It exports the client,
   * so providers of the importing module can inject it.
   * @throws AssertionError when `useFactory` is not given.
   *
   * @example
   * ```ts
   * @Module({
   *   imports: [
   *     RabbitmqModule.forRootAsync({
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
    const core = RabbitmqCoreModule.forRootAsync(options);
    return {
      module: RabbitmqModule,
      imports: [core],
      exports: [core],
    };
  }
}
