/**
 * Injection token of the resolved connection options (the options after
 * environment variables are applied). The module exports it, so it can be
 * injected next to the client.
 */
export const IOREDIS_CONNECTION_OPTIONS = Symbol('IOREDIS_CONNECTION_OPTIONS');

/**
 * Injection token of a random id that each registered module gets.
 */
// Gives every dynamic module a distinct provider, so NestJS does not merge two
// registrations into one module instance.
export const IOREDIS_MODULE_TOKEN = Symbol('IOREDIS_MODULE_ID');
