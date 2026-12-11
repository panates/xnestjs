import {
  type DynamicModule,
  type INestApplication,
  Inject,
  Injectable,
  Logger,
  Module,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { expect } from 'expect';
import { Redis } from 'ioredis';
import {
  REDISESS_SESSION_OPTIONS,
  RedisessModule,
  SessionManager,
} from '../src/index.js';

const client = new Redis({ lazyConnect: true });

describe('RedisessModule', () => {
  let app: INestApplication;

  it('forRoot', async () => {
    const module = await Test.createTestingModule({
      imports: [
        RedisessModule.forRoot({
          useValue: {
            client,
            namespace: 'test',
          },
        }),
      ],
    }).compile();
    app = module.createNestApplication();
    await app.init();
    const options = await app.resolve(REDISESS_SESSION_OPTIONS);
    expect(options).toBeDefined();
    expect(options.namespace).toEqual('test');
    const sessionManager = await app.resolve(SessionManager);
    expect(sessionManager).toBeDefined();
    await app.close();
  });

  it('forRootAsync', async () => {
    const module = await Test.createTestingModule({
      imports: [
        RedisessModule.forRootAsync({
          useFactory: () => ({
            client,
            namespace: 'test',
          }),
        }),
      ],
    }).compile();
    app = module.createNestApplication();
    await app.init();
    const options = await app.resolve(REDISESS_SESSION_OPTIONS);
    expect(options).toBeDefined();
    expect(options.namespace).toEqual('test');
    const sessionManager = await app.resolve(SessionManager);
    expect(sessionManager).toBeDefined();
    await app.close();
  });
});

describe('RedisessModule injection', () => {
  @Injectable()
  class Consumer {
    constructor(
      @Inject(SessionManager) readonly sessionManager: SessionManager,
    ) {}
  }

  @Injectable()
  class ConfigService {
    readonly namespace = 'config-namespace';
  }

  @Module({ providers: [ConfigService], exports: [ConfigService] })
  class ConfigModule {}

  async function expectInjected(dynamicModule: DynamicModule) {
    @Module({ imports: [dynamicModule], providers: [Consumer] })
    class ConsumerModule {}

    const moduleRef = await Test.createTestingModule({
      imports: [ConsumerModule],
    }).compile();
    try {
      const sessionManager = moduleRef.get(Consumer).sessionManager;
      expect(sessionManager).toBeInstanceOf(SessionManager);
      expect(sessionManager).toBe(moduleRef.get(SessionManager));
    } finally {
      await moduleRef.close();
    }
  }

  it('injects the session manager into providers of the importing module (forRoot)', async () => {
    await expectInjected(
      RedisessModule.forRoot({ useValue: { client, namespace: 'test' } }),
    );
  });

  it('injects the session manager into providers of the importing module (forRootAsync)', async () => {
    await expectInjected(
      RedisessModule.forRootAsync({
        useFactory: () => ({ client, namespace: 'test' }),
      }),
    );
  });

  it('forRootAsync injects providers from asyncOptions.imports', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        RedisessModule.forRootAsync({
          imports: [ConfigModule],
          inject: [ConfigService],
          useFactory: (config: ConfigService) => ({
            client,
            namespace: config.namespace,
          }),
        }),
      ],
    }).compile();
    try {
      expect(moduleRef.get(REDISESS_SESSION_OPTIONS).namespace).toStrictEqual(
        'config-namespace',
      );
    } finally {
      await moduleRef.close();
    }
  });
});

describe('RedisessModule option types', () => {
  it('makes useValue optional and useFactory required', () => {
    // Only type-checked: forRoot without useValue must compile.
    const forRoot = () => RedisessModule.forRoot({ envPrefix: 'TEST_' });
    expect(typeof forRoot).toStrictEqual('function');
    // @ts-expect-error useFactory is required
    expect(() => RedisessModule.forRootAsync({ inject: [] })).toThrow();
  });
});

describe('RedisessCoreModule', () => {
  it('reads the session options from the environment when forRoot has no useValue', () => {
    process.env.TEST_CORE_SESSION_NAMESPACE = 'env-namespace';
    try {
      const dynamicModule = RedisessModule.forRoot({
        envPrefix: 'TEST_CORE_SESSION_',
      });
      const imported = dynamicModule.imports![0] as DynamicModule;
      const provider = imported.providers!.find(
        (p: any) => p.provide === REDISESS_SESSION_OPTIONS,
      ) as any;
      expect(provider.useValue.namespace).toStrictEqual('env-namespace');
      expect(provider.useValue.client).toBeUndefined();
    } finally {
      delete process.env.TEST_CORE_SESSION_NAMESPACE;
    }
  });

  it('provides a Logger with the given context when logger is a string', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        RedisessModule.forRoot({
          useValue: { client, namespace: 'test' },
          logger: 'Sessions',
        }),
      ],
    }).compile();
    try {
      const logger = moduleRef.get(Logger);
      expect(logger).toBeInstanceOf(Logger);
      expect((logger as any).context).toStrictEqual('Sessions');
    } finally {
      await moduleRef.close();
    }
  });

  it('provides the given Logger instance', async () => {
    const custom = new Logger('Custom');
    const moduleRef = await Test.createTestingModule({
      imports: [
        RedisessModule.forRoot({
          useValue: { client, namespace: 'test' },
          logger: custom,
        }),
      ],
    }).compile();
    try {
      expect(moduleRef.get(Logger)).toBe(custom);
    } finally {
      await moduleRef.close();
    }
  });

  it('quits the session manager at shutdown', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        RedisessModule.forRoot({ useValue: { client, namespace: 'test' } }),
      ],
    }).compile();
    const sessionManager = moduleRef.get(SessionManager);
    let quits = 0;
    const quit = sessionManager.quit;
    sessionManager.quit = function (this: SessionManager) {
      quits++;
      return quit.apply(this);
    };
    await moduleRef.close();
    expect(quits).toStrictEqual(1);
  });
});
