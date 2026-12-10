import type {
  InjectionToken,
  LoggerService,
  ModuleMetadata,
} from '@nestjs/common';
import type { ConsumerConfig, KafkaConfig } from 'kafkajs';

/**
 * Options for the Kafka client.
 *
 * @remarks
 * These are the kafkajs `KafkaConfig` options without `logLevel` and
 * `logCreator`, plus the `consumer` and `lazyConnect` fields. The module sets
 * up logging itself through the `logger` module option.
 */
export interface KafkaConnectionOptions extends Omit<
  KafkaConfig,
  'logLevel' | 'logCreator'
> {
  /**
   * Consumer settings kept with the connection options.
   *
   * @remarks
   * `getKafkaConfig` fills `groupId` from `KAFKA_CONSUMER_GROUP_ID`, or uses
   * `kafka_default_group`. The module does not pass these settings to
   * `client.consumer()`. Inject `KAFKA_CONNECTION_OPTIONS` and pass them
   * yourself when you create a consumer.
   */
  consumer?: ConsumerConfig;

  /**
   * When true, the module skips the connection check at application startup.
   * Default is `false`.
   *
   * @remarks
   * The check connects an admin client, fetches topic metadata and
   * disconnects. When it fails, application startup fails.
   */
  lazyConnect?: boolean;
}

interface BaseModuleOptions {
  /**
   * Injection token the Kafka client is registered under.
   * Default is the kafkajs `Kafka` class.
   * Give each module a different token to use more than one client.
   */
  token?: InjectionToken;

  /**
   * Prefix of the environment variables to read the connection options from.
   * Default is `KAFKA_`.
   */
  envPrefix?: string;

  /**
   * Logger for kafkajs log output: a `LoggerService`, or a string that is used
   * as the context name of a new NestJS `Logger`.
   * When not set, kafkajs log output is dropped.
   */
  logger?: LoggerService | string;

  /**
   * When true, the module is registered as a global module.
   */
  global?: boolean;
}

/**
 * Options for `KafkaModule.forRoot`.
 */
export interface KafkaModuleOptions extends BaseModuleOptions {
  /**
   * Connection options. Values set here win over environment variables.
   */
  useValue?: Partial<KafkaConnectionOptions>;
}

/**
 * Options for `KafkaModule.forRootAsync`.
 */
export interface KafkaModuleAsyncOptions
  extends BaseModuleOptions, Pick<ModuleMetadata, 'imports'> {
  /**
   * Providers to inject into `useFactory`, in the order of its arguments.
   */
  inject?: any[];

  /**
   * Returns the connection options, or a promise of them. Gets the providers
   * listed in `inject` as arguments. Values it returns win over environment
   * variables.
   */
  useFactory: (
    ...args: any[]
  ) =>
    Promise<Partial<KafkaConnectionOptions>> | Partial<KafkaConnectionOptions>;
}
