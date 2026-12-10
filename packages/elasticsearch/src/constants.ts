/**
 * Injection token of the resolved connection options
 * (`ElasticsearchConnectionOptions`), after environment variables are applied.
 * The module exports it, so you can inject it to read the final settings.
 */
export const ELASTICSEARCH_CONNECTION_OPTIONS = Symbol(
  'ELASTICSEARCH_CONNECTION_OPTIONS',
);

/**
 * Injection token of a random UUID that identifies one registered module
 * instance. It is used inside the module and is not exported from it.
 */
export const ELASTICSEARCH_MODULE_ID = Symbol('ELASTICSEARCH_MODULE_ID');
