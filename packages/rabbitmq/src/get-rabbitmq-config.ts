import process from 'node:process';
import { merge, omitNullish } from '@jsopen/objects';
import { toBoolean, toInt } from 'putil-varhelpers';
import type { RabbitmqConnectionOptions } from './types.js';

/**
 * Builds RabbitMQ connection options from the given options and environment
 * variables.
 *
 * @remarks
 * A value set in `init` wins. Environment variables only fill the fields that
 * are not set. Fields that end up `null` or `undefined` are removed from the
 * result.
 *
 * `hosts` comes from `<prefix>HOSTS`, a comma-separated list. Default is
 * `localhost:5672`. See the package README for the other environment
 * variables.
 *
 * @param init - Connection options, a host list, or a comma-separated host
 * string.
 * @param prefix - Prefix of the environment variables. Default is `RMQ_`.
 * @returns The resolved connection options.
 * @throws TypeError when a numeric environment variable is not an integer.
 *
 * @example
 * ```ts
 * const options = getRabbitmqConfig('rabbit1:5672, rabbit2:5672');
 * // options.hosts is ['rabbit1:5672', 'rabbit2:5672']
 * ```
 */
export function getRabbitmqConfig(
  init?: string | string[] | Partial<RabbitmqConnectionOptions>,
  prefix: string = 'RMQ_',
): RabbitmqConnectionOptions {
  const env = process.env;
  const options: RabbitmqConnectionOptions = {};
  if (Array.isArray(init)) options.hosts = init;
  else if (typeof init === 'object') {
    merge(options, init, { deep: true });
  } else if (init) options.hosts = init.split(/\s*,\s*/);
  options.hosts =
    options.hosts ??
    (env[prefix + 'HOSTS'] || 'localhost:5672').split(/\s*,\s*/);
  options.vhost = options.vhost ?? env[prefix + 'VHOST'];
  options.username = options.username ?? env[prefix + 'USERNAME'];
  options.password = options.password ?? env[prefix + 'PASSWORD'];
  options.acquireTimeout =
    options.acquireTimeout ?? toInt(env[prefix + 'ACQUIRE_TIMEOUT']);
  options.connectionName =
    options.connectionName ?? env[prefix + 'CONNECTION_NAME'];
  options.connectionTimeout =
    options.connectionTimeout ?? toInt(env[prefix + 'CONNECTION_TIMEOUT']);
  options.frameMax = options.frameMax ?? toInt(env[prefix + 'FRAME_MAX']);
  options.heartbeat =
    options.heartbeat ?? toInt(env[prefix + 'HEARTBEAT_INTERVAL']);
  options.maxChannels =
    options.maxChannels ?? toInt(env[prefix + 'MAX_CHANNELS']);
  options.retryHigh = options.retryHigh ?? toInt(env[prefix + 'RETRY_HIGH']);
  options.retryLow = options.retryLow ?? toInt(env[prefix + 'RETRY_LOW']);
  options.noDelay = options.noDelay ?? toBoolean(env[prefix + 'NO_DELAY']);
  options.lazyConnect =
    options.lazyConnect ?? toBoolean(env[prefix + 'LAZY_CONNECT']);
  return omitNullish(options);
}
