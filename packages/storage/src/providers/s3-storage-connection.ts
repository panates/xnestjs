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

export class S3StorageConnection extends StorageConnection {
  readonly provider = 's3';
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

  async removeObject(bucketName: string, objectName: string): Promise<void> {
    await this._client.removeObject(bucketName, objectName);
  }

  async getFile(
    bucketName: string,
    objectName: string,
    filePath: string,
  ): Promise<void> {
    await this._client.fGetObject(bucketName, objectName, filePath);
  }

  getObject(bucketName: string, objectName: string): Promise<Readable> {
    return this._client.getObject(bucketName, objectName);
  }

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
