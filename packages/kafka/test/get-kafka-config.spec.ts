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

  it('builds SSL options when SSL is on', () => {
    setEnv({
      SSL: 'true',
      SSL_CA_CERT: 'ca',
      SSL_CERT_FILE: 'cert',
      SSL_KEY_FILE: 'key',
      SSL_KEY_PASSPHRASE: 'phrase',
      SSL_REJECT_UNAUTHORIZED: 'true',
    });
    const ssl = getKafkaConfig({}, PREFIX).ssl as any;
    expect(ssl.ca).toStrictEqual(['ca']);
    expect(ssl.cert).toStrictEqual('cert');
    expect(ssl.key).toStrictEqual('key');
    expect(ssl.passphrase).toStrictEqual('phrase');
    expect(ssl.rejectUnauthorized).toStrictEqual(true);
    expect(
      ssl.checkServerIdentity('k1', { subject: { CN: 'k1' } }),
    ).toBeUndefined();
    expect(
      ssl.checkServerIdentity('k1', { subject: { CN: 'other' } }),
    ).toBeInstanceOf(Error);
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

  it('ignores an unknown SASL mechanism', () => {
    setEnv({ SASL: 'unknown' });
    expect(getKafkaConfig({}, PREFIX).sasl).toBeUndefined();
  });
});
