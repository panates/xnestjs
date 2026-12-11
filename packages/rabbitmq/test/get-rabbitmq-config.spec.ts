import { expect } from 'expect';
import { getRabbitmqConfig } from '../src/get-rabbitmq-config.js';

const PREFIX = 'TEST_RMQ_';

describe('getRabbitmqConfig', () => {
  afterEach(() => {
    for (const key of Object.keys(process.env)) {
      if (key.startsWith(PREFIX)) delete process.env[key];
    }
  });

  function setEnv(vars: Record<string, string>) {
    for (const [k, v] of Object.entries(vars)) process.env[PREFIX + k] = v;
  }

  it('uses localhost when no host is given', () => {
    expect(getRabbitmqConfig(undefined, PREFIX).hosts).toStrictEqual([
      'localhost:5672',
    ]);
  });

  it('reads the default RMQ_ prefix', () => {
    process.env.RMQ_HOSTS = 'default-prefix:5672';
    try {
      expect(getRabbitmqConfig().hosts).toStrictEqual(['default-prefix:5672']);
    } finally {
      delete process.env.RMQ_HOSTS;
    }
  });

  it('splits a host string and takes a host list as is', () => {
    expect(
      getRabbitmqConfig('rmq1:5672, rmq2:5672', PREFIX).hosts,
    ).toStrictEqual(['rmq1:5672', 'rmq2:5672']);
    expect(getRabbitmqConfig(['rmq1:5672'], PREFIX).hosts).toStrictEqual([
      'rmq1:5672',
    ]);
  });

  it('reads RMQ_HOSTS', () => {
    setEnv({ HOSTS: 'rmq1:5672,rmq2:5672' });
    expect(getRabbitmqConfig(undefined, PREFIX).hosts).toStrictEqual([
      'rmq1:5672',
      'rmq2:5672',
    ]);
  });

  it('falls back to RMQ_HOSTS when an options object has no hosts', () => {
    setEnv({ HOSTS: 'env-host:5672' });
    expect(getRabbitmqConfig({ vhost: '/app' }, PREFIX).hosts).toStrictEqual([
      'env-host:5672',
    ]);
    delete process.env[PREFIX + 'HOSTS'];
    expect(getRabbitmqConfig({ vhost: '/app' }, PREFIX).hosts).toStrictEqual([
      'localhost:5672',
    ]);
  });

  it('keeps module options over environment variables', () => {
    setEnv({ HOSTS: 'env-host:5672', VHOST: '/env', USERNAME: 'env-user' });
    const input = { hosts: ['option-host:5672'], vhost: '/option' };
    const options = getRabbitmqConfig(input, PREFIX);
    expect(options.hosts).toStrictEqual(['option-host:5672']);
    expect(options.vhost).toStrictEqual('/option');
    expect(options.username).toStrictEqual('env-user');
    expect(input).toStrictEqual({
      hosts: ['option-host:5672'],
      vhost: '/option',
    });
  });

  it('reads the documented environment variables', () => {
    setEnv({
      VHOST: '/v',
      USERNAME: 'user',
      PASSWORD: 'pass',
      ACQUIRE_TIMEOUT: '100',
      CONNECTION_NAME: 'my-app',
      CONNECTION_TIMEOUT: '200',
      FRAME_MAX: '4096',
      HEARTBEAT_INTERVAL: '30',
      MAX_CHANNELS: '10',
      RETRY_HIGH: '5000',
      RETRY_LOW: '500',
      NO_DELAY: 'true',
      LAZY_CONNECT: 'true',
    });
    const options = getRabbitmqConfig(undefined, PREFIX);
    expect(options).toStrictEqual({
      hosts: ['localhost:5672'],
      vhost: '/v',
      username: 'user',
      password: 'pass',
      acquireTimeout: 100,
      connectionName: 'my-app',
      connectionTimeout: 200,
      frameMax: 4096,
      heartbeat: 30,
      maxChannels: 10,
      retryHigh: 5000,
      retryLow: 500,
      noDelay: true,
      lazyConnect: true,
    });
  });

  it('leaves out options that are not set', () => {
    expect(getRabbitmqConfig(undefined, PREFIX)).toStrictEqual({
      hosts: ['localhost:5672'],
    });
  });
});
