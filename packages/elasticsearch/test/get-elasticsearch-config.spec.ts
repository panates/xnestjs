import { expect } from 'expect';
import { getElasticsearchConfig } from '../src/get-elasticsearch-config.js';

const PREFIX = 'TEST_ELASTIC_';

describe('getElasticsearchConfig', () => {
  afterEach(() => {
    for (const key of Object.keys(process.env)) {
      if (key.startsWith(PREFIX)) delete process.env[key];
    }
  });

  function setEnv(vars: Record<string, string>) {
    for (const [k, v] of Object.entries(vars)) process.env[PREFIX + k] = v;
  }

  it('uses localhost when no node is given', () => {
    const options = getElasticsearchConfig({}, PREFIX);
    expect(options.node).toStrictEqual('http://localhost:9200');
  });

  it('reads the default ELASTIC_ prefix', () => {
    process.env.ELASTIC_NODE = 'http://default-prefix:9200';
    try {
      expect(getElasticsearchConfig({}).node).toStrictEqual(
        'http://default-prefix:9200',
      );
    } finally {
      delete process.env.ELASTIC_NODE;
    }
  });

  it('reads a single node', () => {
    setEnv({ NODE: 'http://es1:9200' });
    const options = getElasticsearchConfig({}, PREFIX);
    expect(options.node).toStrictEqual('http://es1:9200');
  });

  it('splits a comma separated NODE into a list', () => {
    setEnv({ NODE: 'http://es1:9200, http://es2:9200' });
    const options = getElasticsearchConfig({}, PREFIX);
    expect(options.node).toStrictEqual(['http://es1:9200', 'http://es2:9200']);
  });

  it('splits a comma separated NODES into a list', () => {
    setEnv({ NODES: 'http://es1:9200,http://es2:9200' });
    const options = getElasticsearchConfig({}, PREFIX);
    expect(options.node).toBeUndefined();
    expect(options.nodes).toStrictEqual(['http://es1:9200', 'http://es2:9200']);
  });

  it('keeps module options over environment variables', () => {
    setEnv({ NODE: 'http://env:9200', NAME: 'env-name', MAX_RETRIES: '9' });
    const input = { node: 'http://option:9200', name: 'option-name' };
    const options = getElasticsearchConfig(input, PREFIX);
    expect(options.node).toStrictEqual('http://option:9200');
    expect(options.name).toStrictEqual('option-name');
    expect(options.maxRetries).toStrictEqual(9);
    expect(input).toStrictEqual({
      node: 'http://option:9200',
      name: 'option-name',
    });
  });

  it('reads numeric options', () => {
    setEnv({
      MAX_RETRIES: '5',
      REQUEST_TIMEOUT: '1000',
      PING_TIMEOUT: '500',
      MAX_RESPONSE_SIZE: '2048',
      MAX_COMPRESSED_RESPONSE_SIZE: '1024',
      CA_FINGERPRINT: 'AA:BB',
    });
    const options = getElasticsearchConfig({}, PREFIX);
    expect(options.maxRetries).toStrictEqual(5);
    expect(options.requestTimeout).toStrictEqual(1000);
    expect(options.pingTimeout).toStrictEqual(500);
    expect(options.maxResponseSize).toStrictEqual(2048);
    expect(options.maxCompressedResponseSize).toStrictEqual(1024);
    expect(options.caFingerprint).toStrictEqual('AA:BB');
  });

  it('reads basic auth', () => {
    setEnv({ AUTH_USERNAME: 'user', AUTH_PASSWORD: 'pass' });
    const options = getElasticsearchConfig({}, PREFIX);
    expect(options.auth).toStrictEqual({ username: 'user', password: 'pass' });
  });

  it('reads bearer auth', () => {
    setEnv({ AUTH_BEARER: 'token' });
    const options = getElasticsearchConfig({}, PREFIX);
    expect(options.auth).toStrictEqual({ bearer: 'token' });
  });

  it('reads an API key from AUTH_API_KEY', () => {
    setEnv({ AUTH_API_KEY: 'secret-key' });
    const options = getElasticsearchConfig({}, PREFIX);
    expect(options.auth).toStrictEqual({ apiKey: 'secret-key' });
  });

  it('reads an API key with its id', () => {
    setEnv({ AUTH_API_KEY: 'secret-key', API_KEY_ID: 'key-id' });
    const options = getElasticsearchConfig({}, PREFIX);
    expect(options.auth).toStrictEqual({
      apiKey: { id: 'key-id', api_key: 'secret-key' },
    });
  });

  it('builds TLS options when TLS is on', () => {
    setEnv({
      TLS: 'true',
      TLS_CA_CERT: 'ca',
      TLS_CERT_FILE: 'cert',
      TLS_KEY_FILE: 'key',
      TLS_KEY_PASSPHRASE: 'phrase',
      TLS_REJECT_UNAUTHORIZED: 'true',
    });
    const tls = getElasticsearchConfig({}, PREFIX).tls!;
    expect(tls.ca).toStrictEqual(['ca']);
    expect(tls.cert).toStrictEqual('cert');
    expect(tls.key).toStrictEqual('key');
    expect(tls.passphrase).toStrictEqual('phrase');
    expect(tls.rejectUnauthorized).toStrictEqual(true);
    const check = tls.checkServerIdentity!;
    expect(check('es1', { subject: { CN: 'es1' } } as any)).toBeUndefined();
    expect(check('es1', { subject: { CN: 'other' } } as any)).toBeInstanceOf(
      Error,
    );
  });

  it('leaves TLS unset when TLS is off', () => {
    const options = getElasticsearchConfig({}, PREFIX);
    expect(options.tls).toBeUndefined();
  });
});
