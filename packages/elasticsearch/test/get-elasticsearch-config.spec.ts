import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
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

  it('uses an empty password when only AUTH_USERNAME is set', () => {
    setEnv({ AUTH_USERNAME: 'user' });
    const options = getElasticsearchConfig({}, PREFIX);
    expect(options.auth).toStrictEqual({ username: 'user', password: '' });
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

  describe('TLS', () => {
    let tmpDir: string;
    let certFile: string;
    let keyFile: string;

    beforeEach(() => {
      tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'xnestjs-elastic-'));
      certFile = path.join(tmpDir, 'cert.pem');
      keyFile = path.join(tmpDir, 'key.pem');
      fs.writeFileSync(certFile, 'CERT CONTENT');
      fs.writeFileSync(keyFile, 'KEY CONTENT');
    });

    afterEach(() => {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    });

    it('reads the cert and key files and keeps the CA content', () => {
      setEnv({
        TLS: 'true',
        TLS_CA_CERT: 'CA CONTENT',
        TLS_CERT_FILE: certFile,
        TLS_KEY_FILE: keyFile,
        TLS_KEY_PASSPHRASE: 'phrase',
        TLS_REJECT_UNAUTHORIZED: 'false',
      });
      const tls = getElasticsearchConfig({}, PREFIX).tls!;
      expect(tls.ca).toStrictEqual(['CA CONTENT']);
      expect(String(tls.cert)).toStrictEqual('CERT CONTENT');
      expect(String(tls.key)).toStrictEqual('KEY CONTENT');
      expect(tls.passphrase).toStrictEqual('phrase');
      expect(tls.rejectUnauthorized).toStrictEqual(false);
    });

    it('sets no custom server identity check', () => {
      setEnv({ TLS: 'true', TLS_CA_CERT: 'CA CONTENT' });
      const tls = getElasticsearchConfig({}, PREFIX).tls!;
      expect(tls.checkServerIdentity).toBeUndefined();
    });

    it('sets only the fields whose variables are set', () => {
      setEnv({ TLS: 'true' });
      const tls = getElasticsearchConfig({}, PREFIX).tls!;
      expect(tls).toStrictEqual({});
    });

    it('sets rejectUnauthorized to true when its variable is true', () => {
      setEnv({ TLS: 'true', TLS_REJECT_UNAUTHORIZED: 'true' });
      const tls = getElasticsearchConfig({}, PREFIX).tls!;
      expect(tls.rejectUnauthorized).toStrictEqual(true);
    });

    it('throws when the cert file does not exist', () => {
      setEnv({
        TLS: 'true',
        TLS_CERT_FILE: path.join(tmpDir, 'missing.pem'),
      });
      expect(() => getElasticsearchConfig({}, PREFIX)).toThrow(/ENOENT/);
    });
  });

  it('leaves TLS unset when TLS is off', () => {
    const options = getElasticsearchConfig({}, PREFIX);
    expect(options.tls).toBeUndefined();
  });
});
