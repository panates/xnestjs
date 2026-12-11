import type {
  InjectionToken,
  LoggerService,
  ModuleMetadata,
} from '@nestjs/common';
import * as rabbit from 'rabbitmq-client';

/**
 * A RabbitMQ connection: an instance of the `rabbitmq-client` `Connection`
 * class. Use it to type an injected client.
 */
export type RmqClient = rabbit.Connection;

/**
 * The `rabbitmq-client` `Connection` class. It is also the default injection
 * token of the client.
 *
 * @example
 * ```ts
 * @Injectable()
 * export class MyService {
 *   constructor(private readonly rmq: RmqClient) {}
 * }
 * ```
 */
export const RmqClient = rabbit.Connection;

/**
 * Options for the RabbitMQ connection.
 *
 * @remarks
 * A subset of the `rabbitmq-client` `ConnectionOptions`, plus `lazyConnect`.
 */
export interface RabbitmqConnectionOptions extends Pick<
  rabbit.ConnectionOptions,
  | 'hosts'
  | 'vhost'
  | 'username'
  | 'password'
  | 'acquireTimeout'
  | 'connectionName'
  | 'connectionTimeout'
  | 'frameMax'
  | 'heartbeat'
  | 'maxChannels'
  | 'retryHigh'
  | 'retryLow'
  | 'noDelay'
  | 'tls'
  | 'socket'
> {
  /**
   * When true, the module does not wait for the connection at application
   * startup. Default is `false`.
   *
   * @remarks
   * The client still starts connecting as soon as it is created. Without this
   * option, startup waits for the connection up to `connectionTimeout`
   * milliseconds (10 seconds when it is not set) and fails if it is not made.
   */
  lazyConnect?: boolean;
}

/**
 * Options for `RabbitmqModule.forRoot`.
 */
export interface RabbitmqModuleOptions extends BaseModuleOptions {
  /**
   * Connection options, a host list, or a comma-separated host string.
   * Values set here win over environment variables.
   */
  useValue?: string | string[] | RabbitmqConnectionOptions;
}

/**
 * Options for `RabbitmqModule.forRootAsync`.
 */
export interface RabbitmqModuleAsyncOptions
  extends BaseModuleOptions, Pick<ModuleMetadata, 'imports'> {
  /**
   * Providers to inject into `useFactory`, in the order of its arguments.
   */
  inject?: any[];

  /**
   * Returns connection options, a host list or a comma-separated host string,
   * or a promise of one of them. Gets the providers listed in `inject` as
   * arguments. Values it returns win over environment variables.
   */
  useFactory: (
    ...args: any[]
  ) =>
    | Promise<string | string[] | RabbitmqConnectionOptions>
    | string
    | string[]
    | RabbitmqConnectionOptions;
}

interface BaseModuleOptions {
  /**
   * Injection token the client is registered under. Default is `RmqClient`.
   * Give each module a different token to use more than one connection.
   */
  token?: InjectionToken;

  /**
   * Prefix of the environment variables to read the connection options from.
   * Default is `RMQ_`.
   */
  envPrefix?: string;

  /**
   * Logger for connection events: a `LoggerService`, or a string that is used
   * as the context name of a new NestJS `Logger`.
   *
   * @remarks
   * When set, the module logs each connect and each connection error. When
   * not set, connection errors are logged through a NestJS `Logger` with the
   * `RabbitMQ` context, and connects are not logged.
   */
  logger?: LoggerService | string;

  /**
   * When true, the module is registered as a global module, so every module
   * can inject the client. Without it, providers of the module that imports
   * `RabbitmqModule` can inject the client.
   */
  global?: boolean;
}
