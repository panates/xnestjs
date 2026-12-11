import fs from 'node:fs';
import process from 'node:process';
import { clone } from '@jsopen/objects';
import { toBoolean, toInt } from 'putil-varhelpers';
import type { ElasticsearchConnectionOptions } from './types.js';

/**
 * Builds the Elasticsearch connection options from the given options and
 * environment variables. A field set in `moduleOptions` wins; environment
 * variables fill in only the fields that are not set. The input is not
 * changed; a copy is returned.
 *
 * Read variables (shown with the default prefix): `ELASTIC_NODE`,
 * `ELASTIC_NODES`, `ELASTIC_NAME`, `ELASTIC_MAX_RETRIES`,
 * `ELASTIC_REQUEST_TIMEOUT`, `ELASTIC_PING_TIMEOUT`, `ELASTIC_TLS` and the
 * `ELASTIC_TLS_*` settings, `ELASTIC_AUTH_USERNAME`, `ELASTIC_AUTH_PASSWORD`,
 * `ELASTIC_AUTH_BEARER`, `ELASTIC_AUTH_API_KEY`, `ELASTIC_API_KEY_ID`,
 * `ELASTIC_CA_FINGERPRINT`, `ELASTIC_MAX_RESPONSE_SIZE` and
 * `ELASTIC_MAX_COMPRESSED_RESPONSE_SIZE`.
 *
 * A node list with commas is split into an array. `ELASTIC_NODES` is read
 * only when no node is set. With no node at all, `http://localhost:9200`
 * is used. The TLS variables are read only when `tls` is not set and
 * `ELASTIC_TLS` is true. `ELASTIC_TLS_CERT_FILE` and `ELASTIC_TLS_KEY_FILE`
 * are file paths and are read from disk; `ELASTIC_TLS_CA_CERT` is the PEM
 * content of the CA certificate. A TLS field is set only when its variable
 * is set. For auth, the first one set of username, bearer
 * and API key is used.
 *
 * @param moduleOptions - Options set in code.
 * @param prefix - Prefix of the environment variable names. Default: `ELASTIC_`.
 * @returns A new options object with the environment values applied.
 * @throws An `fs` error when a TLS cert or key file cannot be read.
 *
 * @example
 * ```ts
 * // With ELASTIC_NODE=http://es1:9200,http://es2:9200
 * const options = getElasticsearchConfig({ maxRetries: 5 });
 * // options.node is ['http://es1:9200', 'http://es2:9200']
 * ```
 */
export function getElasticsearchConfig(
  moduleOptions: ElasticsearchConnectionOptions,
  prefix: string = 'ELASTIC_',
): ElasticsearchConnectionOptions {
  const options = clone(moduleOptions);
  const env = process.env;
  options.node = options.node || env[prefix + 'NODE'];
  if (options.node) {
    if (typeof options.node === 'string' && options.node.includes(','))
      options.node = options.node.split(/\s*,\s*/);
  } else {
    options.nodes = options.nodes || env[prefix + 'NODES'];
    if (options.nodes) {
      if (typeof options.nodes === 'string' && options.nodes.includes(','))
        options.nodes = options.nodes.split(/\s*,\s*/);
    }
  }
  if (!(options.node || options.nodes)) options.node = 'http://localhost:9200';
  options.maxRetries = options.maxRetries ?? toInt(env[prefix + 'MAX_RETRIES']);
  options.requestTimeout =
    options.requestTimeout ?? toInt(env[prefix + 'REQUEST_TIMEOUT']);
  options.pingTimeout =
    options.pingTimeout ?? toInt(env[prefix + 'PING_TIMEOUT']);

  if (options.tls == null && toBoolean(env[prefix + 'TLS'])) {
    const tls: NonNullable<ElasticsearchConnectionOptions['tls']> = {};
    const ca = env[prefix + 'TLS_CA_CERT'];
    if (ca) tls.ca = [ca];
    const certFile = env[prefix + 'TLS_CERT_FILE'];
    if (certFile) tls.cert = fs.readFileSync(certFile);
    const keyFile = env[prefix + 'TLS_KEY_FILE'];
    if (keyFile) tls.key = fs.readFileSync(keyFile);
    const passphrase = env[prefix + 'TLS_KEY_PASSPHRASE'];
    if (passphrase) tls.passphrase = passphrase;
    const rejectUnauthorized = env[prefix + 'TLS_REJECT_UNAUTHORIZED'];
    if (rejectUnauthorized)
      tls.rejectUnauthorized = toBoolean(rejectUnauthorized);
    options.tls = tls;
  }
  options.name = options.name ?? env[prefix + 'NAME'];
  if (!options.auth) {
    if (env[prefix + 'AUTH_USERNAME']) {
      options.auth = {
        username: env[prefix + 'AUTH_USERNAME']!,
        password: env[prefix + 'AUTH_PASSWORD'] || '',
      };
    } else if (env[prefix + 'AUTH_BEARER']) {
      options.auth = {
        bearer: env[prefix + 'AUTH_BEARER']!,
      };
    } else if (env[prefix + 'AUTH_API_KEY']) {
      const apiKey = env[prefix + 'AUTH_API_KEY']!;
      const id = env[prefix + 'API_KEY_ID'];
      options.auth = id ? { apiKey: { id, api_key: apiKey } } : { apiKey };
    }
  }
  options.caFingerprint =
    options.caFingerprint ?? env[prefix + 'CA_FINGERPRINT'];
  options.maxResponseSize =
    options.maxResponseSize ?? toInt(env[prefix + 'MAX_RESPONSE_SIZE']);
  options.maxCompressedResponseSize =
    options.maxCompressedResponseSize ??
    toInt(env[prefix + 'MAX_COMPRESSED_RESPONSE_SIZE']);
  return options;
}
