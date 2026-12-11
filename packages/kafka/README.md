# @xnestjs/kafka

NestJS extension library for Apache Kafka

[![NPM Version][npm-image]][npm-url]
[![NPM Downloads][downloads-image]][downloads-url]
[![CI Tests][ci-test-image]][ci-test-url]
[![Test Coverage][coveralls-image]][coveralls-url]

## Install

```sh
npm install @xnestjs/kafka
# or using yarn
yarn add @xnestjs/kafka
```

## Usage

### Register sync

An example of nestjs module that import the @xnestjs/kafka

```ts
// module.ts
import { Module } from '@nestjs/common';
import { KafkaModule } from '@xnestjs/kafka';

@Module({
  imports: [
    KafkaModule.forRoot({
      useValue: {
        brokers: ['localhost'],
      },
    }),
  ],
})
export class MyModule {}
```

### Register async

An example of nestjs module that import the @xnestjs/kafka async

```ts
// module.ts
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { KafkaModule } from '@xnestjs/kafka';

@Module({
  imports: [
    KafkaModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        brokers: config.get<string>('KAFKA_BROKERS', 'localhost').split(','),
      }),
    }),
  ],
})
export class MyModule {}
```

The module exports the `Kafka` client, so providers of the module that imports `KafkaModule` can inject it.
Set `global: true` to inject it in every module.

## Environment Variables

The library supports configuration through environment variables. Environment variables below is accepted.
All environment variables starts with prefix (KAFKA\_). This can be configured while registering the module.

<!--- BEGIN env --->

| Environment Variable            | Type      | Default               | Description                                                                                                                                                                                            |
| ------------------------------- | --------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `KAFKA_BROKERS`                 | String[]! | `localhost `          | Host names of Kafka brokers                                                                                                                                                                            |
| `KAFKA_CONSUMER_GROUP_ID`       | String    | `kafka_default_group` |                                                                                                                                                                                                        |
| `KAFKA_CLIENT_ID`               | String    |                       |                                                                                                                                                                                                        |
| `KAFKA_SASL`                    | Enum      |                       | Defines the SASL Mechanism. Accepted values are (`plain`, `scram-sha-256`, `scram-sha-512`, `aws`)                                                                                                     |
| `KAFKA_SSL`                     | Boolean   | `false`               | Enabled the SSL connection                                                                                                                                                                             |
| `KAFKA_SSL_CA_CERT`             | String    |                       | CA certificate in PEM format (the content, not a file path). Overrides the trusted CA certificates. Default is to trust the well-known CAs curated by Mozilla.                                         |
| `KAFKA_SSL_CERT_FILE`           | String    |                       | Path of the file that contains the certificate chain in PEM format. The file is read at startup.                                                                                                     |
| `KAFKA_SSL_KEY_FILE`            | String    |                       | Path of the file that contains the private key in PEM format. The file is read at startup.                                                                                                          |
| `KAFKA_SSL_KEY_PASSPHRASE`      | String    |                       | Passphrase of the private key                                                                                                                                                                          |
| `KAFKA_SSL_REJECT_UNAUTHORIZED` | Boolean   | `true`                | If true the client rejects a server certificate that is not authorized with the list of supplied CAs.                                                                                                 |
| `KAFKA_CONNECT_TIMEOUT`         | Number    |                       |                                                                                                                                                                                                        |
| `KAFKA_AUTH_TIMEOUT`            | Number    |                       |                                                                                                                                                                                                        |
| `KAFKA_REAUTH_THRESHOLD`        | Number    |                       |                                                                                                                                                                                                        |
| `KAFKA_REQUEST_TIMEOUT`         | Number    |                       |                                                                                                                                                                                                        |
| `KAFKA_ENFORCE_REQUEST_TIMEOUT` | Boolean   |                       |                                                                                                                                                                                                        |
| `KAFKA_RETRIES`                 | Number    |                       |                                                                                                                                                                                                        |
| `KAFKA_RETRY_MAX_TIME`          | Number    |                       |                                                                                                                                                                                                        |
| `KAFKA_RETRY_INITIAL_TIME`      | Number    |                       |                                                                                                                                                                                                        |
| `KAFKA_LAZY_CONNECT`            | Boolean   | `false`               | If true, skips the broker connection check at application startup. Producers and consumers still connect when you call `connect()`. |

### SASL Environment Variables

The environment variables are available when KAFKA_SASL is one of `plain`, `scram-sha-256` or `scram-sha-512`

| Environment Variable | Type    | Default | Description |
| -------------------- | ------- | ------- | ----------- |
| KAFKA_SASL_USERNAME  | String! |         | Username    |
| KAFKA_SASL_PASSWORD  | String! |         | Password    |

The environment variables are available when KAFKA_SASL is `aws`

| Environment Variable        | Type    | Default | Description |
| --------------------------- | ------- | ------- | ----------- |
| KAFKA_AWS_AUTH_IDENTITY     | String! |         |             |
| KAFKA_AWS_ACCESS_KEY_ID     | String! |         |             |
| KAFKA_AWS_SECRET_ACCESS_KEY | String! |         |             |
| KAFKA_AWS_SESSION_TOKEN     | String  |         |             |

<!--- END env --->

[npm-image]: https://img.shields.io/npm/v/@xnestjs/kafka
[npm-url]: https://npmjs.org/package/@xnestjs/kafka
[downloads-image]: https://img.shields.io/npm/dm/@xnestjs/kafka.svg
[downloads-url]: https://npmjs.org/package/@xnestjs/kafka
[ci-test-image]: https://github.com/panates/xnestjs/actions/workflows/test.yml/badge.svg
[ci-test-url]: https://github.com/panates/xnestjs/actions/workflows/test.yml
[coveralls-image]: https://img.shields.io/coveralls/panates/xnestjs/main.svg
[coveralls-url]: https://coveralls.io/r/panates/xnestjs
