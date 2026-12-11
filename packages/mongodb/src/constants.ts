/**
 * Injection token of the resolved connection options
 * (`MongodbConnectionOptions`), after environment variables are applied.
 * The module exports it, so you can inject it to read the final settings.
 */
export const MONGODB_CONNECTION_OPTIONS = Symbol('MONGODB_CONNECTION_OPTIONS');

/**
 * Injection token of a random UUID that identifies one registered module
 * instance. It is used inside the module and is not exported from it.
 */
export const MONGODB_MODULE_ID = Symbol('MONGODB_MODULE_ID');
