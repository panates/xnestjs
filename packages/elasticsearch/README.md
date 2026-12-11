# @xnestjs/elasticsearch

NestJS extension library for ElasticSearch

[![NPM Version][npm-image]][npm-url]
[![NPM Downloads][downloads-image]][downloads-url]
[![CI Tests][ci-test-image]][ci-test-url]
[![Test Coverage][coveralls-image]][coveralls-url]

## Install

```sh
npm install @xnestjs/elasticsearch
# or using yarn
yarn add @xnestjs/elasticsearch
```

## Usage

### Register sync

An example of nestjs module that import the @xnestjs/elasticsearch

```ts
// module.ts
import { Module } from '@nestjs/common';
import { ElasticsearchModule } from '@xnestjs/elasticsearch';

@Module({
  imports: [
    ElasticsearchModule.forRoot({
      useValue: {
        node: 'http://localhost:9201',
      },
    }),
  ],
})
export class MyModule {}
```

### Register async

An example of nestjs module that import the @xnestjs/elasticsearch async

```ts
// module.ts
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ElasticsearchModule } from '@xnestjs/elasticsearch';

@Module({
  imports: [
    ElasticsearchModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        node: config.get('ELASTIC_NODE'),
      }),
    }),
  ],
})
export class MyModule {}
```

## Environment Variables

The library supports configuration through environment variables. Environment variables below is accepted.
All environment variables starts with prefix (ELASTIC\_). This can be configured while registering the module.

<!--- BEGIN env --->

| Environment Variable                 | Type    | Default               | Description                                                                                                                                                                                |
| ------------------------------------ | ------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| ELASTIC_NODE                         | String  | http://localhost:9200 | Elasticsearch node URL. A comma separated list is split into a list of nodes.                                                                                                              |
| ELASTIC_NODES                        | String  |                       | Comma separated list of Elasticsearch node URLs. Read only when `NODE` is not set.                                                                                                         |
| ELASTIC_NAME                         | String  | elasticsearch-js      | A name for client                                                                                                                                                                          |
| ELASTIC_MAX_RESPONSE_SIZE            | Number  |                       | When configured, verifies that the uncompressed response size is lower than the configured number. If it's higher, it will abort the request.                                              |
| ELASTIC_MAX_COMPRESSED_RESPONSE_SIZE | Number  |                       | When configured, verifies that the compressed response size is lower than the configured number. If it's higher, it will abort the request.                                                |
| ELASTIC_MAX_RETRIES                  | Number  | 3                     | Max number of retries for each request                                                                                                                                                     |
| ELASTIC_REQUEST_TIMEOUT              | Number  | 30000                 | Max request timeout in milliseconds for each request                                                                                                                                       |
| ELASTIC_PING_TIMEOUT                 | Number  | 3000                  | Max number of milliseconds a `ClusterConnectionPool` will wait when pinging nodes before marking them dead                                                                                 |
| ELASTIC_AUTH_USERNAME                | String  |                       | BasicAuth username                                                                                                                                                                         |
| ELASTIC_AUTH_PASSWORD                | String  |                       | BasicAuth password                                                                                                                                                                         |
| ELASTIC_AUTH_BEARER                  | String  |                       | BearerAuth bearer header value                                                                                                                                                             |
| ELASTIC_AUTH_API_KEY                 | String  |                       | ApiKeyAuth api key                                                                                                                                                                         |
| ELASTIC_API_KEY_ID                   | String  |                       | ApiKeyAuth api key id                                                                                                                                                                      |
| ELASTIC_TLS                          | Boolean | False                 | Enabled the TLS connection                                                                                                                                                                 |
| ELASTIC_TLS_CA_CERT                  | String  |                       | PEM content of the CA certificate to trust. When set, it replaces the well-known CAs curated by Mozilla.                                                                                   |
| ELASTIC_TLS_CERT_FILE                | String  |                       | Path of the file that contains the client certificate chain in PEM format.                                                                                                                 |
| ELASTIC_TLS_KEY_FILE                 | String  |                       | Path of the file that contains the private key in PEM format.                                                                                                                              |
| ELASTIC_TLS_KEY_PASSPHRASE           | String  |                       | Passphrase of the private key                                                                                                                                                              |
| ELASTIC_TLS_REJECT_UNAUTHORIZED      | Boolean | true                  | If true, the client rejects a server certificate that is not authorized with the list of supplied CAs.                                                                                     |
| ELASTIC_CA_FINGERPRINT               | String  |                       | If configured, verifies that the fingerprint of the CA certificate that has signed the certificate of the server matches the supplied fingerprint; only accepts SHA256 digest fingerprints |

<!--- END env --->

[npm-image]: https://img.shields.io/npm/v/@xnestjs/elasticsearch
[npm-url]: https://npmjs.org/package/@xnestjs/elasticsearch
[downloads-image]: https://img.shields.io/npm/dm/@xnestjs/elasticsearch.svg
[downloads-url]: https://npmjs.org/package/@xnestjs/elasticsearch
[ci-test-image]: https://github.com/panates/xnestjs/actions/workflows/test.yml/badge.svg
[ci-test-url]: https://github.com/panates/xnestjs/actions/workflows/test.yml
[coveralls-image]: https://img.shields.io/coveralls/panates/xnestjs/main.svg
[coveralls-url]: https://coveralls.io/r/panates/xnestjs
