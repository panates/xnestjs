/**
 * Injection token of the resolved session options.
 *
 * @remarks
 * The value is the `RedisessSessionOptions` object, with the fields that
 * `getRedisessConfig` filled from the environment variables.
 */
export const REDISESS_SESSION_OPTIONS = Symbol('REDISESS_SESSION_OPTIONS');

/**
 * Injection token of a random UUID that is created for each registered
 * Redisess module.
 */
export const REDISESS_MODULE_ID = Symbol('REDISESS_MODULE_ID');
