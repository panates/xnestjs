/**
 * Injection token of the resolved RabbitMQ connection options.
 *
 * @remarks
 * The value is the `RabbitmqConnectionOptions` object that `getRabbitmqConfig`
 * builds from the module options and the environment variables.
 */
export const RMQ_CONNECTION_OPTIONS = Symbol('RMQ_CONNECTION_OPTIONS');

/**
 * Injection token of a random UUID that is created for each registered
 * RabbitMQ module.
 */
export const RMQ_MODULE_ID = Symbol('RMQ_MODULE_ID');
