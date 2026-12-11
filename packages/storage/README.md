# @xnestjs/storage

NestJS extension library for file storage on Amazon S3 and S3-compatible servers (such as MinIO)

[![NPM Version][npm-image]][npm-url]
[![NPM Downloads][downloads-image]][downloads-url]
[![CI Tests][ci-test-image]][ci-test-url]
[![Test Coverage][coveralls-image]][coveralls-url]

## Install

```sh
npm install @xnestjs/storage
# or using yarn
yarn add @xnestjs/storage
```

## Usage

### Register sync

An example of nestjs module that import the @xnestjs/storage

```ts
// module.ts
import { Module } from '@nestjs/common';
import { StorageModule } from '@xnestjs/storage';

@Module({
  imports: [
    StorageModule.forRoot({
      useValue: {
        provider: 's3',
        s3: {
          endPoint: 'play.min.io',
          port: 9000,
          useSSL: true,
          accessKey: 'accessKey',
          secretKey: 'secretKey',
        },
      },
    }),
  ],
})
export class MyModule {}
```

### Register async

An example of nestjs module that import the @xnestjs/storage async

```ts
// module.ts
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { StorageModule } from '@xnestjs/storage';

@Module({
  imports: [
    StorageModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        provider: 's3',
        s3: {
          endPoint: config.get('S3_ENDPOINT'),
        },
      }),
    }),
  ],
})
export class MyModule {}
```

## Environment Variables

The library supports configuration through environment variables. Environment variables below is accepted.
All environment variables starts with prefix (STORAGE\_). This can be configured while registering the module.

<!--- BEGIN env --->

| Environment Variable | Type | Default | Description                         |
| -------------------- | ---- | ------- | ----------------------------------- |
| STORAGE_PROVIDER     | Enum |         | Storage Provider `s3` for Amazon S3 |

## Amazon S3 Environment Variables

| Environment Variable     | Type    | Default | Description     |
| ------------------------ | ------- | ------- | --------------- |
| STORAGE_S3_ENDPOINT      | String  |         | S3 Endpoint URL |
| STORAGE_S3_ACCESS_KEY    | String  |         |                 |
| STORAGE_S3_SSL           | Boolean |         |                 |
| STORAGE_S3_PORT          | Number  |         |                 |
| STORAGE_S3_SESSION_TOKEN | String  |         |                 |
| STORAGE_S3_PART_SIZE     | Number  |         |                 |
| STORAGE_S3_PATH_STYLE    | Boolean |         |                 |
| STORAGE_S3_SECRET_KEY    | String  |         |                 |
| STORAGE_S3_ACC_ENDPOINT  | String  |         |                 |

<!--- END env --->

[npm-image]: https://img.shields.io/npm/v/@xnestjs/storage
[npm-url]: https://npmjs.org/package/@xnestjs/storage
[downloads-image]: https://img.shields.io/npm/dm/@xnestjs/storage.svg
[downloads-url]: https://npmjs.org/package/@xnestjs/storage
[ci-test-image]: https://github.com/panates/xnestjs/actions/workflows/test.yml/badge.svg
[ci-test-url]: https://github.com/panates/xnestjs/actions/workflows/test.yml
[coveralls-image]: https://img.shields.io/coveralls/panates/xnestjs/main.svg
[coveralls-url]: https://coveralls.io/r/panates/xnestjs
