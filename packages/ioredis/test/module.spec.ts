import {
  type INestApplication,
  Inject,
  Injectable,
  Module,
} from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { expect } from 'expect';
import { Cluster, Redis } from 'ioredis';
import { RedisClient, RedisModule } from '../src/index.js';

describe('RedisModule', () => {
  let app: INestApplication;

  afterEach(() => app?.close());

  it('forRoot - standalone', async () => {
    const module = await Test.createTestingModule({
      imports: [
        RedisModule.forRoot({
          useValue: {
            host: 'localhost',
            lazyConnect: true,
          },
        }),
      ],
    }).compile();
    app = module.createNestApplication();
    await app.init();
    const redisClient = await app.resolve(RedisClient);
    expect(redisClient).toBeDefined();
    expect(redisClient).toBeInstanceOf(RedisClient);
    expect(redisClient.isCluster).toStrictEqual(false);
    expect(redisClient.cluster).not.toBeDefined();
    expect(redisClient.standalone).toBeInstanceOf(Redis);
    expect(redisClient.redis).toBeInstanceOf(Redis);
    expect(typeof redisClient.redis.bzpopmin).toStrictEqual('function');
  });

  it('forRootAsync - standalone', async () => {
    const module = await Test.createTestingModule({
      imports: [
        RedisModule.forRootAsync({
          useFactory: () => ({
            host: 'localhost',
            lazyConnect: true,
          }),
        }),
      ],
    }).compile();
    app = module.createNestApplication();
    await app.init();
    const redisClient = await app.resolve(RedisClient);
    expect(redisClient).toBeDefined();
    expect(redisClient).toBeInstanceOf(RedisClient);
    expect(redisClient.isCluster).toStrictEqual(false);
    expect(redisClient.cluster).not.toBeDefined();
    expect(redisClient.standalone).toBeInstanceOf(Redis);
    expect(redisClient.redis).toBeInstanceOf(Redis);
    expect(typeof redisClient.redis.bzpopmin).toStrictEqual('function');
  });

  it('forRoot - cluster', async () => {
    const module = await Test.createTestingModule({
      imports: [
        RedisModule.forRoot({
          useValue: {
            nodes: ['localhost'],
            lazyConnect: true,
          },
        }),
      ],
    }).compile();
    app = module.createNestApplication();
    await app.init();
    const redisClient = await app.resolve(RedisClient);
    expect(redisClient).toBeDefined();
    expect(redisClient).toBeInstanceOf(RedisClient);
    expect(redisClient.isCluster).toStrictEqual(true);
    expect(redisClient.cluster).toBeInstanceOf(Cluster);
    expect(redisClient.standalone).not.toBeDefined();
    expect(redisClient.redis).toBeInstanceOf(Cluster);
    expect(typeof redisClient.redis.bzpopmin).toStrictEqual('function');
  });

  it('forRootAsync - cluster', async () => {
    const module = await Test.createTestingModule({
      imports: [
        RedisModule.forRootAsync({
          useFactory: () => ({
            nodes: ['localhost'],
            lazyConnect: true,
          }),
        }),
      ],
    }).compile();
    app = module.createNestApplication();
    await app.init();
    const redisClient = await app.resolve(RedisClient);
    expect(redisClient).toBeDefined();
    expect(redisClient).toBeInstanceOf(RedisClient);
    expect(redisClient.isCluster).toStrictEqual(true);
    expect(redisClient.cluster).toBeInstanceOf(Cluster);
    expect(redisClient.standalone).not.toBeDefined();
    expect(redisClient.redis).toBeInstanceOf(Cluster);
    expect(typeof redisClient.redis.bzpopmin).toStrictEqual('function');
  });

  it('forRoot - multiple clients', async () => {
    const module = await Test.createTestingModule({
      imports: [
        RedisModule.forRoot({
          token: 'client1',
          useValue: {
            host: 'localhost',
            lazyConnect: true,
          },
        }),
        RedisModule.forRoot({
          token: 'client2',
          useValue: {
            nodes: ['localhost'],
            lazyConnect: true,
          },
        }),
      ],
    }).compile();
    app = module.createNestApplication();
    await app.init();
    const client1 = await app.resolve('client1');
    expect(client1).toBeDefined();
    expect(client1).toBeInstanceOf(RedisClient);
    expect(client1.isCluster).toStrictEqual(false);
    const client2 = await app.resolve('client2');
    expect(client2).toBeDefined();
    expect(client2).toBeInstanceOf(RedisClient);
    expect(client2.isCluster).toStrictEqual(true);
    expect(client2).not.toBe(client1);
  });

  it('forRootAsync - multiple clients', async () => {
    const module = await Test.createTestingModule({
      imports: [
        RedisModule.forRootAsync({
          token: 'client1',
          useFactory: () => ({
            host: 'localhost',
            lazyConnect: true,
          }),
        }),
        RedisModule.forRootAsync({
          token: 'client2',
          useFactory: () => ({
            nodes: ['localhost'],
            lazyConnect: true,
          }),
        }),
      ],
    }).compile();
    app = module.createNestApplication();
    await app.init();
    const client1 = await app.resolve('client1');
    expect(client1).toBeDefined();
    expect(client1).toBeInstanceOf(RedisClient);
    expect(client1.isCluster).toStrictEqual(false);
    const client2 = await app.resolve('client2');
    expect(client2).toBeDefined();
    expect(client2).toBeInstanceOf(RedisClient);
    expect(client2.isCluster).toStrictEqual(true);
    expect(client2).not.toBe(client1);
  });

  it('registerClient - parse host url', async () => {
    const module = await Test.createTestingModule({
      imports: [
        RedisModule.forRoot({
          useValue: {
            host: 'rediss://127.0.0.1:1234/2',
            lazyConnect: true,
          },
        }),
      ],
    }).compile();
    app = module.createNestApplication();
    await app.init();
    const redisClient = await app.resolve(RedisClient);
    expect(redisClient).toBeDefined();
    expect(redisClient).toBeInstanceOf(RedisClient);
    expect(redisClient.standalone?.options.host).toStrictEqual('127.0.0.1');
    expect(redisClient.standalone?.options.port).toStrictEqual(1234);
    expect(redisClient.standalone?.options.db).toStrictEqual(2);
    expect(redisClient.standalone?.options.tls).toStrictEqual(true);
  });

  it('registerClient - parse host url with credentials and no port', async () => {
    const module = await Test.createTestingModule({
      imports: [
        RedisModule.forRoot({
          useValue: {
            host: 'redis://user:secret@redis-host',
            lazyConnect: true,
          },
        }),
      ],
    }).compile();
    app = module.createNestApplication();
    await app.init();
    const options = (await app.resolve(RedisClient)).standalone!.options;
    expect(options.host).toStrictEqual('redis-host');
    expect(options.port).toStrictEqual(6379);
    expect(options.username).toStrictEqual('user');
    expect(options.password).toStrictEqual('secret');
    expect(options.db).toStrictEqual(0);
    expect(options.tls).toBeUndefined();
  });

  it('registerClient - refuses options without a host or nodes', async () => {
    await expect(
      Test.createTestingModule({
        imports: [RedisModule.forRoot({ useValue: { host: '' } })],
      }).compile(),
    ).rejects.toThrow('Invalid connection options');
  });

  describe('injection in a consumer module', () => {
    @Injectable()
    class Consumer {
      constructor(@Inject(RedisClient) readonly client: RedisClient) {}
    }

    const CONFIG = Symbol('CONFIG');

    @Module({
      providers: [{ provide: CONFIG, useValue: { host: 'config-host' } }],
      exports: [CONFIG],
    })
    class ConfigModule {}

    let moduleRef: TestingModule | undefined;

    afterEach(async () => {
      await moduleRef?.close();
      moduleRef = undefined;
    });

    it('forRoot - injects the client in a provider of the importing module', async () => {
      @Module({
        imports: [
          RedisModule.forRoot({
            useValue: { host: 'localhost', lazyConnect: true },
          }),
        ],
        providers: [Consumer],
      })
      class ConsumerModule {}

      moduleRef = await Test.createTestingModule({
        imports: [ConsumerModule],
      }).compile();
      const client = moduleRef.get(Consumer).client;
      expect(client).toBeInstanceOf(RedisClient);
      expect(client).toBe(moduleRef.get(RedisClient, { strict: false }));
    });

    it('forRootAsync - injects the client in a provider of the importing module', async () => {
      @Module({
        imports: [
          RedisModule.forRootAsync({
            useFactory: () => ({ host: 'localhost', lazyConnect: true }),
          }),
        ],
        providers: [Consumer],
      })
      class ConsumerModule {}

      moduleRef = await Test.createTestingModule({
        imports: [ConsumerModule],
      }).compile();
      const client = moduleRef.get(Consumer).client;
      expect(client).toBeInstanceOf(RedisClient);
      expect(client).toBe(moduleRef.get(RedisClient, { strict: false }));
    });

    it('forRootAsync - the factory injects a provider of a module in imports', async () => {
      moduleRef = await Test.createTestingModule({
        imports: [
          RedisModule.forRootAsync({
            imports: [ConfigModule],
            inject: [CONFIG],
            useFactory: (config: { host: string }) => ({
              host: config.host,
              lazyConnect: true,
            }),
          }),
        ],
      }).compile();
      const client = moduleRef.get(RedisClient, { strict: false });
      expect(client.standalone?.options.host).toStrictEqual('config-host');
    });
  });
});
