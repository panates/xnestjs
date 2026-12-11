import { Readable } from 'node:stream';
import { expect } from 'expect';
import { StorageBucket } from '../src/services/storage-bucket.js';
import type { StorageConnection } from '../src/services/storage-connection.js';

/** Builds a connection that records each call and returns a fixed result. */
function createConnection() {
  const calls: [string, any[]][] = [];
  const stream = Readable.from(['x']);
  const record =
    (name: string, result?: any) =>
    async (...args: any[]) => {
      calls.push([name, args]);
      return result;
    };
  const connection = {
    putObject: record('putObject'),
    getObjectInfo: record('getObjectInfo', { size: 1 }),
    removeObject: record('removeObject'),
    getFile: record('getFile'),
    getObject: record('getObject', stream),
    presignedGetObject: record('presignedGetObject', 'https://signed'),
  } as unknown as StorageConnection;
  return { connection, calls, stream };
}

describe('StorageBucket', () => {
  it('passes its bucket name and the arguments to the connection', async () => {
    const { connection, calls, stream } = createConnection();
    const bucket = new StorageBucket(connection, 'photos');
    const data = Buffer.from('a');

    await bucket.putObject('a.jpg', data, { contentType: 'image/jpeg' });
    expect(await bucket.getObjectInfo('a.jpg')).toStrictEqual({ size: 1 });
    await bucket.removeObject('a.jpg');
    await bucket.getFile('a.jpg', '/tmp/a.jpg');
    expect(await bucket.getObject('a.jpg')).toBe(stream);
    expect(await bucket.presignedGetObject('a.jpg', { expires: 30 })).toBe(
      'https://signed',
    );

    expect(calls).toStrictEqual([
      ['putObject', ['photos', 'a.jpg', data, { contentType: 'image/jpeg' }]],
      ['getObjectInfo', ['photos', 'a.jpg']],
      ['removeObject', ['photos', 'a.jpg']],
      ['getFile', ['photos', 'a.jpg', '/tmp/a.jpg']],
      ['getObject', ['photos', 'a.jpg']],
      ['presignedGetObject', ['photos', 'a.jpg', { expires: 30 }]],
    ]);
  });
});
