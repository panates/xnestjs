import fs from 'node:fs';
import process from 'node:process';
import type { ConnectionOptions } from 'node:tls';
import { clone } from '@jsopen/objects';
import type { SASLMechanism } from 'kafkajs';
import { toBoolean, toInt } from 'putil-varhelpers';
import type { KafkaConnectionOptions } from './types.js';

/**
 * Builds Kafka connection options from the given options and environment
 * variables.
 *
 * @remarks
 * A value set in `moduleOptions` wins. Environment variables only fill the
 * fields that are not set. The input object is cloned, not changed.
 *
 * - `brokers` comes from `<prefix>BROKERS`, a comma-separated list. Default is
 *   `localhost`.
 * - When `<prefix>SSL` is true, `ssl` is built from `<prefix>SSL_CA_CERT`,
 *   `<prefix>SSL_CERT_FILE`, `<prefix>SSL_KEY_FILE`,
 *   `<prefix>SSL_KEY_PASSPHRASE` and `<prefix>SSL_REJECT_UNAUTHORIZED`.
 *   `<prefix>SSL_CERT_FILE` and `<prefix>SSL_KEY_FILE` are file paths, and
 *   the files are read. `<prefix>SSL_CA_CERT` is PEM content. Only the
 *   options whose environment variables are set go into `ssl`.
 * - `<prefix>SASL` selects `plain`, `scram-sha-256` or `scram-sha-512` (with
 *   `<prefix>SASL_USERNAME` and `<prefix>SASL_PASSWORD`), or `aws` (with
 *   `<prefix>AWS_AUTH_IDENTITY`, `<prefix>AWS_ACCESS_KEY_ID`,
 *   `<prefix>AWS_SECRET_ACCESS_KEY` and `<prefix>AWS_SESSION_TOKEN`). Other
 *   values are ignored.
 * - `retry` is set only when `<prefix>RETRIES` is a number other than 0.
 * - `consumer.groupId` defaults to `kafka_default_group` and `lazyConnect` to
 *   `false`.
 *
 * See the package README for the full list of environment variables.
 *
 * @param moduleOptions - Options set in code.
 * @param envPrefix - Prefix of the environment variables. Default is `KAFKA_`.
 * @returns The resolved connection options.
 * @throws TypeError when a numeric environment variable is not an integer.
 * @throws Error when the certificate or key file cannot be read.
 *
 * @example
 * ```ts
 * // KAFKA_BROKERS=kafka1:9092,kafka2:9092
 * const options = getKafkaConfig({ clientId: 'my-app' });
 * // options.brokers is ['kafka1:9092', 'kafka2:9092']
 * ```
 */
export function getKafkaConfig(
  moduleOptions: Partial<KafkaConnectionOptions>,
  envPrefix: string = 'KAFKA_',
): KafkaConnectionOptions {
  const options = clone(moduleOptions) as KafkaConnectionOptions;
  const env = process.env;
  options.brokers =
    options.brokers ||
    (env[envPrefix + 'BROKERS'] ?? 'localhost').split(/\s*,\s*/);
  if (options.ssl == null && toBoolean(env[envPrefix + 'SSL'])) {
    const ssl: ConnectionOptions = {};
    const ca = env[envPrefix + 'SSL_CA_CERT'];
    if (ca) ssl.ca = [ca];
    const certFile = env[envPrefix + 'SSL_CERT_FILE'];
    if (certFile) ssl.cert = fs.readFileSync(certFile);
    const keyFile = env[envPrefix + 'SSL_KEY_FILE'];
    if (keyFile) ssl.key = fs.readFileSync(keyFile);
    const passphrase = env[envPrefix + 'SSL_KEY_PASSPHRASE'];
    if (passphrase) ssl.passphrase = passphrase;
    const rejectUnauthorized = env[envPrefix + 'SSL_REJECT_UNAUTHORIZED'];
    if (rejectUnauthorized) {
      ssl.rejectUnauthorized = toBoolean(rejectUnauthorized);
    }
    options.ssl = ssl;
  }
  const sasl = env[envPrefix + 'SASL'] as SASLMechanism;
  if (options.sasl == null && sasl) {
    if (
      sasl === 'plain' ||
      sasl === 'scram-sha-256' ||
      sasl === 'scram-sha-512'
    ) {
      options.sasl = {
        mechanism: sasl,
        username: env[envPrefix + 'SASL_USERNAME'] || '',
        password: env[envPrefix + 'SASL_PASSWORD'] || '',
      } as any;
    } else if (sasl === 'aws') {
      options.sasl = {
        mechanism: sasl,
        authorizationIdentity: env[envPrefix + 'AWS_AUTH_IDENTITY'] || '',
        accessKeyId: env[envPrefix + 'AWS_ACCESS_KEY_ID'] || '',
        secretAccessKey: env[envPrefix + 'AWS_SECRET_ACCESS_KEY'] || '',
        sessionToken: env[envPrefix + 'AWS_SESSION_TOKEN'],
      };
    }
  }
  options.clientId = options.clientId ?? env[envPrefix + 'CLIENT_ID'];
  options.connectionTimeout =
    options.connectionTimeout ?? toInt(env[envPrefix + 'CONNECT_TIMEOUT']);
  options.authenticationTimeout =
    options.authenticationTimeout ?? toInt(env[envPrefix + 'AUTH_TIMEOUT']);
  options.reauthenticationThreshold =
    options.reauthenticationThreshold ??
    toInt(env[envPrefix + 'REAUTH_THRESHOLD']);
  options.requestTimeout =
    options.requestTimeout ?? toInt(env[envPrefix + 'REQUEST_TIMEOUT']);
  options.enforceRequestTimeout =
    options.enforceRequestTimeout ??
    toBoolean(env[envPrefix + 'ENFORCE_REQUEST_TIMEOUT']);
  const retries = toInt(env[envPrefix + 'RETRIES']);
  if (options.retry == null && retries) {
    options.retry = {
      maxRetryTime: toInt(env[envPrefix + 'RETRY_MAX_TIME']),
      initialRetryTime: toInt(env[envPrefix + 'RETRY_INITIAL_TIME']),
      retries,
    };
  }
  options.consumer = options.consumer || ({} as any);
  options.consumer!.groupId =
    options.consumer!.groupId ??
    (env[envPrefix + 'CONSUMER_GROUP_ID'] || 'kafka_default_group');
  options.lazyConnect =
    options.lazyConnect ??
    toBoolean(env[envPrefix + 'LAZY_CONNECT'] ?? 'false');
  return options;
}
