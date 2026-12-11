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
    process.env.STORAGE_S3_REGION = 'eu-west-1';
    try {
      expect(getStorageConfig({}).s3.region).toStrictEqual('eu-west-1');
    } finally {
      delete process.env.STORAGE_PROVIDER;
      delete process.env.STORAGE_S3_REGION;
    }
  });

  it('reads the AWS SDK settings from environment variables', () => {
    setEnv({
      PROVIDER: 's3',
      S3_REGION: 'eu-central-1',
      S3_ENDPOINT: 'http://minio.local:9000',
      S3_FORCE_PATH_STYLE: 'true',
      S3_ACCELERATE: 'false',
      S3_ACCESS_KEY: 'access',
      S3_SECRET_KEY: 'secret',
      S3_SESSION_TOKEN: 'token',
      S3_PART_SIZE: '8388608',
    });
    expect(getStorageConfig({}, PREFIX)).toStrictEqual({
      provider: 's3',
      s3: {
        region: 'eu-central-1',
        endpoint: 'http://minio.local:9000',
        forcePathStyle: true,
        useAccelerateEndpoint: false,
        credentials: {
          accessKeyId: 'access',
          secretAccessKey: 'secret',
          sessionToken: 'token',
        },
      },
      partSize: 8388608,
    });
  });

  it('leaves unset settings out so the AWS SDK defaults apply', () => {
    setEnv({ PROVIDER: 's3' });
    expect(getStorageConfig({}, PREFIX)).toStrictEqual({
      provider: 's3',
      s3: {},
    });
  });

  it('takes credentials from env only when both keys are set', () => {
    setEnv({ PROVIDER: 's3', S3_ACCESS_KEY: 'access' });
    expect(getStorageConfig({}, PREFIX).s3.credentials).toBeUndefined();
  });

  it('leaves the session token out when it is not set', () => {
    setEnv({ PROVIDER: 's3', S3_ACCESS_KEY: 'a', S3_SECRET_KEY: 's' });
    expect(getStorageConfig({}, PREFIX).s3.credentials).toStrictEqual({
      accessKeyId: 'a',
      secretAccessKey: 's',
      sessionToken: undefined,
    });
  });

  it('keeps module options over environment variables', () => {
    setEnv({
      PROVIDER: 's3',
      S3_REGION: 'env-region',
      S3_ENDPOINT: 'http://env.local',
      S3_ACCESS_KEY: 'env-access',
      S3_SECRET_KEY: 'env-secret',
      S3_PART_SIZE: '1',
    });
    const credentials = { accessKeyId: 'opt', secretAccessKey: 'opt' };
    const input = {
      s3: { region: 'opt-region', credentials },
      partSize: 6291456,
    };
    const options = getStorageConfig(input, PREFIX);
    expect(options.s3.region).toStrictEqual('opt-region');
    expect(options.s3.endpoint).toStrictEqual('http://env.local');
    expect(options.s3.credentials).toBe(credentials);
    expect(options.partSize).toStrictEqual(6291456);
    expect(input).toStrictEqual({
      s3: { region: 'opt-region', credentials },
      partSize: 6291456,
    });
  });

  it('keeps class instances such as a request handler as they are', () => {
    class Handler {
      handle() {}
    }
    const requestHandler = new Handler();
    const options = getStorageConfig(
      { provider: 's3', s3: { requestHandler: requestHandler as any } },
      PREFIX,
    );
    expect(options.s3.requestHandler).toBe(requestHandler);
  });

  it('refuses a part size that is not an integer', () => {
    setEnv({ PROVIDER: 's3', S3_PART_SIZE: 'big' });
    expect(() => getStorageConfig({}, PREFIX)).toThrow(TypeError);
  });
});
