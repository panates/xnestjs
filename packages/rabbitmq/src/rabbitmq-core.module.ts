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
import { RMQ_CONNECTION_OPTIONS, RMQ_MODULE_ID } from './constants.js';
import { getRabbitmqConfig } from './get-rabbitmq-config.js';
import {
  type RabbitmqConnectionOptions,
  type RabbitmqModuleAsyncOptions,
  type RabbitmqModuleOptions,
  RmqClient,
} from './types.js';

const CLIENT_TOKEN = Symbol('CLIENT_TOKEN');

/**
 * Internal module behind `RabbitmqModule`. It creates the RabbitMQ connection
 * and manages it during the application lifecycle.
 *
 * @remarks
 * Use `RabbitmqModule` in your application. This class is not exported from
 * the package entry point.
 */
export class RabbitmqCoreModule
  implements OnApplicationShutdown, OnApplicationBootstrap
{
  /**
   * Creates a dynamic module with options known at import time.
   *
   * @remarks
   * Reads the connection options with `getRabbitmqConfig` right away.
   *
   * @param moduleOptions - Module options. Connection options go in
   * `useValue`.
   * @returns The dynamic module.
   * @throws TypeError when a numeric environment variable is not an integer.
   */
  static forRoot(moduleOptions: RabbitmqModuleOptions): DynamicModule {
    const connectionOptions = getRabbitmqConfig(
      moduleOptions.useValue,
      moduleOptions.envPrefix,
    );
    return this._createDynamicModule(moduleOptions, {
      global: moduleOptions.global,
      providers: [
        {
          provide: RMQ_CONNECTION_OPTIONS,
          useValue: connectionOptions,
        },
      ],
    });
  }

  /**
   * Creates a dynamic module whose connection options come from a factory.
   *
   * @remarks
   * The factory result goes through `getRabbitmqConfig`, so environment
   * variables fill the fields it does not set.
   *
   * @param asyncOptions - Module options with `useFactory`, `inject` and
   * `imports`.
   * @returns The dynamic module.
   * @throws AssertionError when `useFactory` is not given.
   */
  static forRootAsync(asyncOptions: RabbitmqModuleAsyncOptions): DynamicModule {
    assert.ok(asyncOptions.useFactory, 'useFactory is required');
    return this._createDynamicModule(asyncOptions, {
      global: asyncOptions.global,
      providers: [
        {
          provide: RMQ_CONNECTION_OPTIONS,
          inject: asyncOptions.inject,
          useFactory: async (...args) => {
            const opts = await asyncOptions.useFactory!(...args);
            return getRabbitmqConfig(opts, asyncOptions.envPrefix);
          },
        },
      ],
    });
  }

  private static _createDynamicModule(
    opts: RabbitmqModuleOptions | RabbitmqModuleAsyncOptions,
    metadata: Partial<DynamicModule> & { providers: Provider[] },
  ) {
    const token = opts.token ?? RmqClient;
    const logger =
      typeof opts.logger === 'string' ? new Logger(opts.logger) : opts.logger;
    const errorLogger = logger ?? new Logger('RabbitMQ');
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
        provide: RMQ_MODULE_ID,
        useValue: crypto.randomUUID(),
      },
      {
        provide: token,
        inject: [RMQ_CONNECTION_OPTIONS],
        useFactory: async (connectionOptions: RabbitmqConnectionOptions) => {
          const client = new RmqClient(connectionOptions);
          // rabbitmq-client emits 'error' without checking for listeners, so
          // always listen, or a connection failure becomes an uncaught error.
          client.on('error', err => {
            errorLogger.error('RabbitMQ connection error: ' + err?.message);
          });
          if (logger) {
            client.on('connection', () => {
              logger.log('RabbitMQ client connected');
            });
          }
          return client;
        },
      },
    ];
    return {
      global: opts.global,
      module: RabbitmqCoreModule,
      imports: (opts as RabbitmqModuleAsyncOptions).imports,
      providers,
      exports: [RMQ_CONNECTION_OPTIONS, token, ...(metadata.exports ?? [])],
    } as DynamicModule;
  }

  constructor(
    /** The RabbitMQ connection this module manages. */
    @Inject(CLIENT_TOKEN)
    protected client: RmqClient,
    @Inject(RMQ_CONNECTION_OPTIONS)
    private connectionOptions: RabbitmqConnectionOptions,
    private logger?: Logger,
  ) {
    this.logger = logger || new Logger('RabbitMQ');
  }

  /**
   * Called by NestJS at application startup. Unless `lazyConnect` is true,
   * waits for the connection to be made.
   *
   * @returns A promise that resolves when the connection is made, or at once
   * when `lazyConnect` is true.
   * @throws Error when the connection is not made within `connectionTimeout`
   * milliseconds (10 seconds when it is not set). The connection is then
   * closed and application startup stops.
   */
  async onApplicationBootstrap() {
    const options = this.connectionOptions;
    if (options.lazyConnect || !options.hosts?.length) return;
    const logTimer = setTimeout(() => {
      this.logger?.verbose(
        `Waiting to connect to RabbitMQ [${colors.blue(options.hosts!.toString())}]`,
      );
    }, 1000);
    Logger.flush();
    await this.client
      .onConnect(options.connectionTimeout)
      .catch(e => {
        clearTimeout(logTimer);
        this.logger?.error('RabbitMQ connection failed: ' + e.message);
        throw e;
      })
      .then(() => {
        clearTimeout(logTimer);
        this.logger?.log(`RabbitMQ connection established`);
      });
  }

  /**
   * Called by NestJS at application shutdown. Closes the connection.
   *
   * @returns A promise that resolves when the connection is closed.
   */
  onApplicationShutdown() {
    return this.client.close();
  }
}
