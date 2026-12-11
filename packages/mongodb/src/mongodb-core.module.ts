import * as assert from 'node:assert';
import * as crypto from 'node:crypto';
import { omit } from '@jsopen/objects';
import {
  type DynamicModule,
  Inject,
  Logger,
  type LoggerService,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
  Optional,
  type Provider,
} from '@nestjs/common';
import colors from 'ansi-colors';
import { Db, MongoClient, type MongoClientOptions } from 'mongodb';
import { MONGODB_CONNECTION_OPTIONS, MONGODB_MODULE_ID } from './constants.js';
import { getMongodbConfig } from './get-mongodb-config.js';
import type {
  MongodbConnectionOptions,
  MongodbModuleAsyncOptions,
  MongodbModuleOptions,
} from './types.js';

const CLIENT_TOKEN = Symbol('CLIENT_TOKEN');

/**
 * Module that creates and owns the `MongoClient`. Use `MongodbModule`
 * instead; it imports this module for you.
 */
export class MongodbCoreModule
  implements OnApplicationShutdown, OnApplicationBootstrap
{
  /**
   * Builds the module with options known at startup. Environment variables
   * are read when this method runs.
   *
   * @param moduleOptions - Module options.
   * @returns The dynamic module.
   */
  static forRoot(moduleOptions: MongodbModuleOptions): DynamicModule {
    const connectionOptions = getMongodbConfig(
      moduleOptions.useValue || {},
      moduleOptions.envPrefix,
    );
    return this._createDynamicModule(moduleOptions, {
      global: moduleOptions.global,
      providers: [
        {
          provide: MONGODB_CONNECTION_OPTIONS,
          useValue: connectionOptions,
        },
      ],
    });
  }

  /**
   * Builds the module with options made by `useFactory`. Environment
   * variables are read after the factory runs.
   *
   * @param asyncOptions - Module options with `useFactory`.
   * @returns The dynamic module.
   * @throws `AssertionError` when `useFactory` is not given.
   */
  static forRootAsync(asyncOptions: MongodbModuleAsyncOptions): DynamicModule {
    assert.ok(asyncOptions.useFactory, 'useFactory is required');
    return this._createDynamicModule(asyncOptions, {
      global: asyncOptions.global,
      imports: asyncOptions.imports,
      providers: [
        {
          provide: MONGODB_CONNECTION_OPTIONS,
          inject: asyncOptions.inject,
          useFactory: async (...args) => {
            const opts = await asyncOptions.useFactory!(...args);
            return getMongodbConfig(opts, asyncOptions.envPrefix);
          },
        },
      ],
    });
  }

  private static _createDynamicModule(
    opts: MongodbModuleOptions | MongodbModuleAsyncOptions,
    metadata: Partial<DynamicModule> & { providers: Provider[] },
  ) {
    const token = opts.token ?? MongoClient;
    const dbToken = opts.dbToken ?? Db;
    const providers: Provider[] = [
      ...metadata.providers,
      {
        provide: token,
        inject: [MONGODB_CONNECTION_OPTIONS],
        useFactory: async (
          connectionOptions: MongodbConnectionOptions,
        ): Promise<MongoClient> => {
          const mongoOptions = omit(connectionOptions, [
            'url',
            'database',
            'lazyConnect',
          ]) as MongoClientOptions;
          if (mongoOptions.auth && !mongoOptions.auth?.username)
            delete mongoOptions.auth;
          return new MongoClient(connectionOptions.url!, mongoOptions);
        },
      },
      {
        provide: dbToken,
        inject: [token, MONGODB_CONNECTION_OPTIONS],
        useFactory: async (
          client: MongoClient,
          connectionOptions: MongodbConnectionOptions,
        ) => {
          return connectionOptions.database
            ? client.db(connectionOptions.database)
            : undefined;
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
        provide: MONGODB_MODULE_ID,
        useValue: crypto.randomUUID(),
      },
    ];
    return {
      module: MongodbCoreModule,
      ...metadata,
      providers,
      exports: [
        ...(metadata.exports ?? []),
        MONGODB_CONNECTION_OPTIONS,
        token,
        dbToken,
      ],
    } as DynamicModule;
  }

  constructor(
    @Inject(CLIENT_TOKEN)
    protected client: MongoClient,
    @Inject(MONGODB_CONNECTION_OPTIONS)
    private connectionOptions: MongodbConnectionOptions,
    @Optional()
    @Inject(Logger)
    private logger?: LoggerService,
  ) {
    this.logger = logger || new Logger('MongoDB');
  }

  /**
   * Connects to MongoDB at application startup, unless `lazyConnect` is
   * `true`. Logs the result.
   *
   * @returns A promise that resolves when connected, or nothing when
   *   `lazyConnect` is `true`.
   * @throws The connection error when MongoDB cannot be reached, which stops
   *   the application startup.
   */
  onApplicationBootstrap() {
    const options = this.connectionOptions;
    if (options.lazyConnect) return;

    Logger.flush();
    const logTimer = setTimeout(() => {
      this.logger?.verbose?.(
        `Waiting to connect to MongoDB [${colors.blue(options.url!)}]`,
      );
    }, 1000);
    return this.client
      .connect()
      .catch(e => {
        clearTimeout(logTimer);
        this.logger?.error('MongoDB connection failed: ' + e.message);
        throw e;
      })
      .then(() => {
        clearTimeout(logTimer);
        this.logger?.log(`MongoDB connection established`);
      });
  }

  /**
   * Closes the client when the application shuts down. The close is forced,
   * so operations still running are stopped.
   *
   * @returns A promise that resolves when the client is closed.
   */
  onApplicationShutdown() {
    return this.client.close(true);
  }
}
