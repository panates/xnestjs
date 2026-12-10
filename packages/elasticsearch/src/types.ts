import type { ClientOptions } from '@elastic/elasticsearch';
import type {
  InjectionToken,
  LoggerService,
  ModuleMetadata,
} from '@nestjs/common';

/**
 * Options for the Elasticsearch client. These are the `ClientOptions` of
 * `@elastic/elasticsearch`, plus `lazyConnect`.
 */
export interface ElasticsearchConnectionOptions extends ClientOptions {
  /**
   * When `true`, the module does not ping Elasticsearch at application
   * startup, so the app starts even if the server is down.
   * When `false` or unset, a failed ping stops the startup.
   */
  lazyConnect?: boolean;
}

/** Options shared by `forRoot` and `forRootAsync`. */
interface BaseModuleOptions {
  /**
   * Injection token to register the client under.
   * Default: `ElasticsearchService`. Use a different token to register more
   * than one client. With a custom token only that token is exported,
   * not `ElasticsearchService`.
   */
  token?: InjectionToken;
  /**
   * Prefix of the environment variables to read, such as `ELASTIC_NODE`.
   * Default: `ELASTIC_`.
   */
  envPrefix?: string;
  /**
   * Logger for connection messages: a `LoggerService`, or a string that is
   * used as the context name of a new Nest `Logger`.
   * Default: a `Logger` with the context `Elastic`.
   */
  logger?: LoggerService | string;
  /**
   * When `true`, registers the module as global, so every module can inject
   * the client. Default: `false`.
   */
  global?: boolean;
}

/**
 * Options for `ElasticsearchModule.forRoot`.
 */
export interface ElasticsearchModuleOptions extends BaseModuleOptions {
  /**
   * Connection options. Environment variables fill in only the fields that
   * are not set here. With no node set at all, the client uses
   * `http://localhost:9200`.
   */
  useValue?: ElasticsearchConnectionOptions;
}

/**
 * Options for `ElasticsearchModule.forRootAsync`.
 *
 * The `imports` field (modules to import) is accepted, but the module does
 * not apply it in this version. Inject only providers that are global.
 */
// TODO: forRootAsync does not pass `imports` to the module metadata.
export interface ElasticsearchModuleAsyncOptions
  extends BaseModuleOptions, Pick<ModuleMetadata, 'imports'> {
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
  ) => Promise<ElasticsearchConnectionOptions> | ElasticsearchConnectionOptions;
}
