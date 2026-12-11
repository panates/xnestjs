# @xnestjs/storage

NestJS extension library for file storage on Amazon S3 and S3-compatible servers (such as MinIO), built on the AWS SDK v3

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
        // Any S3ClientConfig of @aws-sdk/client-s3
        s3: {
          region: 'eu-central-1',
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
          endpoint: config.get('S3_ENDPOINT'),
          region: config.get('S3_REGION'),
          forcePathStyle: true,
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

A setting given in the module options wins over its environment variable. A setting that is set in neither place is left to the AWS SDK, which reads its own variables such as `AWS_REGION` and uses its default credential chain.

| Environment Variable        | Type    | Default      | Description                                                                       |
| --------------------------- | ------- | ------------ | --------------------------------------------------------------------------------- |
| STORAGE_S3_REGION           | String  | AWS SDK      | AWS region, such as `eu-central-1` (`region`)                                     |
| STORAGE_S3_ENDPOINT         | String  | AWS endpoint | Full URL of an S3-compatible server, such as `http://localhost:9000` (`endpoint`) |
| STORAGE_S3_FORCE_PATH_STYLE | Boolean | `false`      | Puts the bucket in the URL path instead of the host name (`forcePathStyle`)       |
| STORAGE_S3_ACCELERATE       | Boolean | `false`      | Uses S3 Transfer Acceleration (`useAccelerateEndpoint`)                           |
| STORAGE_S3_ACCESS_KEY       | String  |              | Access key id. Used only together with `STORAGE_S3_SECRET_KEY`                    |
| STORAGE_S3_SECRET_KEY       | String  |              | Secret access key                                                                 |
| STORAGE_S3_SESSION_TOKEN    | String  |              | Session token for temporary credentials                                           |
| STORAGE_S3_PART_SIZE        | Number  | 5 MiB        | Part size in bytes for uploads in parts (`partSize`)                              |

<!--- END env --->

## Migrating from 1.x

Version 2 replaces the `minio` client with the AWS SDK v3.

- `s3` is now an `S3ClientConfig` of `@aws-sdk/client-s3`. Use `endpoint` (a full URL) instead of `endPoint`, `port` and `useSSL`; `credentials: { accessKeyId, secretAccessKey, sessionToken }` instead of `accessKey`, `secretKey` and `sessionToken`; `forcePathStyle` instead of `pathStyle`; and a `requestHandler` with an https agent instead of `rejectUnauthorized`. `partSize` moved next to `s3`.
- Environment variables: `STORAGE_S3_SSL`, `STORAGE_S3_PORT` and `STORAGE_S3_ACC_ENDPOINT` are gone, `STORAGE_S3_PATH_STYLE` is now `STORAGE_S3_FORCE_PATH_STYLE`, `STORAGE_S3_ACCELERATE` and `STORAGE_S3_REGION` are new, and `STORAGE_S3_ENDPOINT` takes a full URL.
- Errors are AWS SDK errors, such as `NotFound` and `NoSuchKey`.
- `presignedGetObject` with `expires: 0` now signs a link that expires at once, instead of falling back to 5 minutes. More than 604800 seconds (7 days) is an error.
- `S3StorageConnection` is exported, and its `client` gives the `S3Client` for operations this package does not cover.
- Objects stored by 1.x keep their `originalName` and custom metadata.


[npm-image]: https://img.shields.io/npm/v/@xnestjs/storage
[npm-url]: https://npmjs.org/package/@xnestjs/storage
[downloads-image]: https://img.shields.io/npm/dm/@xnestjs/storage.svg
[downloads-url]: https://npmjs.org/package/@xnestjs/storage
[ci-test-image]: https://github.com/panates/xnestjs/actions/workflows/test.yml/badge.svg
[ci-test-url]: https://github.com/panates/xnestjs/actions/workflows/test.yml
[coveralls-image]: https://img.shields.io/coveralls/panates/xnestjs/main.svg
[coveralls-url]: https://coveralls.io/r/panates/xnestjs
