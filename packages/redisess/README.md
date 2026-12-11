# @xnestjs/redisess

NestJS extension library for Redisess

[![NPM Version][npm-image]][npm-url]
[![NPM Downloads][downloads-image]][downloads-url]
[![CI Tests][ci-test-image]][ci-test-url]
[![Test Coverage][coveralls-image]][coveralls-url]

## Install

```sh
npm install @xnestjs/redisess
# or using yarn
yarn add @xnestjs/redisess
```

## Usage

### Register sync

An example of nestjs module that import the @xnestjs/redisess

```ts
// module.ts
import { Module } from '@nestjs/common';
import { RedisessModule } from '@xnestjs/redisess';
import { Redis } from 'ioredis';

const client = new Redis();

@Module({
  imports: [
    RedisessModule.forRoot({
      useValue: {
        client,
        namespace: 'sessions',
      },
    }),
  ],
})
export class MyModule {}
```

### Register async

An example of nestjs module that import the @xnestjs/redisess async

```ts
// module.ts
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { RedisessModule } from '@xnestjs/redisess';
import { Redis } from 'ioredis';

const client = new Redis();

@Module({
  imports: [
    RedisessModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        client,
        namespace: config.get('SESSION_NAMESPACE'),
      }),
    }),
  ],
})
export class MyModule {}
```

The module exports the `SessionManager`, so providers of the module that imports `RedisessModule` can inject it.
Set `global: true` to inject it in every module.

## Environment Variables

The library supports configuration through environment variables. Environment variables below is accepted.
All environment variables starts with prefix (SESSION\_). This can be configured while registering the module.

<!--- BEGIN env --->

| Environment Variable  | Type   | Default | Description                        |
| --------------------- | ------ | ------- | ---------------------------------- |
| SESSION_NAMESPACE     | String |         |                                    |
| SESSION_TTL           | Number | 1800    | Time-To-Live value in seconds      |
| SESSION_WIPE_INTERVAL | Number | 5000    | Interval in ms to run wipe process |

<!--- END env --->

[npm-image]: https://img.shields.io/npm/v/@xnestjs/redisess
[npm-url]: https://npmjs.org/package/@xnestjs/redisess
[downloads-image]: https://img.shields.io/npm/dm/@xnestjs/redisess.svg
[downloads-url]: https://npmjs.org/package/@xnestjs/redisess
[ci-test-image]: https://github.com/panates/xnestjs/actions/workflows/test.yml/badge.svg
[ci-test-url]: https://github.com/panates/xnestjs/actions/workflows/test.yml
[coveralls-image]: https://img.shields.io/coveralls/panates/xnestjs/main.svg
[coveralls-url]: https://coveralls.io/r/panates/xnestjs
