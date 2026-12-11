import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect } from 'expect';
import { getKafkaConfig } from '../src/get-kafka-config.js';

const PREFIX = 'TEST_KAFKA_';

describe('getKafkaConfig', () => {
  afterEach(() => {
    for (const key of Object.keys(process.env)) {
      if (key.startsWith(PREFIX)) delete process.env[key];
    }
  });

  function setEnv(vars: Record<string, string>) {
    for (const [k, v] of Object.entries(vars)) process.env[PREFIX + k] = v;
  }

  it('uses defaults when nothing is given', () => {
    const options = getKafkaConfig({}, PREFIX);
    expect(options.brokers).toStrictEqual(['localhost']);
    expect(options.consumer!.groupId).toStrictEqual('kafka_default_group');
    expect(options.lazyConnect).toStrictEqual(false);
    expect(options.ssl).toBeUndefined();
    expect(options.sasl).toBeUndefined();
    expect(options.retry).toBeUndefined();
  });

  it('reads the default KAFKA_ prefix', () => {
    process.env.KAFKA_BROKERS = 'default-prefix:9092';
    try {
      expect(getKafkaConfig({}).brokers).toStrictEqual(['default-prefix:9092']);
    } finally {
      delete process.env.KAFKA_BROKERS;
    }
  });

  it('reads options from environment variables', () => {
    setEnv({
      BROKERS: 'k1:9092, k2:9092',
      CLIENT_ID: 'client',
      CONNECT_TIMEOUT: '100',
      AUTH_TIMEOUT: '200',
      REAUTH_THRESHOLD: '300',
      REQUEST_TIMEOUT: '400',
      ENFORCE_REQUEST_TIMEOUT: 'true',
      CONSUMER_GROUP_ID: 'group',
      LAZY_CONNECT: 'true',
    });
    const options = getKafkaConfig({}, PREFIX);
    expect(options.brokers).toStrictEqual(['k1:9092', 'k2:9092']);
    expect(options.clientId).toStrictEqual('client');
    expect(options.connectionTimeout).toStrictEqual(100);
    expect(options.authenticationTimeout).toStrictEqual(200);
    expect(options.reauthenticationThreshold).toStrictEqual(300);
    expect(options.requestTimeout).toStrictEqual(400);
    expect(options.enforceRequestTimeout).toStrictEqual(true);
    expect(options.consumer!.groupId).toStrictEqual('group');
    expect(options.lazyConnect).toStrictEqual(true);
  });

  it('keeps module options over environment variables', () => {
    setEnv({ BROKERS: 'env:9092', CLIENT_ID: 'env', CONSUMER_GROUP_ID: 'env' });
    const input = {
      brokers: ['option:9092'],
      clientId: 'option',
      consumer: { groupId: 'option-group' },
    };
    const options = getKafkaConfig(input, PREFIX);
    expect(options.brokers).toStrictEqual(['option:9092']);
    expect(options.clientId).toStrictEqual('option');
    expect(options.consumer!.groupId).toStrictEqual('option-group');
    expect(input).toStrictEqual({
      brokers: ['option:9092'],
      clientId: 'option',
      consumer: { groupId: 'option-group' },
    });
  });

  it('reads retry settings when RETRIES is set', () => {
    setEnv({ RETRIES: '3', RETRY_MAX_TIME: '1000', RETRY_INITIAL_TIME: '100' });
    expect(getKafkaConfig({}, PREFIX).retry).toStrictEqual({
      retries: 3,
      maxRetryTime: 1000,
      initialRetryTime: 100,
    });
  });

  describe('SSL', () => {
    let dir: string;

    beforeEach(() => {
      dir = fs.mkdtempSync(path.join(os.tmpdir(), 'xnestjs-kafka-'));
    });

    afterEach(() => {
      fs.rmSync(dir, { recursive: true, force: true });
    });

    it('reads the certificate and key files and keeps the CA as content', () => {
      const certFile = path.join(dir, 'cert.pem');
      const keyFile = path.join(dir, 'key.pem');
      fs.writeFileSync(certFile, 'CERT CONTENT');
      fs.writeFileSync(keyFile, 'KEY CONTENT');
      setEnv({
        SSL: 'true',
        SSL_CA_CERT: 'CA CONTENT',
        SSL_CERT_FILE: certFile,
        SSL_KEY_FILE: keyFile,
        SSL_KEY_PASSPHRASE: 'phrase',
        SSL_REJECT_UNAUTHORIZED: 'true',
      });
      const ssl = getKafkaConfig({}, PREFIX).ssl as any;
      expect(ssl.ca).toStrictEqual(['CA CONTENT']);
      expect(String(ssl.cert)).toStrictEqual('CERT CONTENT');
      expect(String(ssl.key)).toStrictEqual('KEY CONTENT');
      expect(ssl.passphrase).toStrictEqual('phrase');
      expect(ssl.rejectUnauthorized).toStrictEqual(true);
      expect(ssl).not.toHaveProperty('checkServerIdentity');
    });

    it('sets only the options whose environment variables are set', () => {
      setEnv({ SSL: 'true' });
      expect(getKafkaConfig({}, PREFIX).ssl).toStrictEqual({});
    });

    it('reads SSL_REJECT_UNAUTHORIZED=false', () => {
      setEnv({ SSL: 'true', SSL_REJECT_UNAUTHORIZED: 'false' });
      const ssl = getKafkaConfig({}, PREFIX).ssl as any;
      expect(ssl.rejectUnauthorized).toStrictEqual(false);
      expect(ssl).not.toHaveProperty('ca');
    });

    it('throws when a file does not exist', () => {
      setEnv({ SSL: 'true', SSL_CERT_FILE: path.join(dir, 'missing.pem') });
      expect(() => getKafkaConfig({}, PREFIX)).toThrow(/ENOENT/);
    });
  });

  for (const mechanism of ['plain', 'scram-sha-256', 'scram-sha-512']) {
    it(`reads ${mechanism} SASL credentials`, () => {
      setEnv({ SASL: mechanism, SASL_USERNAME: 'user', SASL_PASSWORD: 'pass' });
      expect(getKafkaConfig({}, PREFIX).sasl).toStrictEqual({
        mechanism,
        username: 'user',
        password: 'pass',
      });
    });
  }

  it('reads AWS SASL credentials', () => {
    setEnv({
      SASL: 'aws',
      AWS_AUTH_IDENTITY: 'identity',
      AWS_ACCESS_KEY_ID: 'key-id',
      AWS_SECRET_ACCESS_KEY: 'secret',
      AWS_SESSION_TOKEN: 'token',
    });
    expect(getKafkaConfig({}, PREFIX).sasl).toStrictEqual({
      mechanism: 'aws',
      authorizationIdentity: 'identity',
      accessKeyId: 'key-id',
      secretAccessKey: 'secret',
      sessionToken: 'token',
    });
  });

  it('uses empty SASL credentials when only SASL is set', () => {
    setEnv({ SASL: 'plain' });
    expect(getKafkaConfig({}, PREFIX).sasl).toStrictEqual({
      mechanism: 'plain',
      username: '',
      password: '',
    });
  });

  it('uses empty AWS SASL credentials when only SASL=aws is set', () => {
    setEnv({ SASL: 'aws' });
    expect(getKafkaConfig({}, PREFIX).sasl).toStrictEqual({
      mechanism: 'aws',
      authorizationIdentity: '',
      accessKeyId: '',
      secretAccessKey: '',
      sessionToken: undefined,
    });
  });

  it('keeps the sasl module option over environment variables', () => {
    setEnv({ SASL: 'plain', SASL_USERNAME: 'env-user' });
    const sasl = { mechanism: 'plain', username: 'u', password: 'p' } as const;
    expect(getKafkaConfig({ sasl }, PREFIX).sasl).toStrictEqual(sasl);
  });

  it('ignores an unknown SASL mechanism', () => {
    setEnv({ SASL: 'unknown' });
    expect(getKafkaConfig({}, PREFIX).sasl).toBeUndefined();
  });
});
