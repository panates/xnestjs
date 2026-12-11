import {
  type DynamicModule,
  type INestApplication,
  Inject,
  Injectable,
  Logger,
  Module,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import colors from 'ansi-colors';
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

  function createLogger() {
    const calls: Record<string, string[]> = { log: [], error: [], verbose: [] };
    const logger = {
      calls,
      log: (m: string) => calls.log.push(m),
      error: (m: string) => calls.error.push(m),
      verbose: (m: string) => calls.verbose.push(m),
    };
    return logger;
  }

  /**
   * Runs `fn` with setTimeout and clearTimeout replaced, so the 1 second
   * waiting-log timer can be fired without waiting.
   */
  async function withFakeTimers(
    fn: (timers: {
      fire: () => void;
      delays: number[];
      cleared: () => boolean;
    }) => Promise<void>,
  ) {
    const originalSetTimeout = globalThis.setTimeout;
    const originalClearTimeout = globalThis.clearTimeout;
    const handle = { fake: true };
    const callbacks: (() => void)[] = [];
    const delays: number[] = [];
    let cleared = false;
    globalThis.setTimeout = ((cb: () => void, ms: number) => {
      callbacks.push(cb);
      delays.push(ms);
      return handle;
    }) as any;
    globalThis.clearTimeout = ((h: any) => {
      if (h === handle) cleared = true;
      else originalClearTimeout(h);
    }) as any;
    try {
      await fn({
        fire: () => callbacks.forEach(cb => cb()),
        delays,
        cleared: () => cleared,
      });
    } finally {
      globalThis.setTimeout = originalSetTimeout;
      globalThis.clearTimeout = originalClearTimeout;
    }
  }

  it('logs client error and connection events to the given logger', async () => {
    const logger = createLogger();
    const moduleRef = await Test.createTestingModule({
      imports: [
        RabbitmqModule.forRoot({
          useValue: { hosts: ['localhost:1'], lazyConnect: true },
          logger: logger as any,
        }),
      ],
    }).compile();
    const client = moduleRef.get(RmqClient);
    try {
      client.emit('error', new Error('boom'));
      client.emit('connection');
      expect(logger.calls.error).toContain('RabbitMQ connection error: boom');
      expect(logger.calls.log).toContain('RabbitMQ client connected');
    } finally {
      await client.close();
      await moduleRef.close();
    }
  });

  it('provides a Logger with the given context when logger is a string', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        RabbitmqModule.forRoot({
          useValue: { hosts: ['localhost:1'], lazyConnect: true },
          logger: 'MyRabbit',
        }),
      ],
    }).compile();
    const client = moduleRef.get(RmqClient);
    try {
      const logger = moduleRef.get(Logger);
      expect(logger).toBeInstanceOf(Logger);
      expect((logger as any).context).toStrictEqual('MyRabbit');
      expect(client.listenerCount('connection')).toBeGreaterThan(0);
    } finally {
      await client.close();
      await moduleRef.close();
    }
  });

  it('does not wait for the connection when lazyConnect is set or there are no hosts', async () => {
    let calls = 0;
    const client = {
      onConnect: async () => {
        calls++;
      },
    };
    await new RabbitmqCoreModule(client as any, {
      hosts: ['h:5672'],
      lazyConnect: true,
    }).onApplicationBootstrap();
    await new RabbitmqCoreModule(client as any, {
      hosts: [],
    }).onApplicationBootstrap();
    await new RabbitmqCoreModule(client as any, {}).onApplicationBootstrap();
    expect(calls).toStrictEqual(0);
  });

  it('logs that it is waiting when the connection takes over 1 second', async () => {
    const enabled = colors.enabled;
    colors.enabled = true;
    try {
      await withFakeTimers(async timers => {
        let connect!: () => void;
        const client = {
          onConnect: () =>
            new Promise<void>(resolve => {
              connect = resolve;
            }),
        };
        const logger = createLogger();
        const done = new RabbitmqCoreModule(
          client as any,
          { hosts: ['h1:5672', 'h2:5672'] },
          logger as any,
        ).onApplicationBootstrap();
        expect(timers.delays).toStrictEqual([1000]);
        timers.fire();
        connect();
        await done;
        expect(logger.calls.verbose).toStrictEqual([
          `Waiting to connect to RabbitMQ [${colors.blue('h1:5672,h2:5672')}]`,
        ]);
        expect(logger.calls.log).toStrictEqual([
          'RabbitMQ connection established',
        ]);
        expect(timers.cleared()).toStrictEqual(true);
      });
    } finally {
      colors.enabled = enabled;
    }
  });

  it('logs and rethrows a connection failure at startup', async () => {
    await withFakeTimers(async timers => {
      const error = new Error('connection timed out');
      const client = { onConnect: async () => Promise.reject(error) };
      const logger = createLogger();
      await expect(
        new RabbitmqCoreModule(
          client as any,
          { hosts: ['h:5672'] },
          logger as any,
        ).onApplicationBootstrap(),
      ).rejects.toBe(error);
      expect(logger.calls.error).toStrictEqual([
        'RabbitMQ connection failed: connection timed out',
      ]);
      expect(logger.calls.log).toStrictEqual([]);
      expect(timers.cleared()).toStrictEqual(true);
    });
  });

  it('closes the client at shutdown', async () => {
    let closes = 0;
    const client = {
      close: async () => {
        closes++;
      },
    };
    await new RabbitmqCoreModule(client as any, {
      lazyConnect: true,
    }).onApplicationShutdown();
    expect(closes).toStrictEqual(1);
  });
});
