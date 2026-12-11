import {
  type INestApplication,
  Injectable,
  Logger,
  Module,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { expect } from 'expect';
import {
  STORAGE_OPTIONS,
  StorageConnection,
  StorageModule,
  type StorageOptions,
} from '../src/index.js';
import { StorageCoreModule } from '../src/storage-core.module.js';

describe('StorageModule', () => {
  let app: INestApplication;

  it('forRoot (s3)', async () => {
    const module = await Test.createTestingModule({
      imports: [
        StorageModule.forRoot({
          useValue: {
            provider: 's3',
            s3: {
              region: 'us-east-1',
              endpoint: 'https://play.min.io:9000',
              credentials: {
                accessKeyId: 'accessKey',
                secretAccessKey: 'secretKey',
              },
            },
          },
        }),
      ],
    }).compile();
    app = module.createNestApplication();
    await app.init();
    const connection = await app.resolve(StorageConnection);
    expect(connection).toBeDefined();
    expect(connection).toBeInstanceOf(StorageConnection);
    await app.close();
  });

  it('forRootAsync (s3)', async () => {
    const module = await Test.createTestingModule({
      imports: [
        StorageModule.forRootAsync({
          useFactory: () => ({
            provider: 's3',
            s3: {
              region: 'us-east-1',
              endpoint: 'https://play.min.io:9000',
              credentials: {
                accessKeyId: 'accessKey',
                secretAccessKey: 'secretKey',
              },
            },
          }),
        }),
      ],
    }).compile();
    app = module.createNestApplication();
    await app.init();
    const connection = await app.resolve(StorageConnection);
    expect(connection).toBeDefined();
    expect(connection).toBeInstanceOf(StorageConnection);
    await app.close();
  });

  describe('injection without global', () => {
    const s3Options = {
      provider: 's3' as const,
      s3: {
        region: 'us-east-1',
        endpoint: 'https://play.min.io',
        credentials: { accessKeyId: 'accessKey', secretAccessKey: 'secretKey' },
      },
    };

    @Injectable()
    class Consumer {
      constructor(readonly connection: StorageConnection) {}
    }

    it('forRoot: providers of the importing module can inject the connection', async () => {
      @Module({
        imports: [StorageModule.forRoot({ useValue: s3Options })],
        providers: [Consumer],
      })
      class ConsumerModule {}

      const moduleRef = await Test.createTestingModule({
        imports: [ConsumerModule],
      }).compile();
      try {
        const consumer = moduleRef.get(Consumer);
        expect(consumer.connection).toBeInstanceOf(StorageConnection);
        expect(consumer.connection).toBe(moduleRef.get(StorageConnection));
      } finally {
        await moduleRef.close();
      }
    });

    it('forRootAsync: providers of the importing module can inject the connection', async () => {
      @Module({
        imports: [StorageModule.forRootAsync({ useFactory: () => s3Options })],
        providers: [Consumer],
      })
      class ConsumerModule {}

      const moduleRef = await Test.createTestingModule({
        imports: [ConsumerModule],
      }).compile();
      try {
        const consumer = moduleRef.get(Consumer);
        expect(consumer.connection).toBeInstanceOf(StorageConnection);
        expect(consumer.connection).toBe(moduleRef.get(StorageConnection));
      } finally {
        await moduleRef.close();
      }
    });

    it('forRootAsync: inject can reach providers of the modules in imports', async () => {
      const CONFIG = Symbol('CONFIG');

      @Module({
        providers: [
          { provide: CONFIG, useValue: { endpoint: 'https://cfg.host' } },
        ],
        exports: [CONFIG],
      })
      class ConfigModule {}

      const moduleRef = await Test.createTestingModule({
        imports: [
          StorageModule.forRootAsync({
            imports: [ConfigModule],
            inject: [CONFIG],
            useFactory: (config: { endpoint: string }) => ({
              provider: 's3',
              s3: { ...s3Options.s3, endpoint: config.endpoint },
            }),
          }),
        ],
      }).compile();
      try {
        const options = moduleRef.get<StorageOptions>(STORAGE_OPTIONS);
        expect(options.s3.endpoint).toBe('https://cfg.host');
      } finally {
        await moduleRef.close();
      }
    });
  });

  describe('forRootAsync options', () => {
    it('useFactory is required', () => {
      // @ts-expect-error useFactory is required in StorageModuleAsyncOptions
      const fn = () => StorageModule.forRootAsync({});
      expect(fn).toThrow('useFactory is required');
    });
  });

  describe('forRoot without options', () => {
    const saved: Record<string, string | undefined> = {};
    const keys = [
      'STORAGE_PROVIDER',
      'STORAGE_S3_ENDPOINT',
      'STORAGE_S3_ACCESS_KEY',
      'STORAGE_S3_SECRET_KEY',
    ];

    beforeEach(() => {
      for (const k of keys) {
        saved[k] = process.env[k];
        delete process.env[k];
      }
    });

    afterEach(() => {
      for (const k of keys) {
        if (saved[k] === undefined) delete process.env[k];
        else process.env[k] = saved[k];
      }
    });

    it('throws when no provider is set in the env', () => {
      expect(() => StorageModule.forRoot()).toThrow(
        'You must provide a Storage provider or "STORAGE_PROVIDER" env variable',
      );
    });

    it('reads the provider and S3 options from the env', async () => {
      process.env.STORAGE_PROVIDER = 's3';
      process.env.STORAGE_S3_ENDPOINT = 'https://env.host';
      process.env.STORAGE_S3_ACCESS_KEY = 'accessKey';
      process.env.STORAGE_S3_SECRET_KEY = 'secretKey';
      const moduleRef = await Test.createTestingModule({
        imports: [StorageModule.forRoot()],
      }).compile();
      try {
        const options = moduleRef.get<StorageOptions>(STORAGE_OPTIONS, {
          strict: false,
        });
        expect(options.provider).toBe('s3');
        expect(options.s3.endpoint).toBe('https://env.host');
        expect(
          moduleRef.get(StorageConnection, { strict: false }),
        ).toBeInstanceOf(StorageConnection);
      } finally {
        await moduleRef.close();
      }
    });
  });

  describe('module options', () => {
    const s3Options = {
      provider: 's3' as const,
      s3: { region: 'us-east-1', endpoint: 'https://play.min.io' },
    };

    it('registers the connection under a custom token', async () => {
      const moduleRef = await Test.createTestingModule({
        imports: [
          StorageModule.forRoot({ token: 'my-storage', useValue: s3Options }),
        ],
      }).compile();
      try {
        expect(moduleRef.get('my-storage', { strict: false })).toBeInstanceOf(
          StorageConnection,
        );
        expect(() =>
          moduleRef.get(StorageConnection, { strict: false }),
        ).toThrow();
      } finally {
        await moduleRef.close();
      }
    });

    it('creates a Logger from a context name', async () => {
      const moduleRef = await Test.createTestingModule({
        imports: [
          StorageModule.forRoot({ logger: 'MyStorage', useValue: s3Options }),
        ],
      }).compile();
      try {
        const logger = moduleRef.get(Logger, { strict: false });
        expect(logger).toBeInstanceOf(Logger);
        expect((logger as any).context).toBe('MyStorage');
      } finally {
        await moduleRef.close();
      }
    });

    it('registers the given Logger instance', async () => {
      const logger = new Logger('Given');
      const moduleRef = await Test.createTestingModule({
        imports: [StorageModule.forRoot({ logger, useValue: s3Options })],
      }).compile();
      try {
        expect(moduleRef.get(Logger, { strict: false })).toBe(logger);
      } finally {
        await moduleRef.close();
      }
    });

    it('the connection factory rejects an unknown provider', async () => {
      const dynamicModule = StorageCoreModule.forRoot({ useValue: s3Options });
      const provider = (dynamicModule.providers as any[]).find(
        p => p.provide === StorageConnection,
      );
      await expect(provider.useFactory({ provider: 'gcs' })).rejects.toThrow(
        'Unknown Storage provider (gcs)',
      );
    });
  });

  describe('StorageCoreModule providers', () => {
    it('registers no unused CLIENT_TOKEN alias', () => {
      const dynamicModule = StorageCoreModule.forRoot({
        useValue: {
          provider: 's3',
          s3: { region: 'us-east-1', endpoint: 'https://play.min.io' },
        },
      });
      const tokens = (dynamicModule.providers as any[]).map(p =>
        typeof p.provide === 'symbol' ? p.provide.description : p.provide,
      );
      expect(tokens).not.toContain('CLIENT_TOKEN');
    });
  });
});
