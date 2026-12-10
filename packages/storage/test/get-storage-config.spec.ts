import { expect } from 'expect';
import { getStorageConfig } from '../src/get-storage-config.js';

const PREFIX = 'TEST_STORAGE_';

describe('getStorageConfig', () => {
  afterEach(() => {
    for (const key of Object.keys(process.env)) {
      if (key.startsWith(PREFIX)) delete process.env[key];
    }
  });

  function setEnv(vars: Record<string, string>) {
    for (const [k, v] of Object.entries(vars)) process.env[PREFIX + k] = v;
  }

  it('needs a provider', () => {
    expect(() => getStorageConfig({}, PREFIX)).toThrow(
      `You must provide a Storage provider or "${PREFIX}PROVIDER" env variable`,
    );
  });

  it('refuses an unknown provider', () => {
    setEnv({ PROVIDER: 'ftp' });
    expect(() => getStorageConfig({}, PREFIX)).toThrow(
      'Unknown Storage provider (ftp)',
    );
  });

  it('reads the default STORAGE_ prefix', () => {
    process.env.STORAGE_PROVIDER = 's3';
    process.env.STORAGE_S3_ENDPOINT = 'default-prefix';
    try {
      expect(getStorageConfig({}).s3!.endPoint).toStrictEqual('default-prefix');
    } finally {
      delete process.env.STORAGE_PROVIDER;
      delete process.env.STORAGE_S3_ENDPOINT;
    }
  });

  it('reads the S3 settings from environment variables', () => {
    setEnv({
      PROVIDER: 's3',
      S3_ENDPOINT: 'minio.local',
      S3_ACCESS_KEY: 'access',
      S3_SECRET_KEY: 'secret',
      S3_SSL: 'true',
      S3_PORT: '9000',
      S3_SESSION_TOKEN: 'token',
      S3_PART_SIZE: '5242880',
      S3_PATH_STYLE: 'true',
      S3_ACC_ENDPOINT: 'acc.local',
    });
    const options = getStorageConfig({}, PREFIX);
    expect(options.provider).toStrictEqual('s3');
    expect(options.s3).toStrictEqual({
      endPoint: 'minio.local',
      accessKey: 'access',
      secretKey: 'secret',
      useSSL: true,
      port: 9000,
      sessionToken: 'token',
      partSize: 5242880,
      pathStyle: true,
      s3AccelerateEndpoint: 'acc.local',
    });
  });

  it('keeps module options over environment variables', () => {
    setEnv({ PROVIDER: 's3', S3_ENDPOINT: 'env.local', S3_PORT: '9001' });
    const input = { s3: { endPoint: 'option.local' } } as any;
    const options = getStorageConfig(input, PREFIX);
    expect(options.s3!.endPoint).toStrictEqual('option.local');
    expect(options.s3!.port).toStrictEqual(9001);
    expect(input).toStrictEqual({ s3: { endPoint: 'option.local' } });
  });
});
