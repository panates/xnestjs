import type { Buffer } from 'buffer';
import type { Readable } from 'stream';
import type {
  GetObjectSignedUrlOptions,
  ObjectInfo,
  PutObjectOptions,
} from '../types.js';
import type { StorageConnection } from './storage-connection.js';

/**
 * Works on the objects of one bucket. Each method calls the same method of the
 * connection with this bucket name. Get one with `StorageConnection.getBucket()`.
 *
 * @example
 * ```ts
 * const bucket = connection.getBucket('photos');
 * await bucket.putObject('cat.jpg', '/tmp/cat.jpg');
 * const url = await bucket.presignedGetObject('cat.jpg', { expires: 60 });
 * ```
 */
export class StorageBucket {
  constructor(
    private _connection: StorageConnection,
    private _bucketName: string,
  ) {}

  /**
   * Stores an object in the bucket. An object with the same name is replaced.
   *
   * @param objectName - Name (key) of the object.
   * @param buffer - Content as a `Buffer` or a readable stream, or the path of a
   * local file to upload.
   * @param options - Content type, original file name and custom metadata.
   * @returns A promise that resolves when the upload is done.
   */
  putObject(
    objectName: string,
    buffer: Buffer | Readable | string,
    options?: PutObjectOptions,
  ): Promise<void> {
    return this._connection.putObject(
      this._bucketName,
      objectName,
      buffer,
      options,
    );
  }

  /**
   * Gets the size, content type and metadata of an object without its content.
   *
   * @param objectName - Name (key) of the object.
   * @returns Information about the object.
   * @throws Rejects if the object does not exist.
   */
  getObjectInfo(objectName: string): Promise<ObjectInfo> {
    return this._connection.getObjectInfo(this._bucketName, objectName);
  }

  /**
   * Deletes an object from the bucket.
   *
   * @param objectName - Name (key) of the object.
   * @returns A promise that resolves when the object is deleted.
   */
  removeObject(objectName: string): Promise<void> {
    return this._connection.removeObject(this._bucketName, objectName);
  }

  /**
   * Downloads an object to a local file. Missing folders in the path are created
   * and an existing file is replaced.
   *
   * @param objectName - Name (key) of the object.
   * @param filePath - Path of the local file to write.
   * @returns A promise that resolves when the file is written.
   * @throws Rejects if the object does not exist.
   */
  getFile(objectName: string, filePath: string): Promise<void> {
    return this._connection.getFile(this._bucketName, objectName, filePath);
  }

  /**
   * Opens an object for reading.
   *
   * @param objectName - Name (key) of the object.
   * @returns A readable stream of the object content.
   * @throws Rejects if the object does not exist.
   */
  getObject(objectName: string): Promise<Readable> {
    return this._connection.getObject(this._bucketName, objectName);
  }

  /**
   * Creates a signed URL that anyone can use to download the object, until it
   * expires.
   *
   * @param objectName - Name (key) of the object.
   * @param options - `expires` sets how long the URL is valid, in seconds.
   * 300 (5 minutes) by default.
   * @returns The signed URL.
   * @throws Rejects if `expires` is out of range, or if the server cannot be
   * reached to find the bucket region.
   */
  presignedGetObject(
    objectName: string,
    options?: GetObjectSignedUrlOptions,
  ): Promise<string> {
    return this._connection.presignedGetObject(
      this._bucketName,
      objectName,
      options,
    );
  }
}
