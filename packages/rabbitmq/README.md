# @xnestjs/rabbitmq

**@xnestjs/rabbitmq** is a powerful extension library for integrating RabbitMQ into your NestJS applications with ease.

[![NPM Version][npm-image]][npm-url]
[![NPM Downloads][downloads-image]][downloads-url]
[![CI Tests][ci-test-image]][ci-test-url]
[![Test Coverage][coveralls-image]][coveralls-url]

## 📦 Installation

Use npm:

```sh
npm install @xnestjs/rabbitmq
```

Or with yarn:

```sh
yarn add @xnestjs/rabbitmq
```

## 🚀 Getting Started

### Synchronous Registration

Here's how to register the RabbitMQ module synchronously in your NestJS application:

```ts
// my.module.ts
import { Module } from '@nestjs/common';
import { RabbitmqModule } from '@xnestjs/rabbitmq';

@Module({
  imports: [
    RabbitmqModule.forRoot({
      useValue: {
        hosts: ['localhost:5672'],
      },
    }),
  ],
})
export class MyModule {}
```

### Asynchronous Registration

For dynamic configuration (e.g., using a ConfigService), use the async registration method:

```ts
// my.module.ts
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { RabbitmqModule } from '@xnestjs/rabbitmq';

@Module({
  imports: [
    RabbitmqModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        hosts: config.get<string>('RMQ_HOSTS', 'localhost:5672').split(','),
      }),
    }),
  ],
})
export class MyModule {}
```

The module exports the connection (`RmqClient`), so providers of the module that imports `RabbitmqModule` can inject it.
Set `global: true` to inject it in every module.

## ⚙️ Environment Variables

The module supports configuration via environment variables. These can be used in place of or alongside the object-based
configuration. By default, variables are prefixed with `RMQ_`.

<!--- BEGIN env --->

| Environment Variable     | Type      | Default          | Description                                                                                                                                                                                                                                                                                                                  |
| ------------------------ | --------- | ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `RMQ_HOSTS`              | String[]! | `localhost:5672` | A list of RabbitMQ server hosts (hostname:port) to connect to. eg                                                                                                                                                                                                                                                            |
| `RMQ_VHOST`              | String    |                  | VHost                                                                                                                                                                                                                                                                                                                        |
| `RMQ_USERNAME`           | String    |                  | Username used for authenticating against the server                                                                                                                                                                                                                                                                          |
| `RMQ_PASSWORD`           | String    |                  | Password used for authenticating against the server                                                                                                                                                                                                                                                                          |
| `RMQ_ACQUIRE_TIMEOUT`    | Number    | `20000`          | Milliseconds to wait before aborting a Channel creation attempt.                                                                                                                                                                                                                                                             |
| `RMQ_CONNECTION_NAME`    | String    |                  | Custom name for the connection, visible in the server's management UI                                                                                                                                                                                                                                                        |
| `RMQ_CONNECTION_TIMEOUT` | Number    | `10000`          | Max wait time, in milliseconds, for a connection attempt. Also the time application startup waits for the connection.                                                                                                                                                                                                       |
| `RMQ_FRAME_MAX`          | Number    | `8192`           | Max size, in bytes, of AMQP data frames. Protocol max is 2^32-1. Actual value is negotiated with the server.                                                                                                                                                                                                                 |
| `RMQ_HEARTBEAT_INTERVAL` | Number    | `60`             | Period of time, in seconds, after which the TCP connection should be considered unreachable. Server may have its own max value, in which case the lowest of the two is used. A value of 0 will disable this feature. Heartbeats are sent every heartbeat / 2 seconds, so two missed heartbeats means the connection is dead. |
| `RMQ_MAX_CHANNELS`       | Number    | `2047`           | Maximum active AMQP channels. 65535 is the protocol max. The server may also have a max value, in which case the lowest of the two is used.                                                                                                                                                                                  |
| `RMQ_RETRY_HIGH`         | Number    | `30000`          | Max delay, in milliseconds, for exponential-backoff when reconnecting                                                                                                                                                                                                                                                        |
| `RMQ_RETRY_LOW`          | Number    | `1000`           | Step size, in milliseconds, for exponential-backoff when reconnecting                                                                                                                                                                                                                                                        |
| `RMQ_NO_DELAY`           | Boolean   | `false`          | Disable Nagle's algorithm for reduced latency. Disabling Nagle’s algorithm will enable the application to have many small packets in flight on the network at once, instead of a smaller number of large packets, which may increase load on the network, and may or may not benefit the application performance.            |
| `RMQ_LAZY_CONNECT`       | Boolean   | `false`          | If true, application startup does not wait for the connection. The client still starts connecting as soon as it is created.                                                                                                                                                                                               |

<!--- END env --->

> 💡 You can customize the environment variable prefix during module registration by passing the `envPrefix` option.

## 📚 License

MIT License

[npm-image]: https://img.shields.io/npm/v/@xnestjs/rabbitmq
[npm-url]: https://npmjs.org/package/@xnestjs/rabbitmq
[downloads-image]: https://img.shields.io/npm/dm/@xnestjs/rabbitmq.svg
[downloads-url]: https://npmjs.org/package/@xnestjs/rabbitmq
[ci-test-image]: https://github.com/panates/xnestjs/actions/workflows/test.yml/badge.svg
[ci-test-url]: https://github.com/panates/xnestjs/actions/workflows/test.yml
[coveralls-image]: https://img.shields.io/coveralls/panates/xnestjs/main.svg
[coveralls-url]: https://coveralls.io/r/panates/xnestjs
