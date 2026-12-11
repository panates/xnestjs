import type { Buffer } from 'buffer';
import type { Readable } from 'stream';
import type {
  GetObjectSignedUrlOptions,
  ObjectInfo,
  PutObjectOptions,
  StorageProvider,
} from '../types.js';
import { StorageBucket } from './storage-bucket.js';

/**
 * Connection to a storage backend. Inject it with the `StorageConnection` class,
 * or with the `token` given in the module options.
 *
 * @example
 * ```ts
 * constructor(private readonly storage: StorageConnection) {}
 *
 * async upload(data: Buffer) {
 *   await this.storage.putObject('my-bucket', 'reports/today.pdf', data, {
 *     contentType: 'application/pdf',
 *   });
 * }
 * ```
 */
export abstract class StorageConnection {
  /** Name of the storage backend, such as `s3`. */
  abstract readonly provider: StorageProvider;
  /** Connection settings the connection was created with. */
  abstract readonly config: any;

  /**
   * Returns a helper for one bucket, so you do not pass the bucket name to
   * every call. It does not check that the bucket exists.
   *
   * @param bucketName - Name of the bucket.
   * @returns A new `StorageBucket` for the bucket.
   */
  getBucket(bucketName: string): StorageBucket {
    return new StorageBucket(this, bucketName);
  }

  /**
   * Stores an object from a buffer. An object with the same name is replaced.
   *
   * @param bucketName - Name of the bucket.
   * @param objectName - Name (key) of the object.
   * @param buffer - Content of the object.
   * @param options - Content type, original file name and custom metadata.
   * @returns A promise that resolves when the upload is done.
   */
  abstract putObject(
    bucketName: string,
    objectName: string,
    buffer: Buffer,
    options?: PutObjectOptions,
  ): Promise<void>;
  /**
   * Stores an object from a readable stream. The stream is read to its end.
   * An object with the same name is replaced.
   *
   * @param bucketName - Name of the bucket.
   * @param objectName - Name (key) of the object.
   * @param stream - Stream of the object content.
   * @param options - Content type, original file name and custom metadata.
   * @returns A promise that resolves when the upload is done.
   */
  abstract putObject(
    bucketName: string,
    objectName: string,
    stream: Readable,
    options?: PutObjectOptions,
  ): Promise<void>;
  /**
   * Uploads a local file as an object. An object with the same name is
   * replaced. If `options.contentType` is not set, the S3 provider guesses it
   * from the file extension.
   *
   * @param bucketName - Name of the bucket.
   * @param objectName - Name (key) of the object.
   * @param filePath - Path of the local file to upload.
   * @param options - Content type, original file name and custom metadata.
   * @returns A promise that resolves when the upload is done.
   */
  abstract putObject(
    bucketName: string,
    objectName: string,
    filePath: string,
    options?: PutObjectOptions,
  ): Promise<void>;
  /**
   * Stores an object. A string `source` is the path of a local file to upload.
   *
   * @param bucketName - Name of the bucket.
   * @param objectName - Name (key) of the object.
   * @param source - A buffer, a readable stream, or a local file path.
   * @param options - Content type, original file name and custom metadata.
   * @returns A promise that resolves when the upload is done.
   */
  abstract putObject(
    bucketName: string,
    objectName: string,
    source: Buffer | Readable | string,
    options?: PutObjectOptions,
  ): Promise<void>;

  /**
   * Gets the size, content type and metadata of an object without its content.
   *
   * @param bucketName - Name of the bucket.
   * @param objectName - Name (key) of the object.
   * @returns Information about the object. Values given in `PutObjectOptions`
   * come back in their own fields; custom metadata is in `metadata`.
   * @throws Rejects if the object does not exist.
   */
  abstract getObjectInfo(
    bucketName: string,
    objectName: string,
  ): Promise<ObjectInfo>;

  /**
   * Deletes an object.
   *
   * @param bucketName - Name of the bucket.
   * @param objectName - Name (key) of the object.
   * @returns A promise that resolves when the object is deleted.
   */
  abstract removeObject(bucketName: string, objectName: string): Promise<void>;

  /**
   * Downloads an object to a local file. Missing folders in the path are created
   * and an existing file is replaced.
   *
   * @param bucketName - Name of the bucket.
   * @param objectName - Name (key) of the object.
   * @param filePath - Path of the local file to write.
   * @returns A promise that resolves when the file is written.
   * @throws Rejects if the object does not exist.
   */
  abstract getFile(
    bucketName: string,
    objectName: string,
    filePath: string,
  ): Promise<void>;

  /**
   * Opens an object for reading.
   *
   * @param bucketName - Name of the bucket.
   * @param objectName - Name (key) of the object.
   * @returns A readable stream of the object content.
   * @throws Rejects if the object does not exist.
   */
  abstract getObject(bucketName: string, objectName: string): Promise<Readable>;

  /**
   * Creates a signed URL that anyone can use to download the object, until it
   * expires. The object does not have to exist yet.
   *
   * @param bucketName - Name of the bucket.
   * @param objectName - Name (key) of the object.
   * @param options - `expires` sets how long the URL is valid, in seconds.
   * 300 (5 minutes) by default. The S3 provider accepts at most 604800 (7 days).
   * @returns The signed URL.
   * @throws Rejects if `expires` is less than 1 (other than 0) or more than
   * 7 days, or if the connection has no credentials. When `region` is not set
   * in the config, the bucket region is first asked from the server, so the
   * call can also reject on network errors or a missing bucket.
   */
  abstract presignedGetObject(
    bucketName: string,
    objectName: string,
    options?: GetObjectSignedUrlOptions,
  ): Promise<string>;
}
