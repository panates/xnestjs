import process from 'node:process';
import { clone } from '@jsopen/objects';
import type { RedisOptions } from 'ioredis';
import { toBoolean, toInt, toIntDef } from 'putil-varhelpers';
import type {
  RedisClusterConnectionOptions,
  RedisStandaloneConnectionOptions,
} from './types.js';
import { isClusterOptions } from './utils.js';

/**
 * Fills the connection options from environment variables. A value given in
 * `options` always wins over the environment. The input is not changed; a copy
 * is returned.
 *
 * Without a `host`, a `nodes` list or a `<prefix>HOST` variable, a set
 * `<prefix>NODES` variable makes it a cluster connection. Otherwise a standalone
 * connection gets `host` from `<prefix>HOST` (`localhost` when not set) and
 * `port` from `<prefix>PORT` (6379 when not set). Both kinds read `DB` (0 when
 * not set), `USERNAME`, `PASSWORD`, `AUTO_RESUBSCRIBE`, `RECONNECT_ON_ERROR`,
 * `CONNECT_TIMEOUT`, `SOCKET_TIMEOUT`, `KEEP_ALIVE`, `NO_DELAY`,
 * `CONNECTION_NAME`, `MAX_RETRIES_PER_REQUEST` and `LAZY_CONNECT` (false when not
 * set). For a cluster these go into `redisOptions`, except `lazyConnect`.
 *
 * @param options - Connection options set in code.
 * @param prefix - Prefix of the environment variable names.
 * @returns The connection options with the environment values filled in.
 * @example
 * ```ts
 * // with CACHE_HOST=redis.local in the environment
 * const options = getRedisConfig({ port: 6380 }, 'CACHE_');
 * // { host: 'redis.local', port: 6380, db: 0, ... }
 * ```
 */
export function getRedisConfig(
  options?: RedisStandaloneConnectionOptions | RedisClusterConnectionOptions,
  prefix: string = 'REDIS_',
): RedisStandaloneConnectionOptions | RedisClusterConnectionOptions {
  const env = process.env;
  const out = clone(options || {});
  let redisOptions: RedisOptions;

  // REDIS_NODES turns a connection without a host into a cluster connection
  const envNodes = env[prefix + 'NODES'];
  if (
    envNodes &&
    !isClusterOptions(out) &&
    !(out as RedisStandaloneConnectionOptions).host &&
    !env[prefix + 'HOST']
  ) {
    (out as RedisClusterConnectionOptions).nodes = envNodes.split(/\s*,\s*/);
  }
  if (isClusterOptions(out)) {
    redisOptions = out.redisOptions = out.redisOptions || {};
    out.nodes =
      out.nodes ?? (env[prefix + 'NODES'] || 'localhost:6379').split(/\s*,\s*/);
  } else {
    redisOptions = out;
    out.host = out.host ?? env[prefix + 'HOST'] ?? 'localhost';
    out.port = out.port ?? toIntDef(env[prefix + 'PORT'], 6379);
  }
  redisOptions.db = redisOptions.db ?? toIntDef(env[prefix + 'DB'], 0);
  redisOptions.username = redisOptions.username ?? env[prefix + 'USERNAME'];
  redisOptions.password = redisOptions.password ?? env[prefix + 'PASSWORD'];
  redisOptions.autoResubscribe =
    redisOptions.autoResubscribe ?? toBoolean(env[prefix + 'AUTO_RESUBSCRIBE']);
  if (!redisOptions.reconnectOnError) {
    let n: any = env[prefix + 'RECONNECT_ON_ERROR'];
    if (n === 'true' || n === 'false') {
      n = toBoolean(n);
    } else n = toInt(n);
    redisOptions.reconnectOnError = () => n;
  }
  redisOptions.connectTimeout =
    redisOptions.connectTimeout ?? toInt(env[prefix + 'CONNECT_TIMEOUT']);
  redisOptions.socketTimeout =
    redisOptions.socketTimeout ?? toInt(env[prefix + 'SOCKET_TIMEOUT']);
  redisOptions.keepAlive =
    redisOptions.keepAlive ?? toInt(env[prefix + 'KEEP_ALIVE']);
  redisOptions.noDelay =
    redisOptions.noDelay ?? toBoolean(env[prefix + 'NO_DELAY']);
  redisOptions.connectionName =
    redisOptions.connectionName ?? env[prefix + 'CONNECTION_NAME'];
  redisOptions.maxRetriesPerRequest =
    redisOptions.maxRetriesPerRequest === null
      ? null
      : (redisOptions.maxRetriesPerRequest ??
        toInt(env[prefix + 'MAX_RETRIES_PER_REQUEST']));
  out.lazyConnect =
    options?.lazyConnect ?? toBoolean(env[prefix + 'LAZY_CONNECT'] ?? 'false');
  return out;
}
