import type { DynamicModule } from '@nestjs/common';
import { ElasticsearchCoreModule } from './elasticsearch-core.module.js';
import type {
  ElasticsearchModuleAsyncOptions,
  ElasticsearchModuleOptions,
} from './types.js';

/**
 * Nest module that registers an Elasticsearch client (`ElasticsearchService`
 * of `@nestjs/elasticsearch`). Options come from code, from environment
 * variables (prefix `ELASTIC_` by default), or both.
 *
 * Register it with `global: true` so other modules can inject the client.
 */
// This wrapper does not re-export the core module, so without `global: true`
// the importing module cannot inject the client.
export class ElasticsearchModule {
  /**
   * Registers the client with options known at startup.
   *
   * Environment variables are read when this method runs, so load them
   * before the module that calls it is evaluated.
   *
   * @param options - Module options. When left out, all settings come from
   *   environment variables and defaults.
   * @returns The dynamic module to put in `imports`.
   *
   * @example
   * ```ts
   * @Module({
   *   imports: [
   *     ElasticsearchModule.forRoot({
   *       global: true,
   *       useValue: { node: 'http://localhost:9200' },
   *     }),
   *   ],
   * })
   * export class AppModule {}
   * ```
   */
  static forRoot(options?: ElasticsearchModuleOptions): DynamicModule {
    return {
      module: ElasticsearchModule,
      imports: [ElasticsearchCoreModule.forRoot(options || {})],
    };
  }

  /**
   * Registers the client with options made by a factory, for example from
   * a config service. Environment variables are read after the factory runs.
   *
   * @param options - Module options with `useFactory` and its `inject` list.
   * @returns The dynamic module to put in `imports`.
   * @throws `AssertionError` when `useFactory` is not given.
   *
   * @example
   * ```ts
   * @Module({
   *   imports: [
   *     ElasticsearchModule.forRootAsync({
   *       global: true,
   *       inject: [ConfigService],
   *       useFactory: (config: ConfigService) => ({
   *         node: config.get('ELASTIC_NODE'),
   *       }),
   *     }),
   *   ],
   * })
   * export class AppModule {}
   * ```
   */
  static forRootAsync(options: ElasticsearchModuleAsyncOptions): DynamicModule {
    return {
      module: ElasticsearchModule,
      imports: [ElasticsearchCoreModule.forRootAsync(options)],
    };
  }
}
