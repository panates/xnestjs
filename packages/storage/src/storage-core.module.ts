import assert from 'node:assert';
import { type DynamicModule, Logger, type Provider } from '@nestjs/common';
import crypto from 'crypto';
import { STORAGE_MODULE_ID, STORAGE_OPTIONS } from './constants.js';
import { getStorageConfig } from './get-storage-config.js';
import { S3StorageConnection } from './providers/s3-storage-connection.js';
import { StorageConnection } from './services/storage-connection.js';
import type {
  S3StorageOptions,
  StorageModuleAsyncOptions,
  StorageModuleOptions,
  StorageOptions,
} from './types.js';

/**
 * Internal module that registers the storage connection.
 * Use `StorageModule` in your application instead.
 */
export class StorageCoreModule {
  /**
   * Creates the module from static options. Env variables are read right away.
   *
   * @param moduleOptions - Module and connection options.
   * @returns The dynamic module.
   * @throws Error if the provider is missing or not supported.
   */
  static forRoot(moduleOptions: StorageModuleOptions): DynamicModule {
    const connectionOptions = getStorageConfig(
      moduleOptions.useValue || {},
      moduleOptions.envPrefix,
    );
    return this._createDynamicModule(moduleOptions, {
      global: moduleOptions.global,
      providers: [
        {
          provide: STORAGE_OPTIONS,
          useValue: connectionOptions,
        },
      ],
    });
  }

  /**
   * Creates the module with options from a factory. Env variables are read when
   * the factory has run, during application start.
   *
   * @param asyncOptions - Module options and the options factory.
   * @returns The dynamic module.
   * @throws AssertionError if `useFactory` is missing.
   */
  static forRootAsync(asyncOptions: StorageModuleAsyncOptions): DynamicModule {
    // useFactory is required by the type; this check is for JavaScript callers.
    assert.ok(asyncOptions.useFactory, 'useFactory is required');
    return this._createDynamicModule(asyncOptions, {
      global: asyncOptions.global,
      providers: [
        {
          provide: STORAGE_OPTIONS,
          inject: asyncOptions.inject,
          useFactory: async (...args) => {
            const opts = await asyncOptions.useFactory(...args);
            return getStorageConfig(opts, asyncOptions.envPrefix);
          },
        },
      ],
    });
  }

  private static _createDynamicModule(
    opts: StorageModuleOptions | StorageModuleAsyncOptions,
    metadata: Partial<DynamicModule> & { providers: Provider[] },
  ) {
    const token = opts.token ?? StorageConnection;
    const providers: Provider[] = [
      ...metadata.providers,
      {
        provide: token,
        inject: [STORAGE_OPTIONS],
        useFactory: async (
          storageOptions: StorageOptions,
        ): Promise<S3StorageConnection> => {
          if (storageOptions.provider === 's3') {
            const s3Options = storageOptions as S3StorageOptions;
            return new S3StorageConnection(s3Options.s3, s3Options.partSize);
          }
          /* c8 ignore next */
          throw new Error(
            `Unknown Storage provider (${storageOptions.provider})`,
          );
        },
      },
      {
        provide: Logger,
        useValue:
          typeof opts.logger === 'string'
            ? new Logger(opts.logger)
            : opts.logger,
      },
      {
        provide: STORAGE_MODULE_ID,
        useValue: crypto.randomUUID(),
      },
    ];
    return {
      global: opts.global,
      module: StorageCoreModule,
      imports: (opts as StorageModuleAsyncOptions).imports,
      ...metadata,
      providers,
      exports: [STORAGE_OPTIONS, token, ...(metadata.exports ?? [])],
    } as DynamicModule;
  }
}
