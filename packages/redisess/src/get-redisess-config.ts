import process from 'node:process';
import { clone } from '@jsopen/objects';
import { toInt } from 'putil-varhelpers';
import type { SessionManager } from 'redisess';

/**
 * Builds `SessionManager` options from the given options and environment
 * variables.
 *
 * @remarks
 * A value set in `moduleOptions` wins. Environment variables only fill the
 * fields that are not set. The input object is cloned, not changed.
 *
 * - `namespace` comes from `<prefix>NAMESPACE`. When it is not set, redisess
 *   uses `sessions`.
 * - `ttl` (seconds) comes from `<prefix>TTL`. When it is not set, redisess
 *   uses 1800.
 * - `wipeInterval` (milliseconds) comes from `<prefix>WIPE_INTERVAL`.
 *   Default is 5000.
 *
 * @param moduleOptions - Options set in code.
 * @param prefix - Prefix of the environment variables. Default is `SESSION_`.
 * @returns The resolved options.
 * @throws TypeError when a numeric environment variable is not an integer.
 *
 * @example
 * ```ts
 * // SESSION_TTL=600
 * const options = getRedisessConfig({ namespace: 'app-sessions' });
 * // options.ttl is 600, options.wipeInterval is 5000
 * ```
 */
export function getRedisessConfig(
  moduleOptions: Partial<SessionManager.Options>,
  prefix: string = 'SESSION_',
): SessionManager.Options {
  const options = clone(moduleOptions) as SessionManager.Options;
  const env = process.env;
  options.namespace = options.namespace ?? env[prefix + 'NAMESPACE'];
  options.ttl = options.ttl ?? toInt(env[prefix + 'TTL']);
  options.wipeInterval =
    options.wipeInterval ?? toInt(env[prefix + 'WIPE_INTERVAL']) ?? 5000;
  return options;
}
