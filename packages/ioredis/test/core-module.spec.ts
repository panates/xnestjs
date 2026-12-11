import { Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import colors from 'ansi-colors';
import { expect } from 'expect';
import { RedisClient, RedisModule } from '../src/index.js';
import { RedisCoreModule } from '../src/redis-core.module.js';

/** A logger that records the messages it gets, without colors. */
function createLogger() {
  const calls: string[] = [];
  const record = (level: string) => (m: string) =>
    calls.push(level + ': ' + colors.unstyle(m));
  const logger = {
    log: record('log'),
    error: record('error'),
    warn: record('warn'),
    verbose: record('verbose'),
  };
  return { logger, calls };
}

/** A stand-in for RedisClient whose connection counts the calls it gets. */
function createFakeClient(options?: {
  status?: string;
  pingError?: Error;
  quitError?: Error;
}) {
  const calls: string[] = [];
  const redis = {
    status: options?.status ?? 'wait',
    async connect() {
      calls.push('connect');
    },
    async ping() {
      calls.push('ping');
      if (options?.pingError) throw options.pingError;
      return 'PONG';
    },
  };
  const client = {
    redis,
    async quit() {
      calls.push('quit');
      if (options?.quitError) throw options.quitError;
      return 'OK';
    },
  };
  return { client, calls };
}

/** Runs `fn` with `setTimeout` calling its callback at once. */
async function withImmediateTimers(fn: () => unknown) {
  const realSetTimeout = globalThis.setTimeout;
  globalThis.setTimeout = ((cb: () => void) => {
    cb();
    return realSetTimeout(() => undefined, 0);
  }) as any;
  try {
    return await fn();
  } finally {
    globalThis.setTimeout = realSetTimeout;
  }
}

describe('RedisCoreModule', () => {
  describe('onApplicationBootstrap', () => {
    it('connects a waiting client, pings it and logs the host', async () => {
      const { logger, calls: logs } = createLogger();
      const { client, calls } = createFakeClient();
      const core = new RedisCoreModule(
        client as any,
        { host: 'redis1' },
        logger as any,
      );
      await core.onApplicationBootstrap();
      expect(calls).toStrictEqual(['connect', 'ping']);
      expect(logs).toStrictEqual([
        'log: Connecting to redis at redis1',
        'log: Redis connection established',
      ]);
    });

    it('only pings a client that is already connecting', async () => {
      const { logger } = createLogger();
      const { client, calls } = createFakeClient({ status: 'ready' });
      const core = new RedisCoreModule(
        client as any,
        { host: 'redis1' },
        logger as any,
      );
      await core.onApplicationBootstrap();
      expect(calls).toStrictEqual(['ping']);
    });

    it('logs the cluster nodes given as objects, ports and strings', async () => {
      const { logger, calls: logs } = createLogger();
      const { client } = createFakeClient();
      const core = new RedisCoreModule(
        client as any,
        { nodes: [{ host: 'node1', port: 7001 }, 7002, 'node3:7003'] },
        logger as any,
      );
      await core.onApplicationBootstrap();
      expect(logs[0]).toStrictEqual(
        'log: Connecting to redis at node1:7001, localhost:7002, node3:7003',
      );
    });

    it('does nothing when lazyConnect is set', async () => {
      const { logger, calls: logs } = createLogger();
      const { client, calls } = createFakeClient();
      const core = new RedisCoreModule(
        client as any,
        { host: 'redis1', lazyConnect: true },
        logger as any,
      );
      await core.onApplicationBootstrap();
      expect(calls).toStrictEqual([]);
      expect(logs).toStrictEqual([]);
    });

    it('does not connect when no host is known', async () => {
      const { logger, calls: logs } = createLogger();
      const { client, calls } = createFakeClient();
      const core = new RedisCoreModule(client as any, {}, logger as any);
      await core.onApplicationBootstrap();
      expect(calls).toStrictEqual([]);
      expect(logs).toStrictEqual([]);
    });

    it('logs and rethrows the error when the connection fails', async () => {
      const { logger, calls: logs } = createLogger();
      const { client } = createFakeClient({
        pingError: new Error('ECONNREFUSED'),
      });
      const core = new RedisCoreModule(
        client as any,
        { host: 'redis1' },
        logger as any,
      );
      await expect(core.onApplicationBootstrap()).rejects.toThrow(
        'ECONNREFUSED',
      );
      expect(logs).toStrictEqual([
        'log: Connecting to redis at redis1',
        'error: Redis connection failed: ECONNREFUSED',
      ]);
    });

    it('logs that it waits when connecting is slow', async () => {
      const { logger, calls: logs } = createLogger();
      const { client } = createFakeClient();
      const core = new RedisCoreModule(
        client as any,
        { host: 'redis1' },
        logger as any,
      );
      await withImmediateTimers(() => core.onApplicationBootstrap());
      expect(logs).toStrictEqual([
        'log: Connecting to redis at redis1',
        'verbose: Waiting to connect to redis at redis1',
        'log: Redis connection established',
      ]);
    });
  });

  describe('onApplicationShutdown', () => {
    it('quits the client', async () => {
      const { client, calls } = createFakeClient();
      const core = new RedisCoreModule(client as any, { host: 'redis1' });
      await core.onApplicationShutdown();
      expect(calls).toStrictEqual(['quit']);
    });

    it('ignores errors while quitting', async () => {
      const { client, calls } = createFakeClient({
        quitError: new Error('Connection is closed.'),
      });
      const core = new RedisCoreModule(client as any, { host: 'redis1' });
      await expect(core.onApplicationShutdown()).resolves.toBeUndefined();
      expect(calls).toStrictEqual(['quit']);
    });
  });

  describe('logger option', () => {
    it('creates a Logger with the context given as a string', async () => {
      const moduleRef = await Test.createTestingModule({
        imports: [
          RedisModule.forRoot({
            logger: 'MyRedis',
            useValue: { host: 'localhost', lazyConnect: true },
          }),
        ],
      }).compile();
      try {
        const core = moduleRef.get(RedisCoreModule, { strict: false });
        const logger = (core as any).logger;
        expect(logger).toBeInstanceOf(Logger);
        expect(logger.context).toStrictEqual('MyRedis');
      } finally {
        await moduleRef.close();
      }
    });

    it('uses the given logger when the application starts', async () => {
      const { logger, calls: logs } = createLogger();
      const moduleRef = await Test.createTestingModule({
        imports: [
          RedisModule.forRoot({
            logger: logger as any,
            useValue: { host: 'redis1' },
          }),
        ],
      }).compile();
      const client = moduleRef.get(RedisClient, { strict: false });
      const redis = client.redis as any;
      const calls: string[] = [];
      redis.connect = async () => {
        calls.push('connect');
      };
      redis.ping = async () => {
        calls.push('ping');
        return 'PONG';
      };
      redis.quit = async () => {
        calls.push('quit');
        return 'OK';
      };
      try {
        await moduleRef.init();
        expect(calls).toStrictEqual(['connect', 'ping']);
        expect(logs).toStrictEqual([
          'log: Connecting to redis at redis1',
          'log: Redis connection established',
        ]);
      } finally {
        await moduleRef.close();
      }
      expect(calls).toStrictEqual(['connect', 'ping', 'quit']);
    });
  });
});

describe('RedisModule.forRoot without options', () => {
  it('reads the connection from environment variables', async () => {
    const saved = {
      host: process.env.REDIS_HOST,
      lazy: process.env.REDIS_LAZY_CONNECT,
    };
    process.env.REDIS_HOST = 'env-host';
    process.env.REDIS_LAZY_CONNECT = 'true';
    try {
      const moduleRef = await Test.createTestingModule({
        imports: [RedisModule.forRoot()],
      }).compile();
      try {
        const client = moduleRef.get(RedisClient, { strict: false });
        expect(client.standalone?.options.host).toStrictEqual('env-host');
      } finally {
        await moduleRef.close();
      }
    } finally {
      if (saved.host === undefined) delete process.env.REDIS_HOST;
      else process.env.REDIS_HOST = saved.host;
      if (saved.lazy === undefined) delete process.env.REDIS_LAZY_CONNECT;
      else process.env.REDIS_LAZY_CONNECT = saved.lazy;
    }
  });
});
