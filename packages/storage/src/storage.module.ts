import { type DynamicModule, Module } from '@nestjs/common';
import { StorageCoreModule } from './storage-core.module.js';
import type {
  StorageModuleAsyncOptions,
  StorageModuleOptions,
} from './types.js';

/**
 * NestJS module that provides a `StorageConnection` for file storage.
 * Register it once with `forRoot()` or `forRootAsync()`. The module that imports
 * it can inject the connection; set `global: true` to make it available to every
 * module.
 */
@Module({})
export class StorageModule {
  /**
   * Registers a storage connection with static options. Settings that are not
   * given are read from env variables (prefix `STORAGE_` by default) when this
   * method is called.
   *
   * @param options - Module and connection options.
   * @returns The dynamic module to put in `imports`.
   * @throws Error if no provider is set in options or env, or the provider is
   * not supported.
   * @example
   * ```ts
   * StorageModule.forRoot({
   *   global: true,
   *   useValue: {
   *     provider: 's3',
   *     s3: { endPoint: 'play.min.io', accessKey: 'key', secretKey: 'secret' },
   *   },
   * });
   * ```
   */
  static forRoot(options?: StorageModuleOptions): DynamicModule {
    const coreModule = StorageCoreModule.forRoot(options || {});
    return {
      module: StorageModule,
      imports: [coreModule],
      exports: [coreModule],
    };
  }

  /**
   * Registers a storage connection with options from a factory, for example
   * from a config service. Settings that the factory does not return are read
   * from env variables during application start.
   *
   * @param options - Module options and the options factory.
   * @returns The dynamic module to put in `imports`.
   * @throws AssertionError if `useFactory` is missing.
   * @example
   * ```ts
   * StorageModule.forRootAsync({
   *   imports: [ConfigModule],
   *   inject: [ConfigService],
   *   useFactory: (config: ConfigService) => ({
   *     provider: 's3',
   *     s3: { endPoint: config.get('S3_ENDPOINT') },
   *   }),
   * });
   * ```
   */
  static forRootAsync(options: StorageModuleAsyncOptions): DynamicModule {
    const coreModule = StorageCoreModule.forRootAsync(options);
    return {
      module: StorageModule,
      imports: [coreModule],
      exports: [coreModule],
    };
  }
}
