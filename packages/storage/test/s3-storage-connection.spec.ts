import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { S3Client } from '@aws-sdk/client-s3';
import { expect } from 'expect';
import { S3StorageConnection } from '../src/providers/s3-storage-connection.js';

interface RecordedRequest {
  method: string;
  path: string;
  query: Record<string, any>;
  headers: Record<string, string>;
  body: Buffer;
}

interface FakeResponse {
  statusCode?: number;
  headers?: Record<string, string>;
  body?: string | Buffer;
}

async function readBody(body: any): Promise<Buffer> {
  if (body == null) return Buffer.alloc(0);
  if (typeof body === 'string' || body instanceof Uint8Array)
    return Buffer.from(body as any);
  const chunks: Buffer[] = [];
  for await (const chunk of body) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks);
}

/**
 * Builds a connection with a real S3Client whose HTTP layer is replaced, so
 * the requests the AWS SDK sends can be checked.
 */
function createConnection(
  respond: (req: RecordedRequest) => FakeResponse = () => ({}),
  partSize?: number,
) {
  const requests: RecordedRequest[] = [];
  const requestHandler = {
    async handle(request: any) {
      const recorded: RecordedRequest = {
        method: request.method,
        path: request.path,
        query: request.query ?? {},
        headers: request.headers,
        body: await readBody(request.body),
      };
      requests.push(recorded);
      const res = respond(recorded);
      return {
        response: {
          statusCode: res.statusCode ?? 200,
          headers: res.headers ?? {},
          body: Readable.from([Buffer.from(res.body ?? '')]),
        },
      };
    },
    updateHttpClientConfig() {},
    httpHandlerConfigs: () => ({}),
  };
  const connection = new S3StorageConnection(
    {
      region: 'us-east-1',
      endpoint: 'http://s3.test:9000',
      forcePathStyle: true,
      credentials: { accessKeyId: 'access', secretAccessKey: 'secret' },
      requestHandler: requestHandler as any,
    },
    partSize,
  );
  return { connection, requests };
}

describe('S3StorageConnection', () => {
  it('builds an AWS SDK S3Client from the config', async () => {
    const { connection } = createConnection(undefined, 6 * 1024 * 1024);
    expect(connection.provider).toStrictEqual('s3');
    expect(connection.client).toBeInstanceOf(S3Client);
    expect(connection.config.endpoint).toStrictEqual('http://s3.test:9000');
    expect(connection.partSize).toStrictEqual(6 * 1024 * 1024);
    expect(await connection.client.config.region()).toStrictEqual('us-east-1');
  });

  describe('putObject', () => {
    it('sends a buffer with PutObject and the content headers', async () => {
      const { connection, requests } = createConnection();
      await connection.putObject('bucket', 'dir/a.txt', Buffer.from('hello'), {
        contentType: 'text/plain',
        contentLanguage: 'tr',
        contentEncoding: 'gzip',
        originalName: 'Original.txt',
        metadata: { Owner: 'me', size: 5 },
      });
      expect(requests).toHaveLength(1);
      const req = requests[0];
      expect(req.method).toStrictEqual('PUT');
      expect(req.path).toStrictEqual('/bucket/dir/a.txt');
      expect(req.body.toString()).toStrictEqual('hello');
      expect(req.headers['content-type']).toStrictEqual('text/plain');
      expect(req.headers['content-language']).toStrictEqual('tr');
      expect(req.headers['content-encoding']).toStrictEqual('gzip');
      expect(req.headers['x-amz-meta-content-name']).toStrictEqual(
        'Original.txt',
      );
      expect(req.headers['x-amz-meta-owner']).toStrictEqual('me');
      expect(req.headers['x-amz-meta-size']).toStrictEqual('5');
    });

    it('sends no metadata headers when no options are given', async () => {
      const { connection, requests } = createConnection();
      await connection.putObject('bucket', 'a.txt', Buffer.from('a'));
      const metaHeaders = Object.keys(requests[0].headers).filter(h =>
        h.startsWith('x-amz-meta-'),
      );
      expect(metaHeaders).toStrictEqual([]);
    });

    it('uploads a stream of unknown length', async () => {
      const { connection, requests } = createConnection();
      await connection.putObject(
        'bucket',
        's.txt',
        Readable.from([Buffer.from('par'), Buffer.from('ts')]),
        { contentType: 'text/plain' },
      );
      const put = requests.find(r => r.method === 'PUT')!;
      expect(put.path).toStrictEqual('/bucket/s.txt');
      expect(put.body.toString()).toStrictEqual('parts');
      expect(put.headers['content-type']).toStrictEqual('text/plain');
    });

    it('uploads a file path and guesses its content type', async () => {
      const dir = await mkdtemp(path.join(os.tmpdir(), 'xnestjs-s3-'));
      try {
        const file = path.join(dir, 'report.json');
        await writeFile(file, '{"a":1}');
        const { connection, requests } = createConnection();
        await connection.putObject('bucket', 'r.json', file);
        const put = requests.find(r => r.method === 'PUT')!;
        expect(put.body.toString()).toStrictEqual('{"a":1}');
        expect(put.headers['content-type']).toStrictEqual('application/json');
      } finally {
        await rm(dir, { recursive: true, force: true });
      }
    });

    it('keeps the given content type for a file path', async () => {
      const dir = await mkdtemp(path.join(os.tmpdir(), 'xnestjs-s3-'));
      try {
        const file = path.join(dir, 'data.unknownext');
        await writeFile(file, 'x');
        const { connection, requests } = createConnection();
        await connection.putObject('bucket', 'd', file, {
          contentType: 'text/csv',
        });
        await connection.putObject('bucket', 'e', file);
        const puts = requests.filter(r => r.method === 'PUT');
        expect(puts[0].headers['content-type']).toStrictEqual('text/csv');
        // An unknown extension gives no guess, so none is set by this package
        expect(puts[1].headers['content-type']).not.toStrictEqual('text/csv');
      } finally {
        await rm(dir, { recursive: true, force: true });
      }
    });
  });

  describe('getObjectInfo', () => {
    it('maps the HeadObject response to ObjectInfo', async () => {
      const { connection, requests } = createConnection(() => ({
        headers: {
          'content-length': '42',
          etag: '"abc123"',
          'last-modified': 'Thu, 10 Dec 2026 10:00:00 GMT',
          'content-type': 'text/plain',
          'content-language': 'tr',
          'content-encoding': 'gzip',
          'x-amz-meta-content-name': 'Original.txt',
          'x-amz-meta-owner': 'me',
        },
      }));
      const info = await connection.getObjectInfo('bucket', 'a.txt');
      expect(requests[0].method).toStrictEqual('HEAD');
      expect(requests[0].path).toStrictEqual('/bucket/a.txt');
      expect(info).toStrictEqual({
        size: 42,
        etag: 'abc123',
        lastModified: new Date('2026-12-10T10:00:00Z'),
        metadata: { owner: 'me' },
        originalName: 'Original.txt',
        contentType: 'text/plain',
        contentLanguage: 'tr',
        contentEncoding: 'gzip',
      });
    });

    it('leaves out headers the object does not have', async () => {
      const { connection } = createConnection(() => ({
        headers: { 'last-modified': 'Thu, 10 Dec 2026 10:00:00 GMT' },
      }));
      const info = await connection.getObjectInfo('bucket', 'a.txt');
      expect(info).toStrictEqual({
        size: 0,
        etag: '',
        lastModified: new Date('2026-12-10T10:00:00Z'),
        metadata: {},
      });
    });

    it('rejects with the AWS SDK error of a missing object', async () => {
      const { connection } = createConnection(() => ({ statusCode: 404 }));
      await expect(
        connection.getObjectInfo('bucket', 'missing'),
      ).rejects.toMatchObject({
        name: 'NotFound',
        $metadata: { httpStatusCode: 404 },
      });
    });
  });

  it('deletes an object with DeleteObject', async () => {
    const { connection, requests } = createConnection(() => ({
      statusCode: 204,
    }));
    await connection.removeObject('bucket', 'a.txt');
    expect(requests[0].method).toStrictEqual('DELETE');
    expect(requests[0].path).toStrictEqual('/bucket/a.txt');
  });

  it('returns the object content as a stream', async () => {
    const { connection, requests } = createConnection(() => ({
      body: 'content',
    }));
    const stream = await connection.getObject('bucket', 'a.txt');
    expect(requests[0].method).toStrictEqual('GET');
    expect((await readBody(stream)).toString()).toStrictEqual('content');
  });

  describe('getFile', () => {
    it('writes the object to a file and creates missing folders', async () => {
      const dir = await mkdtemp(path.join(os.tmpdir(), 'xnestjs-s3-'));
      try {
        const { connection } = createConnection(() => ({ body: 'file data' }));
        const file = path.join(dir, 'sub', 'out.txt');
        await connection.getFile('bucket', 'a.txt', file);
        expect(await readFile(file, 'utf8')).toStrictEqual('file data');
        await expect(stat(file + '.part')).rejects.toMatchObject({
          code: 'ENOENT',
        });
      } finally {
        await rm(dir, { recursive: true, force: true });
      }
    });

    it('removes the partial file when writing fails', async () => {
      const dir = await mkdtemp(path.join(os.tmpdir(), 'xnestjs-s3-'));
      try {
        const { connection } = createConnection();
        (connection as any).getObject = async () =>
          new Readable({
            read() {
              this.destroy(new Error('connection reset'));
            },
          });
        const file = path.join(dir, 'out.txt');
        await expect(connection.getFile('bucket', 'a', file)).rejects.toThrow(
          'connection reset',
        );
        await expect(stat(file + '.part')).rejects.toMatchObject({
          code: 'ENOENT',
        });
        await expect(stat(file)).rejects.toMatchObject({ code: 'ENOENT' });
      } finally {
        await rm(dir, { recursive: true, force: true });
      }
    });
  });

  describe('presignedGetObject', () => {
    it('signs a download link for 5 minutes by default', async () => {
      const { connection, requests } = createConnection();
      const url = new URL(
        await connection.presignedGetObject('bucket', 'dir/a.txt'),
      );
      expect(url.origin + url.pathname).toStrictEqual(
        'http://s3.test:9000/bucket/dir/a.txt',
      );
      expect(url.searchParams.get('X-Amz-Expires')).toStrictEqual('300');
      expect(url.searchParams.get('X-Amz-Signature')).toBeTruthy();
      expect(requests).toHaveLength(0);
    });

    it('uses the given expiry', async () => {
      const { connection } = createConnection();
      const url = new URL(
        await connection.presignedGetObject('bucket', 'a.txt', {
          expires: 60,
        }),
      );
      expect(url.searchParams.get('X-Amz-Expires')).toStrictEqual('60');
    });
  });

  it('gives a bucket that calls the connection with its name', async () => {
    const { connection, requests } = createConnection(() => ({
      statusCode: 204,
    }));
    await connection.getBucket('bucket').removeObject('a.txt');
    expect(requests[0].path).toStrictEqual('/bucket/a.txt');
  });
});
