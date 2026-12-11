import {
  type DynamicModule,
  type INestApplication,
  Inject,
  Injectable,
  Module,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import colors from 'ansi-colors';
import { expect } from 'expect';
import { Kafka, KAFKA_CONNECTION_OPTIONS, KafkaModule } from '../src/index.js';
import { KafkaCoreModule } from '../src/kafka-core.module.js';

describe('KafkaModule', () => {
  let app: INestApplication;

  it('forRoot', async () => {
    const module = await Test.createTestingModule({
      imports: [
        KafkaModule.forRoot({
          useValue: { lazyConnect: true },
        }),
      ],
    }).compile();
    app = module.createNestApplication();
    await app.init();
    const client = await app.resolve(Kafka);
    expect(client).toBeDefined();
    expect(client).toBeInstanceOf(Kafka);
    await app.close();
  });

  it('forRootAsync', async () => {
    const module = await Test.createTestingModule({
      imports: [
        KafkaModule.forRootAsync({
          useFactory: () => ({
            brokers: ['localhost'],
            lazyConnect: true,
          }),
        }),
      ],
    }).compile();
    app = module.createNestApplication();
    await app.init();
    const client = await app.resolve(Kafka);
    expect(client).toBeDefined();
    expect(client).toBeInstanceOf(Kafka);
    await app.close();
  });

  it('forRoot - multiple instances', async () => {
    const module = await Test.createTestingModule({
      imports: [
        KafkaModule.forRoot({
          token: 'client1',
          useValue: {
            brokers: ['localhost'],
            lazyConnect: true,
          },
        }),
        KafkaModule.forRoot({
          token: 'client2',
          useValue: {
            brokers: ['localhost'],
            lazyConnect: true,
          },
        }),
      ],
    }).compile();
    app = module.createNestApplication();
    await app.init();
    const client1 = await app.resolve('client1');
    expect(client1).toBeDefined();
    expect(client1).toBeInstanceOf(Kafka);
    const client2 = await app.resolve('client2');
    expect(client2).toBeDefined();
    expect(client2).toBeInstanceOf(Kafka);
    expect(client2).not.toBe(client1);
    await app.close();
  });

  it('forRootAsync - multiple instances', async () => {
    const module = await Test.createTestingModule({
      imports: [
        KafkaModule.forRootAsync({
          token: 'kafka1',
          useFactory: () => ({
            brokers: ['localhost'],
            lazyConnect: true,
          }),
        }),
        KafkaModule.forRootAsync({
          token: 'kafka2',
          useFactory: () => ({
            brokers: ['localhost'],
            lazyConnect: true,
          }),
        }),
      ],
    }).compile();
    app = module.createNestApplication();
    await app.init();
    const client1 = await app.resolve('kafka1');
    expect(client1).toBeDefined();
    expect(client1).toBeInstanceOf(Kafka);
    const client2 = await app.resolve('kafka2');
    expect(client2).toBeDefined();
    expect(client2).toBeInstanceOf(Kafka);
    expect(client2).not.toBe(client1);
    await app.close();
  });
});

describe('KafkaModule injection', () => {
  @Injectable()
  class Consumer {
    constructor(@Inject(Kafka) readonly client: Kafka) {}
  }

  @Injectable()
  class ConfigService {
    readonly brokers = ['config-host:9092'];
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
      const client = moduleRef.get(Consumer).client;
      expect(client).toBeInstanceOf(Kafka);
      expect(client).toBe(moduleRef.get(Kafka));
    } finally {
      await moduleRef.close();
    }
  }

  it('injects the client into providers of the importing module (forRoot)', async () => {
    await expectInjected(
      KafkaModule.forRoot({ useValue: { lazyConnect: true } }),
    );
  });

  it('injects the client into providers of the importing module (forRootAsync)', async () => {
    await expectInjected(
      KafkaModule.forRootAsync({ useFactory: () => ({ lazyConnect: true }) }),
    );
  });

  it('forRootAsync injects providers from asyncOptions.imports', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        KafkaModule.forRootAsync({
          imports: [ConfigModule],
          inject: [ConfigService],
          useFactory: (config: ConfigService) => ({
            brokers: config.brokers,
            lazyConnect: true,
          }),
        }),
      ],
    }).compile();
    try {
      expect(moduleRef.get(KAFKA_CONNECTION_OPTIONS).brokers).toStrictEqual([
        'config-host:9092',
      ]);
    } finally {
      await moduleRef.close();
    }
  });
});

describe('KafkaCoreModule lifecycle', () => {
  function createFakeInstance(emitDisconnect = true) {
    const listeners: Record<string, (() => void)[]> = {};
    const instance = {
      disconnects: 0,
      connect: async () => undefined,
      fetchTopicMetadata: async () => ({ topics: [] }),
      on(event: string, cb: () => void) {
        (listeners[event] ||= []).push(cb);
        return () => undefined;
      },
      emit(event: string) {
        for (const cb of listeners[event] || []) cb();
      },
      async disconnect() {
        instance.disconnects++;
        if (emitDisconnect) instance.emit(instance.kind + '.disconnect');
      },
      kind: '',
    };
    return instance;
  }

  function createFakeClient(emitDisconnect = true) {
    const created: ReturnType<typeof createFakeInstance>[] = [];
    const factory = (kind: string) =>
      function () {
        const instance = createFakeInstance(emitDisconnect);
        instance.kind = kind;
        created.push(instance);
        return instance;
      };
    return {
      created,
      admin: factory('admin'),
      consumer: factory('consumer'),
      producer: factory('producer'),
    };
  }

  const silentLogger = {
    log: () => undefined,
    error: () => undefined,
    verbose: () => undefined,
  } as any;

  it('disconnects admins created after startup at shutdown', async () => {
    const client = createFakeClient();
    const core = new KafkaCoreModule(
      client as any,
      { brokers: ['k1:9092'], lazyConnect: true },
      silentLogger,
    );
    await core.onApplicationBootstrap();
    const admin = (client as any).admin();
    const consumer = (client as any).consumer();
    const producer = (client as any).producer();
    await core.onApplicationShutdown();
    expect(admin.disconnects).toStrictEqual(1);
    expect(consumer.disconnects).toStrictEqual(1);
    expect(producer.disconnects).toStrictEqual(1);
  });

  it('does not disconnect an admin again after it emitted admin.disconnect', async () => {
    const client = createFakeClient();
    const core = new KafkaCoreModule(
      client as any,
      { brokers: ['k1:9092'], lazyConnect: true },
      silentLogger,
    );
    await core.onApplicationBootstrap();
    const admin = (client as any).admin();
    await admin.disconnect();
    await core.onApplicationShutdown();
    expect(admin.disconnects).toStrictEqual(1);
  });

  it('does not keep the startup check admin tracked', async () => {
    for (const emitDisconnect of [true, false]) {
      const client = createFakeClient(emitDisconnect);
      const core = new KafkaCoreModule(
        client as any,
        { brokers: ['k1:9092'] },
        silentLogger,
      );
      await core.onApplicationBootstrap();
      expect(client.created.length).toStrictEqual(1);
      await core.onApplicationShutdown();
      expect(client.created[0].disconnects).toStrictEqual(1);
    }
  });

  it('colors the broker list once in the waiting log', async () => {
    const enabled = colors.enabled;
    colors.enabled = true;
    try {
      const client = createFakeClient();
      client.admin = function () {
        const instance = createFakeInstance();
        instance.kind = 'admin';
        instance.connect = () =>
          new Promise(resolve => setTimeout(resolve, 1100));
        return instance;
      };
      const messages: string[] = [];
      const core = new KafkaCoreModule(
        client as any,
        { brokers: ['k1:9092', 'k2:9092'] },
        { ...silentLogger, verbose: (m: string) => messages.push(m) },
      );
      await core.onApplicationBootstrap();
      expect(messages).toStrictEqual([
        `Waiting to connect to Kafka brokers [${colors.blue('k1:9092,k2:9092')}]`,
      ]);
    } finally {
      colors.enabled = enabled;
    }
  });
});
