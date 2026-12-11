import { expect } from 'expect';
import { getRedisessConfig } from '../src/get-redisess-config.js';

const PREFIX = 'TEST_SESSION_';

describe('getRedisessConfig', () => {
  afterEach(() => {
    for (const key of Object.keys(process.env)) {
      if (key.startsWith(PREFIX)) delete process.env[key];
    }
  });

  it('wipes every 5000 ms when nothing is given', () => {
    const options = getRedisessConfig({}, PREFIX);
    expect(options.wipeInterval).toStrictEqual(5000);
    expect(options.namespace).toBeUndefined();
    expect(options.ttl).toBeUndefined();
  });

  it('reads the default SESSION_ prefix', () => {
    process.env.SESSION_NAMESPACE = 'default-prefix';
    try {
      expect(getRedisessConfig({}).namespace).toStrictEqual('default-prefix');
    } finally {
      delete process.env.SESSION_NAMESPACE;
    }
  });

  it('reads options from environment variables', () => {
    process.env[PREFIX + 'NAMESPACE'] = 'app';
    process.env[PREFIX + 'TTL'] = '600';
    process.env[PREFIX + 'WIPE_INTERVAL'] = '1000';
    const options = getRedisessConfig({}, PREFIX);
    expect(options.namespace).toStrictEqual('app');
    expect(options.ttl).toStrictEqual(600);
    expect(options.wipeInterval).toStrictEqual(1000);
  });

  it('keeps module options over environment variables', () => {
    process.env[PREFIX + 'NAMESPACE'] = 'env';
    process.env[PREFIX + 'TTL'] = '600';
    const input = { namespace: 'option', wipeInterval: 2000 };
    const options = getRedisessConfig(input, PREFIX);
    expect(options.namespace).toStrictEqual('option');
    expect(options.ttl).toStrictEqual(600);
    expect(options.wipeInterval).toStrictEqual(2000);
    expect(input).toStrictEqual({ namespace: 'option', wipeInterval: 2000 });
  });
});
