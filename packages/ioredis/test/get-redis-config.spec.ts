import { expect } from 'expect';
import type { RedisOptions } from 'ioredis';
import { getRedisConfig } from '../src/get-redis-config.js';

const PREFIX = 'TEST_REDIS_';

describe('getRedisConfig', () => {
  afterEach(() => {
    for (const key of Object.keys(process.env)) {
      if (key.startsWith(PREFIX)) delete process.env[key];
    }
  });

  function setEnv(vars: Record<string, string>) {
    for (const [k, v] of Object.entries(vars)) process.env[PREFIX + k] = v;
  }

  it('uses a standalone localhost connection when nothing is given', () => {
    const options = getRedisConfig(undefined, PREFIX) as RedisOptions;
    expect(options.host).toStrictEqual('localhost');
    expect(options.port).toStrictEqual(6379);
    expect(options.db).toStrictEqual(0);
    expect(options.lazyConnect).toStrictEqual(false);
  });

  it('reads the default REDIS_ prefix', () => {
    process.env.REDIS_HOST = 'default-prefix';
    try {
      expect((getRedisConfig() as RedisOptions).host).toStrictEqual(
        'default-prefix',
      );
    } finally {
      delete process.env.REDIS_HOST;
    }
  });

  it('reads standalone options from environment variables', () => {
    setEnv({
      HOST: 'redis1',
      PORT: '6380',
      DB: '2',
      USERNAME: 'user',
      PASSWORD: 'pass',
      AUTO_RESUBSCRIBE: 'true',
      CONNECT_TIMEOUT: '100',
      SOCKET_TIMEOUT: '200',
      KEEP_ALIVE: '300',
      NO_DELAY: 'true',
      CONNECTION_NAME: 'app',
      MAX_RETRIES_PER_REQUEST: '4',
      LAZY_CONNECT: 'true',
    });
    const options = getRedisConfig(undefined, PREFIX) as RedisOptions;
    expect(options.host).toStrictEqual('redis1');
    expect(options.port).toStrictEqual(6380);
    expect(options.db).toStrictEqual(2);
    expect(options.username).toStrictEqual('user');
    expect(options.password).toStrictEqual('pass');
    expect(options.autoResubscribe).toStrictEqual(true);
    expect(options.connectTimeout).toStrictEqual(100);
    expect(options.socketTimeout).toStrictEqual(200);
    expect(options.keepAlive).toStrictEqual(300);
    expect(options.noDelay).toStrictEqual(true);
    expect(options.connectionName).toStrictEqual('app');
    expect(options.maxRetriesPerRequest).toStrictEqual(4);
    expect(options.lazyConnect).toStrictEqual(true);
  });

  it('keeps module options over environment variables', () => {
    setEnv({ HOST: 'env-host', PORT: '6390', DB: '5' });
    const input = { host: 'option-host', db: 1, lazyConnect: true };
    const options = getRedisConfig(input, PREFIX) as RedisOptions;
    expect(options.host).toStrictEqual('option-host');
    expect(options.port).toStrictEqual(6390);
    expect(options.db).toStrictEqual(1);
    expect(options.lazyConnect).toStrictEqual(true);
    expect(input).toStrictEqual({
      host: 'option-host',
      db: 1,
      lazyConnect: true,
    });
  });

  it('keeps maxRetriesPerRequest null when given null', () => {
    setEnv({ MAX_RETRIES_PER_REQUEST: '4' });
    const options = getRedisConfig(
      { maxRetriesPerRequest: null },
      PREFIX,
    ) as RedisOptions;
    expect(options.maxRetriesPerRequest).toBeNull();
  });

  it('puts the connection settings of a cluster into redisOptions', () => {
    setEnv({ DB: '3', PASSWORD: 'pass' });
    const options = getRedisConfig({ nodes: ['r1:6379'] }, PREFIX) as any;
    expect(options.nodes).toStrictEqual(['r1:6379']);
    expect(options.host).toBeUndefined();
    expect(options.redisOptions.db).toStrictEqual(3);
    expect(options.redisOptions.password).toStrictEqual('pass');
  });

  it('treats options without a nodes list as standalone', () => {
    const options = getRedisConfig({ nodes: undefined as any }, PREFIX) as any;
    expect(options.host).toStrictEqual('localhost');
    expect(options.redisOptions).toBeUndefined();
  });

  it('connects to a cluster from REDIS_NODES', () => {
    setEnv({ NODES: 'r1:6379, r2:6379', PASSWORD: 'pass' });
    const options = getRedisConfig(undefined, PREFIX) as any;
    expect(options.nodes).toStrictEqual(['r1:6379', 'r2:6379']);
    expect(options.host).toBeUndefined();
    expect(options.redisOptions.password).toStrictEqual('pass');
  });

  it('prefers a host given in module options over REDIS_NODES', () => {
    setEnv({ NODES: 'r1:6379' });
    const options = getRedisConfig({ host: 'option-host' }, PREFIX) as any;
    expect(options.host).toStrictEqual('option-host');
    expect(options.nodes).toBeUndefined();
  });

  it('answers reconnectOnError from RECONNECT_ON_ERROR', () => {
    const answer = (value?: string) => {
      if (value === undefined)
        delete process.env[PREFIX + 'RECONNECT_ON_ERROR'];
      else setEnv({ RECONNECT_ON_ERROR: value });
      const options = getRedisConfig(undefined, PREFIX) as RedisOptions;
      return (options.reconnectOnError as any)(new Error('READONLY'));
    };
    expect(answer('true')).toStrictEqual(true);
    expect(answer('false')).toStrictEqual(false);
    expect(answer('2')).toStrictEqual(2);
    expect(answer()).toBeUndefined();
  });

  it('keeps a reconnectOnError given in module options', () => {
    const reconnectOnError = () => 1 as const;
    const options = getRedisConfig(
      { reconnectOnError },
      PREFIX,
    ) as RedisOptions;
    expect(options.reconnectOnError).toBe(reconnectOnError);
  });
});
