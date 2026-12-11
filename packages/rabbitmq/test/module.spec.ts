import {
  type DynamicModule,
  type INestApplication,
  Inject,
  Injectable,
  Module,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { expect } from 'expect';
import {
  RabbitmqModule,
  RMQ_CONNECTION_OPTIONS,
  RmqClient,
} from '../src/index.js';
import { RabbitmqCoreModule } from '../src/rabbitmq-core.module.js';

describe('RabbitmqModule', () => {
  let app: INestApplication;

  it('forRoot', async () => {
    const module = await Test.createTestingModule({
      imports: [
        RabbitmqModule.forRoot({
          useValue: { hosts: ['localhost'], lazyConnect: true },
        }),
      ],
    }).compile();
    app = module.createNestApplication();
    await app.init();
    const client = await app.resolve(RmqClient);
    expect(client).toBeDefined();
    expect(client).toBeInstanceOf(RmqClient);
    await app.close();
  });

  it('forRootAsync', async () => {
    const module = await Test.createTestingModule({
      imports: [
        RabbitmqModule.forRootAsync({
          useFactory: () => ({
            urls: ['localhost'],
            lazyConnect: true,
          }),
        }),
      ],
    }).compile();
    app = module.createNestApplication();
    await app.init();
    const client = await app.resolve(RmqClient);
    expect(client).toBeDefined();
    expect(client).toBeInstanceOf(RmqClient);
    await app.close();
  });

  it('forRoot - multiple instances', async () => {
    const module = await Test.createTestingModule({
      imports: [
        RabbitmqModule.forRoot({
          token: 'client1',
          useValue: {
            lazyConnect: true,
          },
        }),
        RabbitmqModule.forRoot({
          token: 'client2',
          useValue: {
            lazyConnect: true,
          },
        }),
      ],
    }).compile();
    app = module.createNestApplication();
    await app.init();
    const client1 = await app.resolve('client1');
    expect(client1).toBeDefined();
    expect(client1).toBeInstanceOf(RmqClient);
    const client2 = await app.resolve('client2');
    expect(client2).toBeDefined();
    expect(client2).toBeInstanceOf(RmqClient);
    expect(client2).not.toBe(client1);
    await app.close();
  });

  it('forRootAsync - multiple instances', async () => {
    const module = await Test.createTestingModule({
      imports: [
        RabbitmqModule.forRootAsync({
          token: 'client1',
          useFactory: () => ({
            urls: ['amqp://localhost:5672'],
            lazyConnect: true,
          }),
        }),
        RabbitmqModule.forRootAsync({
          token: 'client2',
          useFactory: () => ({
            urls: ['amqp://localhost:5673'],
            lazyConnect: true,
          }),
        }),
      ],
    }).compile();
    app = module.createNestApplication();
    await app.init();
    const client1 = await app.resolve('client1');
    expect(client1).toBeDefined();
    expect(client1).toBeInstanceOf(RmqClient);
    const client2 = await app.resolve('client2');
    expect(client2).toBeDefined();
    expect(client2).toBeInstanceOf(RmqClient);
    expect(client2).not.toBe(client1);
    await app.close();
  });
});

describe('RabbitmqModule injection', () => {
  @Injectable()
  class Consumer {
    constructor(@Inject(RmqClient) readonly client: RmqClient) {}
  }

  @Injectable()
  class ConfigService {
    readonly hosts = ['config-host:5672'];
  }

  @Module({ providers: [ConfigService], exports: [ConfigService] })
  class ConfigModule {}

  async function expectInjected(dynamicModule: DynamicModule) {
    @Module({ imports: [dynamicModule], providers: [Consumer] })
    class ConsumerModule {}

    const moduleRef = await Test.createTestingModule({
      imports: [ConsumerModule],
    }).compile();
    const client = moduleRef.get(RmqClient);
    try {
      expect(client).toBeInstanceOf(RmqClient);
      expect(moduleRef.get(Consumer).client).toBe(client);
    } finally {
      await client.close();
      await moduleRef.close();
    }
  }

  it('injects the client into providers of the importing module (forRoot)', async () => {
    await expectInjected(
      RabbitmqModule.forRoot({
        useValue: { hosts: ['localhost:1'], lazyConnect: true },
      }),
    );
  });

  it('injects the client into providers of the importing module (forRootAsync)', async () => {
    await expectInjected(
      RabbitmqModule.forRootAsync({
        useFactory: () => ({ hosts: ['localhost:1'], lazyConnect: true }),
      }),
    );
  });

  it('forRootAsync injects providers from asyncOptions.imports', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        RabbitmqModule.forRootAsync({
          imports: [ConfigModule],
          inject: [ConfigService],
          useFactory: (config: ConfigService) => ({
            hosts: config.hosts,
            lazyConnect: true,
          }),
        }),
      ],
    }).compile();
    const client = moduleRef.get(RmqClient);
    try {
      expect(moduleRef.get(RMQ_CONNECTION_OPTIONS).hosts).toStrictEqual([
        'config-host:5672',
      ]);
    } finally {
      await client.close();
      await moduleRef.close();
    }
  });
});

describe('RabbitmqCoreModule', () => {
  it('handles client error events when no logger is given', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        RabbitmqModule.forRoot({
          useValue: { hosts: ['localhost:1'], lazyConnect: true },
        }),
      ],
    }).compile();
    const client = moduleRef.get(RmqClient);
    try {
      expect(client.listenerCount('error')).toBeGreaterThan(0);
    } finally {
      await client.close();
      await moduleRef.close();
    }
  });

  it('passes connectionTimeout to onConnect at startup', async () => {
    const timeouts: any[] = [];
    const client = {
      onConnect: async (timeout?: number) => {
        timeouts.push(timeout);
      },
    };
    const logger = { log: () => undefined, verbose: () => undefined } as any;
    await new RabbitmqCoreModule(
      client as any,
      { hosts: ['h:5672'], connectionTimeout: 1234 },
      logger,
    ).onApplicationBootstrap();
    await new RabbitmqCoreModule(
      client as any,
      { hosts: ['h:5672'] },
      logger,
    ).onApplicationBootstrap();
    expect(timeouts).toStrictEqual([1234, undefined]);
  });
});
