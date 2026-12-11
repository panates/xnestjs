import type { DynamicModule } from '@nestjs/common';
import { MongodbCoreModule } from './mongodb-core.module.js';
import type {
  MongodbModuleAsyncOptions,
  MongodbModuleOptions,
} from './types.js';

/**
 * Nest module that registers a `MongoClient` and, when `database` is set,
 * its `Db`. Options come from code, from environment variables (prefix
 * `MONGODB_` by default), or both.
 *
 * The module that imports it can inject the client and the database. Set
 * `global: true` to make them available in every module.
 */
export class MongodbModule {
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
   *     MongodbModule.forRoot({
   *       useValue: { url: 'mongodb://localhost:27017', database: 'app' },
   *     }),
   *   ],
   * })
   * export class AppModule {}
   * ```
   */
  static forRoot(options?: MongodbModuleOptions): DynamicModule {
    const core = MongodbCoreModule.forRoot(options || {});
    return {
      module: MongodbModule,
      imports: [core],
      exports: [core],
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
   *     MongodbModule.forRootAsync({
   *       imports: [ConfigModule],
   *       inject: [ConfigService],
   *       useFactory: (config: ConfigService) => ({
   *         url: config.get('MONGODB_URL'),
   *         database: config.get('MONGODB_DATABASE'),
   *       }),
   *     }),
   *   ],
   * })
   * export class AppModule {}
   * ```
   */
  static forRootAsync(options: MongodbModuleAsyncOptions): DynamicModule {
    const core = MongodbCoreModule.forRootAsync(options);
    return {
      module: MongodbModule,
      imports: [core],
      exports: [core],
    };
  }
}
