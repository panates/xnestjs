import { expect } from 'expect';
import { getMongodbConfig } from '../src/get-mongodb-config.js';

const PREFIX = 'TEST_MONGODB_';

describe('getMongodbConfig', () => {
  const saved = { ...process.env };

  afterEach(() => {
    for (const key of Object.keys(process.env)) {
      if (key.startsWith(PREFIX)) delete process.env[key];
    }
    Object.assign(process.env, saved);
  });

  function setEnv(vars: Record<string, string>) {
    for (const [k, v] of Object.entries(vars)) process.env[PREFIX + k] = v;
  }

  it('uses localhost when nothing is given', () => {
    const options = getMongodbConfig({}, PREFIX);
    expect(options.url).toStrictEqual('mongodb://localhost:27017');
  });

  it('reads the default MONGODB_ prefix', () => {
    process.env.MONGODB_URL = 'mongodb://default-prefix:27017';
    try {
      expect(getMongodbConfig({}).url).toStrictEqual(
        'mongodb://default-prefix:27017',
      );
    } finally {
      delete process.env.MONGODB_URL;
    }
  });

  it('reads options from environment variables', () => {
    setEnv({
      URL: 'mongodb://env-host:27017',
      DATABASE: 'test-db',
      REPLICA_SET: 'rs0',
      TIMEOUT: '1000',
      CONNECT_TIMEOUT: '2000',
      SOCKET_TIMEOUT: '3000',
      USERNAME: 'user',
      PASSWORD: 'pass',
      AUTH_SOURCE: 'admin',
      APP_NAME: 'app',
      RETRY_READS: 'true',
      RETRY_WRITES: 'false',
    });
    const options = getMongodbConfig({}, PREFIX);
    expect(options.url).toStrictEqual('mongodb://env-host:27017');
    expect(options.database).toStrictEqual('test-db');
    expect(options.replicaSet).toStrictEqual('rs0');
    expect(options.timeoutMS).toStrictEqual(1000);
    expect(options.connectTimeoutMS).toStrictEqual(2000);
    expect(options.socketTimeoutMS).toStrictEqual(3000);
    expect(options.auth).toStrictEqual({ username: 'user', password: 'pass' });
    expect(options.authSource).toStrictEqual('admin');
    expect(options.appName).toStrictEqual('app');
    expect(options.retryReads).toStrictEqual(true);
    expect(options.retryWrites).toStrictEqual(false);
  });

  it('keeps module options over environment variables', () => {
    setEnv({ URL: 'mongodb://env-host:27017', DATABASE: 'env-db' });
    const input = {
      url: 'mongodb://option-host:27017',
      database: 'option-db',
      auth: { username: 'option-user', password: 'option-pass' },
    };
    const options = getMongodbConfig(input, PREFIX);
    expect(options.url).toStrictEqual('mongodb://option-host:27017');
    expect(options.database).toStrictEqual('option-db');
    expect(options.auth).toStrictEqual({
      username: 'option-user',
      password: 'option-pass',
    });
  });

  it('does not change the given options object', () => {
    setEnv({ DATABASE: 'env-db' });
    const input = { url: 'mongodb://option-host:27017' };
    getMongodbConfig(input, PREFIX);
    expect(input).toStrictEqual({ url: 'mongodb://option-host:27017' });
  });

  it('reads the pool sizes into their own options', () => {
    setEnv({ MAX_POOL_SIZE: '50', MIN_POOL_SIZE: '5' });
    const options = getMongodbConfig({}, PREFIX);
    expect(options.maxPoolSize).toStrictEqual(50);
    expect(options.minPoolSize).toStrictEqual(5);
  });

  it('keeps pool sizes given in module options', () => {
    const options = getMongodbConfig(
      { maxPoolSize: 20, minPoolSize: 2 },
      PREFIX,
    );
    expect(options.maxPoolSize).toStrictEqual(20);
    expect(options.minPoolSize).toStrictEqual(2);
  });

  it('reads the TLS validation switches separately', () => {
    setEnv({
      TLS: 'true',
      TLS_ALLOW_INVALID_CERTIFICATES: 'true',
      TLS_ALLOW_INVALID_HOSTNAMES: 'false',
    });
    const options = getMongodbConfig({}, PREFIX);
    expect(options.tls).toStrictEqual(true);
    expect(options.tlsAllowInvalidCertificates).toStrictEqual(true);
    expect(options.tlsAllowInvalidHostnames).toStrictEqual(false);
  });

  it('reads the proxy settings', () => {
    setEnv({
      PROXY_HOST: 'proxy.local',
      PROXY_PORT: '1080',
      PROXY_USERNAME: 'proxy-user',
      PROXY_PASSWORD: 'proxy-pass',
    });
    const options = getMongodbConfig({}, PREFIX);
    expect(options.proxyHost).toStrictEqual('proxy.local');
    expect(options.proxyPort).toStrictEqual(1080);
    expect(options.proxyUsername).toStrictEqual('proxy-user');
    expect(options.proxyPassword).toStrictEqual('proxy-pass');
  });

  it('reads HEARTBEAT_FREQUENCY into heartbeatFrequencyMS', () => {
    setEnv({ HEARTBEAT_FREQUENCY: '15000' });
    const options = getMongodbConfig({}, PREFIX);
    expect(options.heartbeatFrequencyMS).toStrictEqual(15000);
  });
});
