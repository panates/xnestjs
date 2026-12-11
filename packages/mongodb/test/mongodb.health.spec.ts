import { expect } from 'expect';
import { MongoClient } from 'mongodb';
import { MongodbHealthIndicator } from '../src/mongodb.health.js';

/** A MongoClient that never connects: its ping resolves or rejects as told. */
function createClient(ping: (options: any) => Promise<any>) {
  const client = new MongoClient('mongodb://localhost:27017');
  (client as any).db = () => ({ admin: () => ({ ping }) });
  return client;
}

function createIndicator(get: (token: any) => any) {
  return new MongodbHealthIndicator({ get } as any);
}

describe('MongodbHealthIndicator', () => {
  it('reports up when the ping succeeds', async () => {
    const client = createClient(async () => ({ ok: 1 }));
    const indicator = createIndicator(() => {
      throw new Error('ModuleRef must not be used');
    });
    const result = await indicator.pingCheck('mongodb', { connection: client });
    expect(result).toStrictEqual({ mongodb: { status: 'up' } });
  });

  it('reports down with the error message when the ping fails', async () => {
    const client = createClient(async () => {
      throw new Error('Server selection timed out');
    });
    const indicator = createIndicator(() => undefined);
    const result = await indicator.pingCheck('mongodb', { connection: client });
    expect(result).toStrictEqual({
      mongodb: { status: 'down', message: 'Server selection timed out' },
    });
  });

  it('pings with a 5000 ms timeout by default and the given one otherwise', async () => {
    const timeouts: number[] = [];
    const client = createClient(async options => {
      timeouts.push(options.timeoutMS);
    });
    const indicator = createIndicator(() => undefined);
    await indicator.pingCheck('mongodb', { connection: client });
    await indicator.pingCheck('mongodb', { connection: client, timeout: 1500 });
    expect(timeouts).toStrictEqual([5000, 1500]);
  });

  it('takes the MongoClient from the module when no connection is given', async () => {
    const client = createClient(async () => ({ ok: 1 }));
    const tokens: any[] = [];
    const indicator = createIndicator(token => {
      tokens.push(token);
      return client;
    });
    const result = await indicator.pingCheck('mongodb');
    expect(result).toStrictEqual({ mongodb: { status: 'up' } });
    expect(tokens).toStrictEqual([MongoClient]);
  });

  it('takes the connection from the module by its injection token', async () => {
    const client = createClient(async () => ({ ok: 1 }));
    const indicator = createIndicator(token =>
      token === 'my-mongo' ? client : undefined,
    );
    const result = await indicator.pingCheck('mongodb', {
      connection: 'my-mongo',
    });
    expect(result).toStrictEqual({ mongodb: { status: 'up' } });
  });

  it('reports down when the module has no connection', async () => {
    const indicator = createIndicator(() => undefined);
    const result = await indicator.pingCheck('mongodb', {
      connection: 'missing',
    });
    expect(result).toStrictEqual({
      mongodb: { status: 'down', message: 'No connection provided' },
    });
  });

  it('reports down when the module cannot resolve the token', async () => {
    const indicator = createIndicator(() => {
      throw new Error('Nest could not find missing element');
    });
    const result = await indicator.pingCheck('mongodb', {
      connection: 'missing',
    });
    expect(result).toStrictEqual({
      mongodb: {
        status: 'down',
        message: 'Nest could not find missing element',
      },
    });
  });

  it('keys the result by the given key', async () => {
    const client = createClient(async () => undefined);
    const indicator = createIndicator(() => undefined);
    const result = await indicator.pingCheck('db', { connection: client });
    expect(result).toStrictEqual({ db: { status: 'up' } });
  });
});
