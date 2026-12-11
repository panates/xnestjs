import { type INestApplication, Injectable, Module } from '@nestjs/common';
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
              endPoint: 'play.min.io',
              port: 9000,
              useSSL: true,
              accessKey: 'accessKey',
              secretKey: 'secretKey',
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
              endPoint: 'play.min.io',
              port: 9000,
              useSSL: true,
              accessKey: 'accessKey',
              secretKey: 'secretKey',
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
        endPoint: 'play.min.io',
        accessKey: 'accessKey',
        secretKey: 'secretKey',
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
        providers: [{ provide: CONFIG, useValue: { endPoint: 'cfg.host' } }],
        exports: [CONFIG],
      })
      class ConfigModule {}

      const moduleRef = await Test.createTestingModule({
        imports: [
          StorageModule.forRootAsync({
            imports: [ConfigModule],
            inject: [CONFIG],
            useFactory: (config: { endPoint: string }) => ({
              provider: 's3',
              s3: { ...s3Options.s3, endPoint: config.endPoint },
            }),
          }),
        ],
      }).compile();
      try {
        const options = moduleRef.get<StorageOptions>(STORAGE_OPTIONS);
        expect(options.s3.endPoint).toBe('cfg.host');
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

  describe('StorageCoreModule providers', () => {
    it('registers no unused CLIENT_TOKEN alias', () => {
      const dynamicModule = StorageCoreModule.forRoot({
        useValue: {
          provider: 's3',
          s3: { endPoint: 'play.min.io', accessKey: 'a', secretKey: 'b' },
        },
      });
      const tokens = (dynamicModule.providers as any[]).map(p =>
        typeof p.provide === 'symbol' ? p.provide.description : p.provide,
      );
      expect(tokens).not.toContain('CLIENT_TOKEN');
    });
  });
});
