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
import { ElasticsearchCoreModule } from '../src/elasticsearch-core.module.js';
import {
  ELASTICSEARCH_CONNECTION_OPTIONS,
  ElasticsearchModule,
  ElasticsearchService,
} from '../src/index.js';

const NODE_URL = Symbol('NODE_URL');

@Module({
  providers: [{ provide: NODE_URL, useValue: 'http://config-node:9200' }],
  exports: [NODE_URL],
})
class ConfigModule {}

/** Builds a non-global module whose own provider injects the client. */
function createConsumerModule(elasticModule: DynamicModule, token: any) {
  @Injectable()
  class Consumer {
    constructor(@Inject(token) public client: ElasticsearchService) {}
  }

  @Module({ imports: [elasticModule], providers: [Consumer] })
  class ConsumerModule {}

  return { Consumer, ConsumerModule };
}

describe('ElasticsearchModule', () => {
  let app: INestApplication;

  it('forRoot', async () => {
    const module = await Test.createTestingModule({
      imports: [
        ElasticsearchModule.forRoot({
          useValue: { lazyConnect: true },
        }),
      ],
    }).compile();
    app = module.createNestApplication();
    await app.init();
    const options = await app.resolve(ELASTICSEARCH_CONNECTION_OPTIONS);
    expect(options).toBeDefined();
    expect(options.node).toEqual('http://localhost:9200');
    const client = await app.resolve(ElasticsearchService);
    expect(client).toBeDefined();
    expect(client).toBeInstanceOf(ElasticsearchService);
    await app.close();
  });

  it('forRootAsync', async () => {
    const module = await Test.createTestingModule({
      imports: [
        ElasticsearchModule.forRootAsync({
          useFactory: () => ({
            node: 'http://localhost:9201',
            lazyConnect: true,
          }),
        }),
      ],
    }).compile();
    app = module.createNestApplication();
    await app.init();
    const options = await app.resolve(ELASTICSEARCH_CONNECTION_OPTIONS);
    expect(options).toBeDefined();
    expect(options.node).toEqual('http://localhost:9201');
    const client = await app.resolve(ElasticsearchService);
    expect(client).toBeDefined();
    expect(client).toBeInstanceOf(ElasticsearchService);
    await app.close();
  });

  it('forRoot - multiple instances', async () => {
    const module = await Test.createTestingModule({
      imports: [
        ElasticsearchModule.forRoot({
          token: 'elastic1',
          useValue: {
            node: 'http://localhost:9201',
            lazyConnect: true,
          },
        }),
        ElasticsearchModule.forRoot({
          token: 'elastic2',
          useValue: {
            nodes: 'http://localhost:9202',
            lazyConnect: true,
          },
        }),
      ],
    }).compile();
    app = module.createNestApplication();
    await app.init();
    const elastic1 = await app.resolve('elastic1');
    expect(elastic1).toBeDefined();
    expect(elastic1).toBeInstanceOf(ElasticsearchService);
    const elastic2 = await app.resolve('elastic2');
    expect(elastic2).toBeDefined();
    expect(elastic2).toBeInstanceOf(ElasticsearchService);
    await app.close();
  });

  it('forRootAsync - multiple instances', async () => {
    const module = await Test.createTestingModule({
      imports: [
        ElasticsearchModule.forRootAsync({
          token: 'elastic1',
          useFactory: () => ({
            node: 'http://localhost:9201',
            lazyConnect: true,
          }),
        }),
        ElasticsearchModule.forRootAsync({
          token: 'elastic2',
          useFactory: () => ({
            node: 'http://localhost:9202',
            lazyConnect: true,
          }),
        }),
      ],
    }).compile();
    app = module.createNestApplication();
    await app.init();
    const elastic1 = await app.resolve('elastic1');
    expect(elastic1).toBeDefined();
    expect(elastic1).toBeInstanceOf(ElasticsearchService);
    const elastic2 = await app.resolve('elastic2');
    expect(elastic2).toBeDefined();
    expect(elastic2).toBeInstanceOf(ElasticsearchService);
    await app.close();
  });

  describe('injection from the importing module without global', () => {
    const cases: [string, () => DynamicModule, any][] = [
      [
        'forRoot',
        () => ElasticsearchModule.forRoot({ useValue: { lazyConnect: true } }),
        ElasticsearchService,
      ],
      [
        'forRootAsync',
        () =>
          ElasticsearchModule.forRootAsync({
            useFactory: () => ({ lazyConnect: true }),
          }),
        ElasticsearchService,
      ],
      [
        'forRoot with a custom token',
        () =>
          ElasticsearchModule.forRoot({
            token: 'my-elastic',
            useValue: { lazyConnect: true },
          }),
        'my-elastic',
      ],
      [
        'forRootAsync with a custom token',
        () =>
          ElasticsearchModule.forRootAsync({
            token: 'my-elastic',
            useFactory: () => ({ lazyConnect: true }),
          }),
        'my-elastic',
      ],
    ];
    for (const [name, factory, token] of cases) {
      it(name, async () => {
        const { Consumer, ConsumerModule } = createConsumerModule(
          factory(),
          token,
        );
        const moduleRef = await Test.createTestingModule({
          imports: [ConsumerModule],
        }).compile();
        try {
          const client = moduleRef.get(Consumer).client;
          expect(client).toBeInstanceOf(ElasticsearchService);
          expect(client).toBe(moduleRef.get(token, { strict: false }));
        } finally {
          await moduleRef.close();
        }
      });
    }
  });

  it('forRootAsync - injects providers of asyncOptions.imports', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ElasticsearchModule.forRootAsync({
          imports: [ConfigModule],
          inject: [NODE_URL],
          useFactory: (node: string) => ({ node, lazyConnect: true }),
        }),
      ],
    }).compile();
    try {
      const options = moduleRef.get(ELASTICSEARCH_CONNECTION_OPTIONS, {
        strict: false,
      });
      expect(options.node).toEqual('http://config-node:9200');
    } finally {
      await moduleRef.close();
    }
  });

  it('forRootAsync - calls useFactory once and shares its options', async () => {
    let calls = 0;
    const elasticModule = ElasticsearchModule.forRootAsync({
      useFactory: () => {
        calls++;
        return { node: 'http://factory-node:9200', lazyConnect: true };
      },
    });
    @Injectable()
    class Consumer {
      constructor(
        @Inject(ELASTICSEARCH_CONNECTION_OPTIONS) public options: any,
      ) {}
    }
    @Module({ imports: [elasticModule], providers: [Consumer] })
    class ConsumerModule {}

    const moduleRef = await Test.createTestingModule({
      imports: [ConsumerModule],
    }).compile();
    try {
      expect(calls).toEqual(1);
      const core = moduleRef.get(ElasticsearchCoreModule, { strict: false });
      expect(moduleRef.get(Consumer).options).toBe(
        (core as any).connectionOptions,
      );
    } finally {
      await moduleRef.close();
    }
  });

  it('forRoot - works without options', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ElasticsearchModule.forRoot()],
    }).compile();
    try {
      const options = moduleRef.get(ELASTICSEARCH_CONNECTION_OPTIONS, {
        strict: false,
      });
      expect(options.node).toEqual('http://localhost:9200');
      expect(
        moduleRef.get(ElasticsearchService, { strict: false }),
      ).toBeInstanceOf(ElasticsearchService);
    } finally {
      await moduleRef.close();
    }
  });

  it('forRoot - creates a Logger from a context name', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ElasticsearchModule.forRoot({
          logger: 'MyElastic',
          useValue: { lazyConnect: true },
        }),
      ],
    }).compile();
    try {
      const core = moduleRef.get(ElasticsearchCoreModule, { strict: false });
      const logger = (core as any).logger;
      expect(logger).toBeInstanceOf(Logger);
      expect(logger.context).toEqual('MyElastic');
    } finally {
      await moduleRef.close();
    }
  });

  it('forRoot - uses the given Logger instance', async () => {
    const logger = new Logger('Given');
    const moduleRef = await Test.createTestingModule({
      imports: [
        ElasticsearchModule.forRoot({
          logger,
          useValue: { lazyConnect: true },
        }),
      ],
    }).compile();
    try {
      const core = moduleRef.get(ElasticsearchCoreModule, { strict: false });
      expect((core as any).logger).toBe(logger);
    } finally {
      await moduleRef.close();
    }
  });

  describe('startup with a logger that has only log, error and warn', () => {
    function createLogger() {
      const calls: string[] = [];
      const logger = {
        log: (m: string) => calls.push('log: ' + m),
        error: (m: string) => calls.push('error: ' + m),
        warn: (m: string) => calls.push('warn: ' + m),
      };
      return { logger, calls };
    }

    /** Runs `fn` with `setTimeout` calling its callback at once. */
    async function withImmediateTimers(fn: () => Promise<unknown>) {
      const realSetTimeout = globalThis.setTimeout;
      globalThis.setTimeout = ((cb: () => void) => {
        cb();
        return realSetTimeout(() => undefined, 0);
      }) as any;
      try {
        return await fn();
      } finally {
        globalThis.setTimeout = realSetTimeout;
      }
    }

    it('logs the connection when the ping is slow', async () => {
      const { logger, calls } = createLogger();
      const client = { ping: () => Promise.resolve(true) };
      const core = new ElasticsearchCoreModule(client as any, logger as any, {
        node: 'http://localhost:9200',
      });
      await withImmediateTimers(() => core.onApplicationBootstrap());
      expect(calls).toStrictEqual([
        'log: ElasticSearch connection established',
      ]);
    });

    it('logs the nodes as verbose while waiting for a slow ping', async () => {
      const { logger, calls } = createLogger();
      (logger as any).verbose = (m: string) =>
        // eslint-disable-next-line no-control-regex
        calls.push('verbose: ' + m.replace(/\x1b\[[0-9;]*m/g, ''));
      const client = { ping: () => Promise.resolve(true) };
      const core = new ElasticsearchCoreModule(client as any, logger as any, {
        nodes: ['http://es1:9200', 'http://es2:9200'],
      });
      await withImmediateTimers(() => core.onApplicationBootstrap());
      expect(calls).toStrictEqual([
        'verbose: Waiting to connect to ElasticSearch [http://es1:9200,http://es2:9200]',
        'log: ElasticSearch connection established',
      ]);
    });

    it('does not ping when lazyConnect is true', async () => {
      const { logger, calls } = createLogger();
      let pinged = false;
      const client = {
        ping: () => {
          pinged = true;
          return Promise.resolve(true);
        },
      };
      const core = new ElasticsearchCoreModule(client as any, logger as any, {
        lazyConnect: true,
      });
      await core.onApplicationBootstrap();
      expect(pinged).toEqual(false);
      expect(calls).toStrictEqual([]);
    });

    it('logs the error when the ping fails', async () => {
      const { logger, calls } = createLogger();
      const client = {
        ping: () => Promise.reject(new Error('refused')),
      };
      const core = new ElasticsearchCoreModule(client as any, logger as any, {
        node: 'http://localhost:9200',
      });
      await expect(core.onApplicationBootstrap()).rejects.toThrow('refused');
      expect(calls).toStrictEqual([
        'error: ElasticSearch connection failed: refused',
      ]);
    });
  });
});
