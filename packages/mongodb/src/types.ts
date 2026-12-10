import type {
  InjectionToken,
  LoggerService,
  ModuleMetadata,
} from '@nestjs/common';
import type { MongoClientOptions } from 'mongodb';

/**
 * Options for the MongoDB client. These are the `MongoClientOptions` of the
 * `mongodb` driver, plus `url`, `database` and `lazyConnect`.
 */
export interface MongodbConnectionOptions extends MongoClientOptions {
  /**
   * Connection string of the server. Default: `mongodb://localhost:27017`.
   */
  url?: string;
  /**
   * Name of the database to provide under `dbToken`. When it is not set,
   * the `Db` provider is `undefined`.
   */
  database?: string;
  /**
   * When `true`, the module does not connect at application startup; the
   * driver connects on the first operation. When `false` or unset, a failed
   * connection stops the startup.
   */
  lazyConnect?: boolean;
}

/** Options shared by `forRoot` and `forRootAsync`. */
interface BaseModuleOptions {
  /**
   * Injection token to register the `MongoClient` under.
   * Default: `MongoClient`. Use a different token to register more than one
   * client.
   */
  token?: InjectionToken;
  /**
   * Injection token to register the `Db` of `database` under.
   * Default: `Db`. The provided value is `undefined` when `database` is
   * not set.
   */
  dbToken?: InjectionToken;
  /**
   * Prefix of the environment variables to read, such as `MONGODB_URL`.
   * Default: `MONGODB_`.
   */
  envPrefix?: string;
  /**
   * Logger for connection messages: a `LoggerService`, or a string that is
   * used as the context name of a new Nest `Logger`.
   * Default: a `Logger` with the context `MongoDB`.
   */
  logger?: LoggerService | string;
  /**
   * When `true`, registers the module as global, so every module can inject
   * the client and the database. Default: `false`.
   */
  global?: boolean;
}

/**
 * Options for `MongodbModule.forRoot`.
 */
export interface MongodbModuleOptions extends BaseModuleOptions {
  /**
   * Connection options. Environment variables fill in only the fields that
   * are not set here.
   */
  useValue?: MongodbConnectionOptions;
}

/**
 * Options for `MongodbModule.forRootAsync`.
 *
 * The `imports` field (modules to import) is accepted, but the module does
 * not apply it in this version. Inject only providers that are global.
 */
// TODO: forRootAsync does not pass `imports` to the module metadata.
export interface MongodbModuleAsyncOptions
  extends BaseModuleOptions, Partial<Pick<ModuleMetadata, 'imports'>> {
  /**
   * Tokens of the providers to pass to `useFactory`, in order.
   */
  inject?: InjectionToken[];
  /**
   * Returns the connection options, or a promise of them. Its arguments are
   * the providers listed in `inject`. Environment variables fill in only the
   * fields the result leaves unset.
   */
  useFactory: (
    ...args: any[]
  ) => Promise<MongodbConnectionOptions> | MongodbConnectionOptions;
}

/**
 * Status of a health check: `up` when the service works, `down` when not.
 */
export type HealthIndicatorStatus = 'up' | 'down';

/**
 * Result of a health indicator, keyed by the indicator name. Each value has
 * a `status` and may carry more data, such as an error `message`.
 * It has the same shape as the result type of `@nestjs/terminus`.
 *
 * @typeParam Key - Name of the indicator, such as `mongodb`.
 * @typeParam Status - Status of the check.
 * @typeParam OptionalData - Extra fields next to `status`.
 *
 * @example
 * ```ts
 * const result: HealthIndicatorResult = {
 *   mongodb: { status: 'down', message: 'Server selection timed out' },
 * };
 * ```
 */
export type HealthIndicatorResult<
  Key extends string = string,
  Status extends HealthIndicatorStatus = HealthIndicatorStatus,
  OptionalData extends Record<string, any> = Record<string, any>,
> = Record<Key, { status: Status } & OptionalData>;
