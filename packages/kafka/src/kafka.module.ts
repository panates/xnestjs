import { type DynamicModule, Module } from '@nestjs/common';
import { KafkaCoreModule } from './kafka-core.module.js';
import type { KafkaModuleAsyncOptions, KafkaModuleOptions } from './types.js';

/**
 * NestJS module that provides a kafkajs `Kafka` client.
 *
 * @remarks
 * Options are read from the module options first, then from environment
 * variables that start with `KAFKA_` (see the package README).
 * At startup the module checks that the brokers can be reached, unless
 * `lazyConnect` is true. At shutdown it disconnects the producers and
 * consumers created after startup.
 */
@Module({})
export class KafkaModule {
  /**
   * Registers a Kafka client with options known at import time.
   *
   * @param options - Module options. Connection options go in `useValue`.
   * @returns The dynamic module to put in `imports`.
   *
   * @example
   * ```ts
   * @Module({
   *   imports: [
   *     KafkaModule.forRoot({
   *       useValue: { brokers: ['localhost:9092'], clientId: 'my-app' },
   *     }),
   *   ],
   * })
   * export class AppModule {}
   * ```
   */
  static forRoot(options: KafkaModuleOptions): DynamicModule {
    return {
      module: KafkaModule,
      imports: [KafkaCoreModule.forRoot(options)],
    };
  }

  /**
   * Registers a Kafka client whose options come from a factory, for example
   * from a config service.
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
   *     KafkaModule.forRootAsync({
   *       imports: [ConfigModule],
   *       inject: [ConfigService],
   *       useFactory: (config: ConfigService) => ({
   *         brokers: config.get('KAFKA_BROKERS').split(','),
   *       }),
   *     }),
   *   ],
   * })
   * export class AppModule {}
   * ```
   */
  static forRootAsync(options: KafkaModuleAsyncOptions): DynamicModule {
    return {
      module: KafkaModule,
      imports: [KafkaCoreModule.forRootAsync(options)],
    };
  }
}
