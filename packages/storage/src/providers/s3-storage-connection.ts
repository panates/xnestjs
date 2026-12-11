import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, rename, rm } from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  type PutObjectCommandInput,
  S3Client,
} from '@aws-sdk/client-s3';
import { Upload } from '@aws-sdk/lib-storage';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import mime from 'mime-types';
import { StorageConnection } from '../services/storage-connection.js';
import type {
  GetObjectSignedUrlOptions,
  ObjectInfo,
  PutObjectOptions,
  S3Config,
} from '../types.js';

/** Metadata key that keeps `PutObjectOptions.originalName`. */
const ORIGINAL_NAME_KEY = 'content-name';

/**
 * Storage connection to Amazon S3 or an S3-compatible server, built on the AWS
 * SDK v3 (`@aws-sdk/client-s3`). The module creates it when the provider is
 * `s3`; you inject it as `StorageConnection`.
 *
 * @remarks
 * Errors are the AWS SDK errors as they are, for example `NoSuchKey` from
 * `getObject` and `NotFound` from `getObjectInfo` when the object is missing.
 */
export class S3StorageConnection extends StorageConnection {
  /** Always `s3`. */
  readonly provider = 's3';
  /** The AWS SDK client settings the connection was created with. */
  readonly config: S3Config;
  /**
   * The AWS SDK client. Use it for S3 operations that this connection does not
   * cover.
   */
  readonly client: S3Client;
  /** Part size in bytes for uploads in parts, or `undefined` for the SDK default. */
  readonly partSize?: number;

  /**
   * @param config - AWS SDK client settings, passed to `new S3Client()`.
   * @param partSize - Part size in bytes for uploads in parts.
   */
  constructor(config: S3Config, partSize?: number) {
    super();
    this.config = config;
    this.partSize = partSize;
    this.client = new S3Client(config);
  }

  /**
   * Stores an object from a buffer, a readable stream or a local file path.
   * A buffer is sent in one request. A stream or a file is sent with the
   * multipart `Upload` of `@aws-sdk/lib-storage`, so its length need not be
   * known. For a file path without `options.contentType`, the type is guessed
   * from the file extension.
   *
   * @param bucketName - Name of the bucket.
   * @param objectName - Key of the object.
   * @param source - Content as a buffer or a stream, or the path of a local file.
   * @param options - Content headers, original name and custom metadata.
   * @returns A promise that resolves when the upload is done.
   */
  async putObject(
    bucketName: string,
    objectName: string,
    source: Buffer | Readable | string,
    options?: PutObjectOptions,
  ): Promise<void> {
    const params: PutObjectCommandInput = {
      Bucket: bucketName,
      Key: objectName,
      ...toHeaders(options),
    };
    if (Buffer.isBuffer(source)) {
      await this.client.send(new PutObjectCommand({ ...params, Body: source }));
      return;
    }
    if (typeof source === 'string') {
      if (!params.ContentType) {
        const type = mime.lookup(source);
        if (type) params.ContentType = type;
      }
      source = createReadStream(source);
    }
    await new Upload({
      client: this.client,
      params: { ...params, Body: source },
      partSize: this.partSize,
    }).done();
  }

  /**
   * Reads the size, dates, content headers and metadata of an object without
   * downloading it.
   *
   * @param bucketName - Name of the bucket.
   * @param objectName - Key of the object.
   * @returns The object information. `etag` has no quotes, custom metadata keys
   *   are in lower case, and `originalName` is taken out of `metadata`.
   */
  async getObjectInfo(
    bucketName: string,
    objectName: string,
  ): Promise<ObjectInfo> {
    const o = await this.client.send(
      new HeadObjectCommand({ Bucket: bucketName, Key: objectName }),
    );
    // The SDK always fills Metadata, with an empty object when there is none.
    const metadata: Record<string, string> = {};
    for (const [key, value] of Object.entries(o.Metadata!))
      metadata[key.toLowerCase()] = value;
    const info: ObjectInfo = {
      size: o.ContentLength ?? 0,
      etag: (o.ETag ?? '').replace(/^"|"$/g, ''),
      lastModified: o.LastModified!,
      metadata,
    };
    if (metadata[ORIGINAL_NAME_KEY] !== undefined) {
      info.originalName = metadata[ORIGINAL_NAME_KEY];
      delete metadata[ORIGINAL_NAME_KEY];
    }
    if (o.ContentType) info.contentType = o.ContentType;
    if (o.ContentLanguage) info.contentLanguage = o.ContentLanguage;
    if (o.ContentEncoding) info.contentEncoding = o.ContentEncoding;
    return info;
  }

  /**
   * Deletes an object. S3 reports no error when the object does not exist.
   *
   * @param bucketName - Name of the bucket.
   * @param objectName - Key of the object.
   * @returns A promise that resolves when the object is deleted.
   */
  async removeObject(bucketName: string, objectName: string): Promise<void> {
    await this.client.send(
      new DeleteObjectCommand({ Bucket: bucketName, Key: objectName }),
    );
  }

  /**
   * Downloads an object to a local file. Missing folders are created. The data
   * goes to `<filePath>.part` first and is renamed to `filePath` when complete,
   * so a failed download never leaves a partial file at `filePath`.
   *
   * @param bucketName - Name of the bucket.
   * @param objectName - Key of the object.
   * @param filePath - Path of the file to write. An existing file is replaced.
   * @returns A promise that resolves when the file is written.
   */
  async getFile(
    bucketName: string,
    objectName: string,
    filePath: string,
  ): Promise<void> {
    const body = await this.getObject(bucketName, objectName);
    await mkdir(path.dirname(filePath), { recursive: true });
    const partPath = filePath + '.part';
    try {
      await pipeline(body, createWriteStream(partPath));
      await rename(partPath, filePath);
    } catch (e) {
      await rm(partPath, { force: true });
      throw e;
    }
  }

  /**
   * Opens a stream of the object content.
   *
   * @param bucketName - Name of the bucket.
   * @param objectName - Key of the object.
   * @returns A promise of a readable stream of the content.
   */
  async getObject(bucketName: string, objectName: string): Promise<Readable> {
    const o = await this.client.send(
      new GetObjectCommand({ Bucket: bucketName, Key: objectName }),
    );
    return o.Body as Readable;
  }

  /**
   * Creates a signed URL that downloads the object without credentials.
   *
   * @param bucketName - Name of the bucket.
   * @param objectName - Key of the object.
   * @param options - `expires`: how long the URL stays valid, in seconds. 300
   *   (5 minutes) by default. S3 allows at most 604800 (7 days).
   * @returns A promise of the URL.
   */
  presignedGetObject(
    bucketName: string,
    objectName: string,
    options?: GetObjectSignedUrlOptions,
  ): Promise<string> {
    return getSignedUrl(
      this.client,
      new GetObjectCommand({ Bucket: bucketName, Key: objectName }),
      { expiresIn: options?.expires ?? 5 * 60 },
    );
  }
}

/** Turns `PutObjectOptions` into S3 request headers and metadata. */
function toHeaders(
  options: PutObjectOptions | undefined,
): Partial<PutObjectCommandInput> {
  const out: Partial<PutObjectCommandInput> = {};
  if (!options) return out;
  if (options.contentType) out.ContentType = options.contentType;
  if (options.contentLanguage) out.ContentLanguage = options.contentLanguage;
  if (options.contentEncoding) out.ContentEncoding = options.contentEncoding;
  const metadata: Record<string, string> = {};
  for (const [key, value] of Object.entries(options.metadata ?? {}))
    metadata[key.toLowerCase()] = String(value);
  // Kept under the same key minio used, so objects stored by 1.x still read back.
  if (options.originalName) metadata[ORIGINAL_NAME_KEY] = options.originalName;
  if (Object.keys(metadata).length) out.Metadata = metadata;
  return out;
}
