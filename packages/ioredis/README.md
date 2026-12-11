# @xnestjs/ioredis

NestJS extension library for ioredis

[![NPM Version][npm-image]][npm-url]
[![NPM Downloads][downloads-image]][downloads-url]
[![CI Tests][ci-test-image]][ci-test-url]
[![Test Coverage][coveralls-image]][coveralls-url]

## Install

```sh
npm install @xnestjs/ioredis
# or using yarn
yarn add @xnestjs/ioredis
```

## Usage

### Register standalone sync

An example of nestjs module that creates RedisClient with standalone connection.

```ts
// module.ts
import { Module } from '@nestjs/common';
import { RedisModule } from '@xnestjs/ioredis';

@Module({
  imports: [
    RedisModule.forRoot({
      useValue: {
        host: 'localhost',
        port: 6379,
      },
    }),
  ],
})
export class MyModule {}
```

### Register cluster sync

An example of nestjs module that creates RedisClient with cluster connection.

```ts
// module.ts
import { Module } from '@nestjs/common';
import { RedisModule } from '@xnestjs/ioredis';

@Module({
  imports: [
    RedisModule.forRoot({
      useValue: {
        nodes: ['localhost'],
      },
    }),
  ],
})
export class MyModule {}
```

### Register standalone async

An example of nestjs module that creates RedisClient with standalone connection async

```ts
// module.ts
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { RedisModule } from '@xnestjs/ioredis';

@Module({
  imports: [
    RedisModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        host: config.get('REDIS_HOST'),
      }),
    }),
  ],
})
export class MyModule {}
```

### Register cluster async

An example of nestjs module that creates RedisClient with cluster connection async

```ts
// module.ts
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { RedisModule } from '@xnestjs/ioredis';

@Module({
  imports: [
    RedisModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        nodes: config.get<string>('REDIS_NODES', '').split(','),
      }),
    }),
  ],
})
export class MyModule {}
```

## Environment Variables

The library supports configuration through environment variables. Environment variables below is accepted.
All environment variables starts with prefix (REDIS\_). This can be configured while registering the module.

<!--- BEGIN env --->

### Standalone Connection Variables

The following environment variables apply to the standalone connection.

| Environment Variable | Type   | Default   | Description          |
| -------------------- | ------ | --------- | -------------------- |
| REDIS_HOST           | String | localhost | Redis server host    |
| REDIS_PORT           | Number | 6379      | Redis server port    |

### Cluster Connection Variables

The following environment variables apply to the cluster connection.

| Environment Variable | Type   | Default | Description                                                                                                  |
| -------------------- | ------ | ------- | ------------------------------------------------------------------------------------------------------------ |
| REDIS_NODES          | String |         | Comma separated cluster nodes (`host:port`). Connects to a cluster when neither a host nor REDIS_HOST is set. |

### Common Variables

| Environment Variable          | Type    | Default | Description                                                                                                                       |
| ----------------------------- | ------- | ------- | --------------------------------------------------------------------------------------------------------------------------------- |
| REDIS_DB                      | Number  | 0       | Database index                                                                                                                    |
| REDIS_USERNAME                | String  |         | Username to authenticate with                                                                                                     |
| REDIS_PASSWORD                | String  |         | If set, client will send AUTH command with the value of this option as the first argument when connected.                         |
| REDIS_CONNECTION_NAME         | String  |         | If set, client will send CLIENT SETNAME command with the value of this option when connected.                                     |
| REDIS_AUTO_RESUBSCRIBE        | Boolean |         | When the client reconnects, channels subscribed in the previous connection will be resubscribed automatically if value is `true`. |
| REDIS_RECONNECT_ON_ERROR      | Number  |         | What to do on a reconnectable error: one of `0`, `1`, `2`, `true` or `false`.                                                   |
| REDIS_CONNECT_TIMEOUT         | Number  | 10000   | How long the client will wait before killing a socket due to inactivity during initial connection.                                |
| REDIS_SOCKET_TIMEOUT          | Number  |         | Defines the socket timeout value                                                                                                  |
| REDIS_KEEP_ALIVE              | Number  | 30000   | Initial delay in milliseconds of the TCP keep-alive.                                                                                  |
| REDIS_NO_DELAY                | Boolean |         | Enable/disable the use of Nagle's algorithm.                                                                                      |
| REDIS_MAX_RETRIES_PER_REQUEST | Number  |         | Defines max retries per request value                                                                                             |
| REDIS_LAZY_CONNECT            | Boolean | false   | Connects on the first command instead of at startup.                                                                              |

<!--- END env --->

[npm-image]: https://img.shields.io/npm/v/@xnestjs/ioredis
[npm-url]: https://npmjs.org/package/@xnestjs/ioredis
[downloads-image]: https://img.shields.io/npm/dm/@xnestjs/ioredis.svg
[downloads-url]: https://npmjs.org/package/@xnestjs/ioredis
[ci-test-image]: https://github.com/panates/xnestjs/actions/workflows/test.yml/badge.svg
[ci-test-url]: https://github.com/panates/xnestjs/actions/workflows/test.yml
[coveralls-image]: https://img.shields.io/coveralls/panates/xnestjs/main.svg
[coveralls-url]: https://coveralls.io/r/panates/xnestjs
