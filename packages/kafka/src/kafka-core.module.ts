import assert from 'node:assert';
import * as crypto from 'node:crypto';
import {
  type DynamicModule,
  Inject,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
  type Provider,
} from '@nestjs/common';
import colors from 'ansi-colors';
import { type Admin, type Consumer, Kafka, type Producer } from 'kafkajs';
import { KAFKA_CONNECTION_OPTIONS, KAFKA_MODULE_ID } from './constants.js';
import { createLogCreator } from './create-log-creator.js';
import { getKafkaConfig } from './get-kafka-config.js';
import type {
  KafkaConnectionOptions,
  KafkaModuleAsyncOptions,
  KafkaModuleOptions,
} from './types.js';

const CLIENT_TOKEN = Symbol('CLIENT_TOKEN');

/**
 * Internal module behind `KafkaModule`. It creates the kafkajs client and
 * manages its connections during the application lifecycle.
 *
 * @remarks
 * Use `KafkaModule` in your application. This class is not exported from the
 * package entry point.
 */
export class KafkaCoreModule
  implements OnApplicationShutdown, OnApplicationBootstrap
{
  /**
   * Creates a dynamic module with options known at import time.
   *
   * @remarks
   * Reads the connection options with `getKafkaConfig` right away.
   *
   * @param moduleOptions - Module options. Connection options go in
   * `useValue`.
   * @returns The dynamic module.
   * @throws TypeError when a numeric environment variable is not an integer.
   * @throws Error when an SSL certificate or key file cannot be read.
   */
  static forRoot(moduleOptions: KafkaModuleOptions): DynamicModule {
    const connectionOptions = getKafkaConfig(
      moduleOptions.useValue || {},
      moduleOptions.envPrefix,
    );
    return this._createDynamicModule(moduleOptions, {
      global: moduleOptions.global,
      providers: [
        {
          provide: KAFKA_CONNECTION_OPTIONS,
          useValue: connectionOptions,
        },
      ],
    });
  }

  /**
   * Creates a dynamic module whose connection options come from a factory.
   *
   * @remarks
   * The factory result goes through `getKafkaConfig`, so environment
   * variables fill the fields it does not set.
   *
   * @param asyncOptions - Module options with `useFactory`, `inject` and
   * `imports`.
   * @returns The dynamic module.
   * @throws AssertionError when `useFactory` is not given.
   */
  static forRootAsync(asyncOptions: KafkaModuleAsyncOptions): DynamicModule {
    assert.ok(asyncOptions.useFactory, 'useFactory is required');
    return this._createDynamicModule(asyncOptions, {
      global: asyncOptions.global,
      providers: [
        {
          provide: KAFKA_CONNECTION_OPTIONS,
          inject: asyncOptions.inject,
          useFactory: async (...args) => {
            const opts = await asyncOptions.useFactory!(...args);
            return getKafkaConfig(opts, asyncOptions.envPrefix);
          },
        },
      ],
    });
  }

  private static _createDynamicModule(
    opts: KafkaModuleOptions | KafkaModuleAsyncOptions,
    metadata: Partial<DynamicModule> & { providers: Provider[] },
  ) {
    const token = opts.token ?? Kafka;
    const logger =
      typeof opts.logger === 'string' ? new Logger(opts.logger) : opts.logger;
    const providers: Provider[] = [
      ...metadata.providers,
      {
        provide: Logger,
        useValue: logger,
      },
      {
        provide: CLIENT_TOKEN,
        useExisting: token,
      },
      {
        provide: KAFKA_MODULE_ID,
        useValue: crypto.randomUUID(),
      },
      {
        provide: token,
        inject: [KAFKA_CONNECTION_OPTIONS],
        useFactory: (connectionOptions: KafkaConnectionOptions) => {
          return new Kafka({
            ...connectionOptions,
            logCreator: () => createLogCreator(logger),
          });
        },
      },
    ];
    return {
      global: opts.global,
      module: KafkaCoreModule,
      imports: (opts as KafkaModuleAsyncOptions).imports,
      ...metadata,
      providers,
      exports: [KAFKA_CONNECTION_OPTIONS, token, ...(metadata.exports ?? [])],
    } as DynamicModule;
  }

  private _admins = new Set<Admin>();
  private _consumers = new Set<Consumer>();
  private _producers = new Set<Producer>();

  constructor(
    /** The kafkajs client this module manages. */
    @Inject(CLIENT_TOKEN)
    protected client: Kafka,
    @Inject(KAFKA_CONNECTION_OPTIONS)
    private connectionOptions: KafkaConnectionOptions,
    private logger?: Logger,
  ) {
    this.logger = logger || new Logger('Kafka');
  }

  /**
   * Called by NestJS at application startup.
   *
   * @remarks
   * Wraps `client.admin`, `client.consumer` and `client.producer` so the
   * module tracks every admin client, consumer and producer created from now
   * on. One that emits its disconnect event is no longer tracked. Instances
   * created before this hook runs are not tracked.
   *
   * Then, unless `lazyConnect` is true, it checks that the brokers can be
   * reached: it connects an admin client, fetches topic metadata and
   * disconnects. This admin client is not tracked after the check.
   *
   * @returns A promise that resolves when the check is done.
   * @throws The connection error when the brokers cannot be reached. This stops
   * application startup.
   */
  async onApplicationBootstrap() {
    const options = this.connectionOptions;
    const _this = this;
    const oldAdminFn = this.client.admin;
    this.client.admin = function (...args: any[]) {
      const instance = oldAdminFn.apply(this, args as any);
      _this._admins.add(instance);
      instance.on('admin.disconnect', () => _this._admins.delete(instance));
      return instance;
    };
    const oldConsumerFn = this.client.consumer;
    this.client.consumer = function (...args: any[]) {
      const instance = oldConsumerFn.apply(this, args as any);
      _this._consumers.add(instance);
      instance.on('consumer.disconnect', () =>
        _this._consumers.delete(instance),
      );
      return instance;
    };
    const oldProducerFn = this.client.producer;
    this.client.producer = function (...args: any[]) {
      const instance = oldProducerFn.apply(this, args as any);
      _this._producers.add(instance);
      instance.on('producer.disconnect', () =>
        _this._producers.delete(instance),
      );
      return instance;
    };

    if (options.lazyConnect || !options.brokers) return;
    const brokersText = Array.isArray(options.brokers)
      ? options.brokers.join(',')
      : '';
    const logTimer = setTimeout(() => {
      this.logger?.verbose(
        `Waiting to connect to Kafka brokers [${colors.blue(brokersText)}]`,
      );
    }, 1000);
    Logger.flush();
    const admin = this.client.admin();
    try {
      await admin.connect();
      await admin.fetchTopicMetadata(); // this will fail if Kafka is not reachable
      clearTimeout(logTimer);
      this.logger?.log(`Kafka connection established`);
    } catch (error: any) {
      clearTimeout(logTimer);
      this.logger?.error('Kafka connection failed: ' + error.message);
      throw error;
    } finally {
      // Do not rely on the disconnect event to stop tracking this admin client.
      this._admins.delete(admin);
      await admin.disconnect();
    }
  }

  /**
   * Called by NestJS at application shutdown. Disconnects every tracked
   * admin client, consumer and producer.
   *
   * @returns A promise that resolves when all disconnects have settled. It
   * does not reject when a disconnect fails.
   */
  onApplicationShutdown() {
    return Promise.allSettled([
      ...Array.from(this._admins).map(x => x.disconnect()),
      ...Array.from(this._consumers).map(x => x.disconnect()),
      ...Array.from(this._producers).map(x => x.disconnect()),
    ]);
  }
}
