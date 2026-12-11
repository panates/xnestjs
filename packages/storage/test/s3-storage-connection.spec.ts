import { expect } from 'expect';
import { S3StorageConnection } from '../src/providers/s3-storage-connection.js';

/** Builds a connection whose minio client is replaced by a recorder. */
function createConnection(statResult?: any) {
  const calls: [string, any[]][] = [];
  const connection = new S3StorageConnection({
    endPoint: 'localhost',
    port: 9000,
    useSSL: false,
    accessKey: 'access',
    secretKey: 'secret',
  });
  const record =
    (name: string, result?: any) =>
    async (...args: any[]) => {
      calls.push([name, args]);
      return result;
    };
  (connection as any)._client = {
    fPutObject: record('fPutObject'),
    putObject: record('putObject'),
    statObject: record('statObject', statResult),
    removeObject: record('removeObject'),
    fGetObject: record('fGetObject'),
    getObject: record('getObject', 'stream'),
    presignedGetObject: record('presignedGetObject', 'https://signed'),
  };
  return { connection, calls };
}

describe('S3StorageConnection', () => {
  it('keeps its provider and config', () => {
    const { connection } = createConnection();
    expect(connection.provider).toStrictEqual('s3');
    expect(connection.config.endPoint).toStrictEqual('localhost');
  });

  it('uploads a file path with fPutObject and other sources with putObject', async () => {
    const { connection, calls } = createConnection();
    await connection.putObject('bucket', 'a.txt', '/tmp/a.txt');
    await connection.putObject('bucket', 'b.txt', Buffer.from('b'));
    expect(calls[0]).toStrictEqual([
      'fPutObject',
      ['bucket', 'a.txt', '/tmp/a.txt', {}],
    ]);
    expect(calls[1][0]).toStrictEqual('putObject');
    expect(calls[1][1].slice(0, 2)).toStrictEqual(['bucket', 'b.txt']);
  });

  it('writes the content headers into the object metadata', async () => {
    const { connection, calls } = createConnection();
    await connection.putObject('bucket', 'a.txt', Buffer.from('a'), {
      contentType: 'text/plain',
      contentLanguage: 'tr',
      contentEncoding: 'gzip',
      originalName: 'original.txt',
      metadata: { 'content-type': 'old/type', owner: 'me' },
    });
    expect(calls[0][1][4]).toStrictEqual({
      owner: 'me',
      'Content-Type': 'text/plain',
      'Content-Language': 'tr',
      'Content-Encoding': 'gzip',
      'Content-Name': 'original.txt',
    });
  });

  it('reads the content headers back from the metadata minio returns', async () => {
    const lastModified = new Date();
    const { connection, calls } = createConnection({
      size: 10,
      etag: 'etag',
      lastModified,
      // minio returns header names in lower case
      metaData: {
        'content-type': 'text/plain',
        'content-language': 'tr',
        'content-encoding': 'gzip',
        'content-name': 'original.txt',
        'content-length': '10',
        'last-modified': 'yesterday',
        owner: 'me',
      },
    });
    const info = await connection.getObjectInfo('bucket', 'a.txt');
    expect(calls[0]).toStrictEqual(['statObject', ['bucket', 'a.txt']]);
    expect(info).toStrictEqual({
      size: 10,
      etag: 'etag',
      lastModified,
      contentType: 'text/plain',
      contentLanguage: 'tr',
      contentEncoding: 'gzip',
      originalName: 'original.txt',
      metadata: { owner: 'me' },
    });
  });

  it('passes the other calls to minio', async () => {
    const { connection, calls } = createConnection();
    await connection.removeObject('bucket', 'a.txt');
    await connection.getFile('bucket', 'a.txt', '/tmp/a.txt');
    expect(await connection.getObject('bucket', 'a.txt')).toStrictEqual(
      'stream',
    );
    expect(
      await connection.presignedGetObject('bucket', 'a.txt', { expires: 60 }),
    ).toStrictEqual('https://signed');
    expect(calls).toStrictEqual([
      ['removeObject', ['bucket', 'a.txt']],
      ['fGetObject', ['bucket', 'a.txt', '/tmp/a.txt']],
      ['getObject', ['bucket', 'a.txt']],
      ['presignedGetObject', ['bucket', 'a.txt', 60]],
    ]);
  });

  it('signs a download link for 5 minutes by default', async () => {
    const { connection, calls } = createConnection();
    await connection.presignedGetObject('bucket', 'a.txt');
    expect(calls[0]).toStrictEqual([
      'presignedGetObject',
      ['bucket', 'a.txt', 300],
    ]);
  });

  it('gives a bucket that calls the connection with its name', async () => {
    const { connection, calls } = createConnection({ size: 1, metaData: {} });
    const bucket = connection.getBucket('photos');
    await bucket.putObject('a.jpg', Buffer.from('a'));
    await bucket.getObjectInfo('a.jpg');
    await bucket.removeObject('a.jpg');
    await bucket.getFile('a.jpg', '/tmp/a.jpg');
    await bucket.getObject('a.jpg');
    await bucket.presignedGetObject('a.jpg', { expires: 30 });
    expect(calls.map(([name, args]) => [name, args[0], args[1]])).toStrictEqual(
      [
        ['putObject', 'photos', 'a.jpg'],
        ['statObject', 'photos', 'a.jpg'],
        ['removeObject', 'photos', 'a.jpg'],
        ['fGetObject', 'photos', 'a.jpg'],
        ['getObject', 'photos', 'a.jpg'],
        ['presignedGetObject', 'photos', 'a.jpg'],
      ],
    );
  });
});
