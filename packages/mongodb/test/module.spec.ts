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
import { Db, MongoClient } from 'mongodb';
import { MONGODB_CONNECTION_OPTIONS, MongodbModule } from '../src/index.js';
import { MongodbCoreModule } from '../src/mongodb-core.module.js';

const DATABASE_NAME = Symbol('DATABASE_NAME');

@Module({
  providers: [{ provide: DATABASE_NAME, useValue: 'from-config' }],
  exports: [DATABASE_NAME],
})
class ConfigModule {}

/** Builds a non-global module whose own provider injects the client. */
function createConsumerModule(
  mongoModule: DynamicModule,
  token: any,
  dbToken: any,
) {
  @Injectable()
  class Consumer {
    constructor(
      @Inject(token) public client: MongoClient,
      @Inject(dbToken) public db: Db,
    ) {}
  }

  @Module({ imports: [mongoModule], providers: [Consumer] })
  class ConsumerModule {}

  return { Consumer, ConsumerModule };
}

describe('MongodbModule', () => {
  let app: INestApplication;

  it('forRoot', async () => {
    const module = await Test.createTestingModule({
      imports: [
        MongodbModule.forRoot({
          useValue: {
            database: 'test',
            lazyConnect: true,
          },
        }),
      ],
    }).compile();
    app = module.createNestApplication();
    await app.init();
    const options = await app.resolve(MONGODB_CONNECTION_OPTIONS);
    expect(options).toBeDefined();
    expect(options.url).toEqual('mongodb://localhost:27017');
    const client = await app.resolve(MongoClient);
    expect(client).toBeDefined();
    expect(client).toBeInstanceOf(MongoClient);
    const db = await app.resolve(Db);
    expect(db).toBeDefined();
    expect(db.databaseName).toEqual('test');
    await app.close();
  });

  it('forRootAsync', async () => {
    const module = await Test.createTestingModule({
      imports: [
        MongodbModule.forRootAsync({
          useFactory: () => ({
            database: 'test',
            lazyConnect: true,
          }),
        }),
      ],
    }).compile();
    app = module.createNestApplication();
    await app.init();
    const options = await app.resolve(MONGODB_CONNECTION_OPTIONS);
    expect(options).toBeDefined();
    expect(options.url).toEqual('mongodb://localhost:27017');
    const client = await app.resolve(MongoClient);
    expect(client).toBeDefined();
    expect(client).toBeInstanceOf(MongoClient);
    const db = await app.resolve(Db);
    expect(db).toBeDefined();
    expect(db.databaseName).toEqual('test');
    await app.close();
  });

  it('forRoot - multiple instances', async () => {
    const module = await Test.createTestingModule({
      imports: [
        MongodbModule.forRoot({
          token: 'mongo1',
          dbToken: 'db1',
          useValue: {
            database: 'test1',
            lazyConnect: true,
          },
        }),
        MongodbModule.forRoot({
          token: 'mongo2',
          dbToken: 'db2',
          useValue: {
            database: 'test2',
            lazyConnect: true,
          },
        }),
      ],
    }).compile();
    app = module.createNestApplication();
    await app.init();
    const mongo1 = await app.resolve('mongo1');
    expect(mongo1).toBeDefined();
    expect(mongo1).toBeInstanceOf(MongoClient);
    const db1: Db = await app.resolve('db1');
    expect(db1).toBeDefined();
    expect(db1.databaseName).toEqual('test1');
    const db2: Db = await app.resolve('db2');
    expect(db2).toBeDefined();
    expect(db2.databaseName).toEqual('test2');
    await app.close();
  });

  it('forRootAsync - multiple instances', async () => {
    const module = await Test.createTestingModule({
      imports: [
        MongodbModule.forRootAsync({
          token: 'mongo1',
          dbToken: 'db1',
          useFactory: () => ({
            database: 'test1',
            lazyConnect: true,
          }),
        }),
        MongodbModule.forRootAsync({
          token: 'mongo2',
          dbToken: 'db2',
          useFactory: () => ({
            database: 'test2',
            lazyConnect: true,
          }),
        }),
      ],
    }).compile();
    app = module.createNestApplication();
    await app.init();
    const mongo1 = await app.resolve('mongo1');
    expect(mongo1).toBeDefined();
    expect(mongo1).toBeInstanceOf(MongoClient);
    const db1: Db = await app.resolve('db1');
    expect(db1).toBeDefined();
    expect(db1.databaseName).toEqual('test1');
    const db2: Db = await app.resolve('db2');
    expect(db2).toBeDefined();
    expect(db2.databaseName).toEqual('test2');
    await app.close();
  });

  describe('injection from the importing module without global', () => {
    const cases: [string, () => DynamicModule, any, any][] = [
      [
        'forRoot',
        () =>
          MongodbModule.forRoot({
            useValue: { database: 'test', lazyConnect: true },
          }),
        MongoClient,
        Db,
      ],
      [
        'forRootAsync',
        () =>
          MongodbModule.forRootAsync({
            useFactory: () => ({ database: 'test', lazyConnect: true }),
          }),
        MongoClient,
        Db,
      ],
      [
        'forRoot with custom tokens',
        () =>
          MongodbModule.forRoot({
            token: 'my-mongo',
            dbToken: 'my-db',
            useValue: { database: 'test', lazyConnect: true },
          }),
        'my-mongo',
        'my-db',
      ],
    ];
    for (const [name, factory, token, dbToken] of cases) {
      it(name, async () => {
        const { Consumer, ConsumerModule } = createConsumerModule(
          factory(),
          token,
          dbToken,
        );
        const moduleRef = await Test.createTestingModule({
          imports: [ConsumerModule],
        }).compile();
        try {
          const consumer = moduleRef.get(Consumer);
          expect(consumer.client).toBeInstanceOf(MongoClient);
          expect(consumer.client).toBe(moduleRef.get(token, { strict: false }));
          expect(consumer.db.databaseName).toEqual('test');
        } finally {
          await moduleRef.close();
        }
      });
    }
  });

  it('forRootAsync - injects providers of asyncOptions.imports', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        MongodbModule.forRootAsync({
          imports: [ConfigModule],
          inject: [DATABASE_NAME],
          useFactory: (database: string) => ({ database, lazyConnect: true }),
        }),
      ],
    }).compile();
    try {
      const db = moduleRef.get(Db, { strict: false });
      expect(db.databaseName).toEqual('from-config');
    } finally {
      await moduleRef.close();
    }
  });

  it('forRoot - works without options', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [MongodbModule.forRoot()],
    }).compile();
    try {
      const options = moduleRef.get(MONGODB_CONNECTION_OPTIONS, {
        strict: false,
      });
      expect(options.url).toEqual('mongodb://localhost:27017');
      expect(moduleRef.get(MongoClient, { strict: false })).toBeInstanceOf(
        MongoClient,
      );
    } finally {
      await moduleRef.close();
    }
  });

  it('gives no Db when no database is set', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [MongodbModule.forRoot({ useValue: { lazyConnect: true } })],
    }).compile();
    try {
      const options = moduleRef.get(MONGODB_CONNECTION_OPTIONS, {
        strict: false,
      });
      expect(options.database).toBeUndefined();
      expect(moduleRef.get(Db, { strict: false })).toBeUndefined();
    } finally {
      await moduleRef.close();
    }
  });

  it('forRoot - creates a Logger from a context name', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        MongodbModule.forRoot({
          logger: 'MyMongo',
          useValue: { database: 'test', lazyConnect: true },
        }),
      ],
    }).compile();
    try {
      const core = moduleRef.get(MongodbCoreModule, { strict: false });
      const logger = (core as any).logger;
      expect(logger).toBeInstanceOf(Logger);
      expect(logger.context).toEqual('MyMongo');
    } finally {
      await moduleRef.close();
    }
  });

  it('forRoot - uses the given Logger instance', async () => {
    const logger = new Logger('Given');
    const moduleRef = await Test.createTestingModule({
      imports: [
        MongodbModule.forRoot({
          logger,
          useValue: { database: 'test', lazyConnect: true },
        }),
      ],
    }).compile();
    try {
      const core = moduleRef.get(MongodbCoreModule, { strict: false });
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
    async function withImmediateTimers(fn: () => unknown) {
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

    it('logs the connection when connecting is slow', async () => {
      const { logger, calls } = createLogger();
      const client = { connect: () => Promise.resolve() };
      const core = new MongodbCoreModule(
        client as any,
        { url: 'mongodb://localhost:27017' },
        logger as any,
      );
      await withImmediateTimers(() => core.onApplicationBootstrap());
      expect(calls).toStrictEqual(['log: MongoDB connection established']);
    });

    it('logs the url as verbose while waiting for a slow connection', async () => {
      const { logger, calls } = createLogger();
      (logger as any).verbose = (m: string) =>
        // eslint-disable-next-line no-control-regex
        calls.push('verbose: ' + m.replace(/\x1b\[[0-9;]*m/g, ''));
      const client = { connect: () => Promise.resolve() };
      const core = new MongodbCoreModule(
        client as any,
        { url: 'mongodb://db-host:27017' },
        logger as any,
      );
      await withImmediateTimers(() => core.onApplicationBootstrap());
      expect(calls).toStrictEqual([
        'verbose: Waiting to connect to MongoDB [mongodb://db-host:27017]',
        'log: MongoDB connection established',
      ]);
    });

    it('logs the error when connecting fails', async () => {
      const { logger, calls } = createLogger();
      const client = { connect: () => Promise.reject(new Error('refused')) };
      const core = new MongodbCoreModule(
        client as any,
        { url: 'mongodb://localhost:27017' },
        logger as any,
      );
      await expect(core.onApplicationBootstrap()).rejects.toThrow('refused');
      expect(calls).toStrictEqual([
        'error: MongoDB connection failed: refused',
      ]);
    });
  });
});
