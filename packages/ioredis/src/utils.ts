import type {
  RedisClusterConnectionOptions,
  RedisStandaloneConnectionOptions,
} from './types.js';

/**
 * Tells whether the options describe a cluster connection.
 *
 * @param options - Connection options to check.
 * @returns `true` when `options` is an object with a `nodes` array.
 */
export function isClusterOptions(
  options: any,
): options is RedisClusterConnectionOptions {
  return options && typeof options === 'object' && Array.isArray(options.nodes);
}

/**
 * Tells whether the options describe a standalone connection.
 *
 * @param options - Connection options to check.
 * @returns A truthy value when `options` is an object with a `host`.
 */
// Returns the host itself rather than a boolean.
export function isStandaloneOptions(
  options: any,
): options is RedisStandaloneConnectionOptions {
  return options && typeof options === 'object' && options.host;
}
