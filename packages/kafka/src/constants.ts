/**
 * Injection token of the resolved Kafka connection options.
 *
 * @remarks
 * The value is the `KafkaConnectionOptions` object that `getKafkaConfig`
 * builds from the module options and the environment variables. Inject it to
 * read settings such as `consumer.groupId`.
 */
export const KAFKA_CONNECTION_OPTIONS = Symbol('KAFKA_CONNECTION_OPTIONS');

/**
 * Injection token of a random UUID that is created for each registered Kafka
 * module.
 */
export const KAFKA_MODULE_ID = Symbol('KAFKA_MODULE_ID');
