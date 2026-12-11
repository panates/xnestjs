import assert from 'node:assert';
import * as crypto from 'node:crypto';
import {
  type DynamicModule,
  Inject,
  Logger,
  type LoggerService,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
  type Provider,
} from '@nestjs/common';
import {
  ElasticsearchModule,
  ElasticsearchService,
} from '@nestjs/elasticsearch';
import colors from 'ansi-colors';
import {
  ELASTICSEARCH_CONNECTION_OPTIONS,
  ELASTICSEARCH_MODULE_ID,
} from './constants.js';
import { getElasticsearchConfig } from './get-elasticsearch-config.js';
import type {
  ElasticsearchConnectionOptions,
  ElasticsearchModuleAsyncOptions,
  ElasticsearchModuleOptions,
} from './types.js';

const CLIENT_TOKEN = Symbol('CLIENT_TOKEN');

/**
 * Module that creates and owns the Elasticsearch client. Use
 * `ElasticsearchModule` instead; it imports this module for you.
 */
export class ElasticsearchCoreModule
  implements OnApplicationShutdown, OnApplicationBootstrap
{
  /**
   * Builds the module with options known at startup. Environment variables
   * are read when this method runs.
   *
   * @param moduleOptions - Module options.
   * @returns The dynamic module.
   */
  static forRoot(moduleOptions: ElasticsearchModuleOptions): DynamicModule {
    const connectionOptions = getElasticsearchConfig(
      moduleOptions.useValue || {},
      moduleOptions.envPrefix,
    );
    return this._createDynamicModule(moduleOptions, {
      providers: [
        {
          provide: ELASTICSEARCH_CONNECTION_OPTIONS,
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
  static forRootAsync(
    asyncOptions: ElasticsearchModuleAsyncOptions,
  ): DynamicModule {
    assert.ok(asyncOptions.useFactory, 'useFactory is required');
    return this._createDynamicModule(asyncOptions, {
      imports: asyncOptions.imports,
      providers: [
        {
          provide: ELASTICSEARCH_CONNECTION_OPTIONS,
          inject: asyncOptions.inject,
          useFactory: async (...args) => {
            const opts = await asyncOptions.useFactory!(...args);
            return getElasticsearchConfig(opts, asyncOptions.envPrefix);
          },
        },
      ],
    });
  }

  private static _createDynamicModule(
    opts: ElasticsearchModuleOptions | ElasticsearchModuleAsyncOptions,
    metadata: Partial<DynamicModule> & { providers: Provider[] },
  ) {
    const token = opts.token ?? ElasticsearchService;
    const logger =
      typeof opts.logger === 'string' ? new Logger(opts.logger) : opts.logger;
    // The connection options provider lives in one inner module that both this
    // module and the client module of `@nestjs/elasticsearch` import. Nest
    // creates that module once, so useFactory runs once and every consumer gets
    // the same options object the client was built from.
    class InnerProvidersModule {}
    const optionsModule: DynamicModule = {
      module: InnerProvidersModule,
      imports: metadata.imports,
      providers: metadata.providers,
      exports: [ELASTICSEARCH_CONNECTION_OPTIONS],
    };
    const exports: any[] = [optionsModule, ...(metadata.exports ?? [])];
    const providers: Provider[] = [
      {
        provide: Logger,
        useValue: logger,
      },
      {
        provide: CLIENT_TOKEN,
        useExisting: ElasticsearchService,
      },
      {
        provide: ELASTICSEARCH_MODULE_ID,
        useValue: crypto.randomUUID(),
      },
    ];
    if (token !== ElasticsearchService) {
      exports.push(token);
      providers.push({
        provide: token,
        useExisting: ElasticsearchService,
      });
    } else exports.push(ElasticsearchModule);

    return {
      global: opts.global,
      module: ElasticsearchCoreModule,
      providers,
      imports: [
        optionsModule,
        ElasticsearchModule.registerAsync({
          imports: [optionsModule],
          inject: [ELASTICSEARCH_CONNECTION_OPTIONS],
          useFactory: async (
            connectionOptions: ElasticsearchConnectionOptions,
          ) => {
            return connectionOptions as any;
          },
        }),
      ],
      exports,
    } as DynamicModule;
  }

  constructor(
    @Inject(CLIENT_TOKEN)
    protected client: ElasticsearchService,
    @Inject(Logger)
    private logger: LoggerService,
    @Inject(ELASTICSEARCH_CONNECTION_OPTIONS)
    private connectionOptions: ElasticsearchConnectionOptions,
  ) {
    this.logger = logger || new Logger('Elastic');
  }

  /**
   * Pings Elasticsearch at application startup, unless `lazyConnect` is
   * `true`. Logs the result.
   *
   * @throws The ping error when Elasticsearch cannot be reached, which stops
   *   the application startup.
   */
  async onApplicationBootstrap() {
    const options = this.connectionOptions;
    if (options.lazyConnect) return;
    const nodes = options.node || options.nodes;
    const logTimer = setTimeout(() => {
      this.logger?.verbose?.(
        `Waiting to connect to ElasticSearch [${colors.blue(String(nodes))}]`,
      );
    }, 1000);
    Logger.flush();
    await this.client
      .ping({})
      .catch(e => {
        clearTimeout(logTimer);
        this.logger.error('ElasticSearch connection failed: ' + e.message);
        throw e;
      })
      .then(() => {
        clearTimeout(logTimer);
        this.logger?.log(`ElasticSearch connection established`);
      });
  }

  /**
   * Closes the client when the application shuts down.
   *
   * @returns A promise that resolves when the client is closed.
   */
  onApplicationShutdown() {
    return this.client.close();
  }
}
