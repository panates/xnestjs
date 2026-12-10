import type {
  InjectionToken,
  LoggerService,
  ModuleMetadata,
} from '@nestjs/common';
import type { ConsumerConfig, KafkaConfig } from 'kafkajs';

export interface KafkaConnectionOptions extends Omit<
  KafkaConfig,
  'logLevel' | 'logCreator'
> {
  consumer?: ConsumerConfig;
  lazyConnect?: boolean;
}

interface BaseModuleOptions {
  token?: InjectionToken;
  envPrefix?: string;
  logger?: LoggerService | string;
  global?: boolean;
}

export interface KafkaModuleOptions extends BaseModuleOptions {
  useValue?: Partial<KafkaConnectionOptions>;
}

export interface KafkaModuleAsyncOptions
  extends BaseModuleOptions, Pick<ModuleMetadata, 'imports'> {
  inject?: any[];
  useFactory: (
    ...args: any[]
  ) =>
    Promise<Partial<KafkaConnectionOptions>> | Partial<KafkaConnectionOptions>;
}
