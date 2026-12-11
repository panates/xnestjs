import type { S3ClientConfig } from '@aws-sdk/client-s3';
import type { InjectionToken, Logger, ModuleMetadata } from '@nestjs/common';

/**
 * Connection settings for the S3 provider. This is the `S3ClientConfig` of
 * `@aws-sdk/client-s3`, passed to `new S3Client()` as it is, so every AWS SDK
 * option works here (`region`, `endpoint`, `credentials`, `forcePathStyle`,
 * `requestHandler` and the rest).
 *
 * @example
 * Amazon S3, with credentials from the AWS default chain:
 * ```ts
 * const s3: S3Config = { region: 'eu-central-1' };
 * ```
 *
 * @example
 * An S3-compatible server such as MinIO:
 * ```ts
 * const s3: S3Config = {
 *   endpoint: 'http://localhost:9000',
 *   region: 'us-east-1',
 *   forcePathStyle: true,
 *   credentials: { accessKeyId: 'key', secretAccessKey: 'secret' },
 * };
 * ```
 */
export type S3Config = S3ClientConfig;

/**
 * Name of a storage backend. Only `s3` is supported.
 */
export type StorageProvider = 's3'; // | 'gs';

/**
 * Options that select the S3 provider. It works with Amazon S3 and with
 * S3-compatible servers such as MinIO.
 */
export interface S3StorageOptions {
  /**
   * Selects the S3 provider. Read from the `STORAGE_PROVIDER` env variable
   * (with the default prefix) when not set.
   */
  provider: 's3';
  /**
   * AWS SDK client settings. A setting that is not given here is read from its
   * env variable: `STORAGE_S3_REGION`, `STORAGE_S3_ENDPOINT`,
   * `STORAGE_S3_FORCE_PATH_STYLE`, `STORAGE_S3_ACCELERATE`, and
   * `STORAGE_S3_ACCESS_KEY`, `STORAGE_S3_SECRET_KEY` and
   * `STORAGE_S3_SESSION_TOKEN` for `credentials`. Settings that are still
   * missing come from the AWS SDK itself (for example `AWS_REGION` and the
   * default credential chain). Change the `STORAGE_` prefix with the
   * `envPrefix` module option.
   */
  s3: S3Config;
  /**
   * Size in bytes of each part when a stream or file is uploaded in parts.
   * Read from `STORAGE_S3_PART_SIZE` when not set. The AWS SDK default
   * (5 MiB, also the smallest allowed size) is used when neither is set.
   */
  partSize?: number;
}

// /**
//  * Google Cloud Storage
//  */
// export interface GSStorageOptions {
//   provider: 'gs';
//   gs: {};
// }

/**
 * Options that select a storage provider and hold its connection settings.
 */
export type StorageOptions = S3StorageOptions; // | GSStorageOptions;

/**
 * Options for `StorageModule.forRoot()`.
 */
export interface StorageModuleOptions extends BaseModuleOptions {
  /**
   * Provider and connection settings. Fields that are not set here are read from
   * env variables. If it is left out, all settings come from env variables.
   */
  useValue?: StorageOptions;
}

/**
 * Options for `StorageModule.forRootAsync()`.
 */
export interface StorageModuleAsyncOptions
  extends BaseModuleOptions, Pick<ModuleMetadata, 'imports'> {
  /**
   * Function that returns the provider and connection settings, or a promise of
   * them. It gets the providers listed in `inject` as arguments. Fields that it
   * does not set are read from env variables.
   */
  useFactory: (...args: any[]) => Promise<StorageOptions> | StorageOptions;
  /**
   * Providers to pass to `useFactory`, in order. The modules that export them
   * must be listed in `imports`.
   */
  inject?: any[];
}

interface BaseModuleOptions {
  /**
   * Injection token of the connection. The `StorageConnection` class by default.
   * Set it to register more than one connection.
   */
  token?: InjectionToken;
  /**
   * Prefix of the env variables to read settings from. `STORAGE_` by default.
   */
  envPrefix?: string;
  /**
   * A `Logger`, or a context name to create a new `Logger` with.
   * It has no effect yet: the storage module does not log anything.
   */
  // Registered as the Logger provider in StorageCoreModule for later use.
  logger?: Logger | string;
  /**
   * If `true`, the module is global and every module can inject the connection.
   */
  global?: boolean;
}

/**
 * Custom metadata of an object, as key-value pairs.
 */
export type FileMetadata = Record<string, any>;

/**
 * Information about a stored object.
 */
export interface ObjectInfo {
  /** File name given in `PutObjectOptions.originalName` when the object was stored. */
  originalName?: string;
  /** MIME type of the object, from the `Content-Type` header. */
  contentType?: string;
  /** Value of the `Content-Language` header, such as `en`. */
  contentLanguage?: string;
  /** Value of the `Content-Encoding` header, such as `gzip`. */
  contentEncoding?: string;
  /** Size of the object in bytes. */
  size: number;
  /** Entity tag of the object, without quotes. */
  etag: string;
  /** Time the object was last changed. */
  lastModified: Date;
  /**
   * Custom metadata of the object (the `x-amz-meta-*` headers without the
   * prefix), with keys in lower case. `originalName` is not repeated here.
   */
  metadata: Record<string, any>;
}

/**
 * Options for storing an object.
 */
export interface PutObjectOptions {
  /** File name to keep with the object. `getObjectInfo()` returns it as `originalName`. */
  originalName?: string;
  /**
   * MIME type of the object. When you upload a file by path and leave this out,
   * the type is guessed from the file extension.
   */
  contentType?: string;
  /** Value of the `Content-Language` header, such as `en`. */
  contentLanguage?: string;
  /** Value of the `Content-Encoding` header, such as `gzip`. */
  contentEncoding?: string;
  /** Custom metadata to store with the object. */
  metadata?: FileMetadata;
}

/**
 * Options for creating a signed URL.
 */
export interface SignedUrlOptions {
  /** How long the link stays valid, in seconds. 300 (5 minutes) by default. */
  expires?: number;
}

/**
 * Options for creating a signed download URL.
 */
export interface GetObjectSignedUrlOptions extends SignedUrlOptions {}
