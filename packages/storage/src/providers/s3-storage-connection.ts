import { Buffer } from 'buffer';
import * as Minio from 'minio';
import { Readable } from 'stream';
import { StorageConnection } from '../services/storage-connection.js';
import type {
  GetObjectSignedUrlOptions,
  ObjectInfo,
  PutObjectOptions,
  S3Config,
} from '../types.js';

/**
 * Storage connection for Amazon S3 and S3-compatible servers such as MinIO.
 * It uses the `minio` client. `StorageModule` creates it when the provider is `s3`.
 */
export class S3StorageConnection extends StorageConnection {
  /** Always `s3`. */
  readonly provider = 's3';
  /** Connection settings the `minio` client was created with. */
  readonly config: S3Config;
  private _client: Minio.Client;

  constructor(config: S3Config) {
    super();
    this.config = config;
    this._client = new Minio.Client(config);
    this._client.setRequestOptions({
      rejectUnauthorized: config.rejectUnauthorized,
    });
  }

  /**
   * Stores an object. A string `source` is the path of a local file to upload;
   * its content type is guessed from the file extension if
   * `options.contentType` is not set. An object with the same name is replaced.
   *
   * @param bucketName - Name of the bucket.
   * @param objectName - Name (key) of the object.
   * @param source - A buffer, a readable stream, or a local file path.
   * @param options - Content type, original file name and custom metadata.
   * @returns A promise that resolves when the upload is done.
   */
  async putObject(
    bucketName: string,
    objectName: string,
    source: Buffer | Readable | string,
    options?: PutObjectOptions,
  ): Promise<void> {
    const meta = options ? updateMetadata(options?.metadata, options) : {};
    if (typeof source === 'string')
      await this._client.fPutObject(bucketName, objectName, source, meta);
    else
      await this._client.putObject(
        bucketName,
        objectName,
        source,
        undefined,
        meta,
      );
  }

  /**
   * Gets the size, content type and metadata of an object without its content.
   *
   * @param bucketName - Name of the bucket.
   * @param objectName - Name (key) of the object.
   * @returns Information about the object. Custom metadata keys are in lower
   * case, without the `x-amz-meta-` prefix.
   * @throws Rejects if the object does not exist.
   */
  async getObjectInfo(
    bucketName: string,
    objectName: string,
  ): Promise<ObjectInfo> {
    const o = await this._client.statObject(bucketName, objectName);
    const inf: ObjectInfo = {
      size: o.size,
      etag: o.etag,
      lastModified: o.lastModified,
      metadata: o.metaData,
    };
    if (inf.metadata) {
      // minio returns header names in lower case, so match them case-insensitively
      const meta = inf.metadata;
      removeKey(meta, 'content-length');
      removeKey(meta, 'last-modified');
      const contentType = removeKey(meta, 'content-type');
      if (contentType) inf.contentType = contentType;
      const contentLanguage = removeKey(meta, 'content-language');
      if (contentLanguage) inf.contentLanguage = contentLanguage;
      const contentEncoding = removeKey(meta, 'content-encoding');
      if (contentEncoding) inf.contentEncoding = contentEncoding;
      const originalName = removeKey(meta, 'content-name');
      if (originalName) inf.originalName = originalName;
    }
    return inf;
  }

  /**
   * Deletes an object.
   *
   * @param bucketName - Name of the bucket.
   * @param objectName - Name (key) of the object.
   * @returns A promise that resolves when the object is deleted.
   */
  async removeObject(bucketName: string, objectName: string): Promise<void> {
    await this._client.removeObject(bucketName, objectName);
  }

  /**
   * Downloads an object to a local file. Missing folders in the path are
   * created and an existing file is replaced.
   *
   * @param bucketName - Name of the bucket.
   * @param objectName - Name (key) of the object.
   * @param filePath - Path of the local file to write.
   * @returns A promise that resolves when the file is written.
   * @throws Rejects if the object does not exist.
   */
  // minio writes to "<filePath>.<etag>.part.minio" first, resumes from it if
  // present, then renames it to filePath.
  async getFile(
    bucketName: string,
    objectName: string,
    filePath: string,
  ): Promise<void> {
    await this._client.fGetObject(bucketName, objectName, filePath);
  }

  /**
   * Opens an object for reading.
   *
   * @param bucketName - Name of the bucket.
   * @param objectName - Name (key) of the object.
   * @returns A readable stream of the object content.
   * @throws Rejects if the object does not exist.
   */
  getObject(bucketName: string, objectName: string): Promise<Readable> {
    return this._client.getObject(bucketName, objectName);
  }

  /**
   * Creates a signed URL that anyone can use to download the object, until it
   * expires.
   *
   * @param bucketName - Name of the bucket.
   * @param objectName - Name (key) of the object.
   * @param options - `expires` sets how long the URL is valid, in seconds.
   * 300 (5 minutes) by default. At most 604800 (7 days).
   * @returns The signed URL.
   * @throws Rejects if `expires` is less than 1 (other than 0) or more than
   * 7 days, or if the connection has no credentials. When `region` is not set
   * in the config, the bucket region is first asked from the server, so the
   * call can also reject on network errors or a missing bucket.
   */
  // `expires: 0` also falls back to 300, because of the `||`.
  presignedGetObject(
    bucketName: string,
    objectName: string,
    options?: GetObjectSignedUrlOptions,
  ): Promise<string> {
    const expires = options?.expires || 5 * 60; // 5 minutes, in seconds
    return this._client.presignedGetObject(bucketName, objectName, expires);
  }
}

function updateMetadata(meta: any, options: PutObjectOptions): any {
  if (!options) return meta;
  const newMeta = { ...meta };
  if (options.contentType) {
    removeKey(newMeta, 'content-type');
    newMeta['Content-Type'] = options.contentType;
  }
  if (options.contentLanguage) {
    removeKey(newMeta, 'content-language');
    newMeta['Content-Language'] = options.contentLanguage;
  }
  if (options.contentEncoding) {
    removeKey(newMeta, 'content-encoding');
    newMeta['Content-Encoding'] = options.contentEncoding;
  }
  if (options.originalName) {
    removeKey(newMeta, 'content-name');
    newMeta['Content-Name'] = options.originalName;
  }
  return newMeta;
}

/** Removes a key matched case-insensitively and returns its value */
function removeKey(obj: any, key: string): any {
  key = key.toLowerCase();
  const k = Object.keys(obj).find(x => x.toLowerCase() === key);
  if (!k) return;
  const value = obj[k];
  delete obj[k];
  return value;
}
