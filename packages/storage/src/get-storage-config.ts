import process from 'node:process';
import { toBoolean, toInt } from 'putil-varhelpers';
import type { S3Config, StorageOptions } from './types.js';

/**
 * Builds the storage options from the given options and env variables.
 * A setting that is given in `moduleOptions` wins over its env variable. The
 * input object is not changed.
 *
 * For the S3 provider these env variables are read (with the default prefix):
 * `STORAGE_S3_REGION`, `STORAGE_S3_ENDPOINT`, `STORAGE_S3_FORCE_PATH_STYLE`,
 * `STORAGE_S3_ACCELERATE`, `STORAGE_S3_PART_SIZE`, and `STORAGE_S3_ACCESS_KEY`,
 * `STORAGE_S3_SECRET_KEY` and `STORAGE_S3_SESSION_TOKEN` for `credentials`.
 * Credentials are taken from env only when both the access key and the secret
 * key are set; otherwise the AWS SDK default credential chain applies.
 *
 * @param moduleOptions - Options to start from. Missing settings are read from env.
 * @param prefix - Prefix of the env variable names. `STORAGE_` by default.
 * @returns A new options object.
 * @throws Error if no provider is given in options or in the provider env
 * variable (`STORAGE_PROVIDER` with the default prefix), or if the provider is
 * not `s3`.
 * @throws TypeError if `STORAGE_S3_PART_SIZE` is not an integer.
 * @example
 * ```ts
 * // Reads STORAGE_PROVIDER, STORAGE_S3_REGION and the other S3 variables
 * const options = getStorageConfig({});
 * ```
 */
export function getStorageConfig(
  moduleOptions: Partial<StorageOptions>,
  prefix: string = 'STORAGE_',
): StorageOptions {
  // A shallow copy on purpose: S3 settings may hold class instances, such as a
  // requestHandler or a credentials provider, that a deep clone would break.
  const options = { ...moduleOptions } as StorageOptions;
  const env = process.env;
  options.provider = options.provider || (env[prefix + 'PROVIDER'] as any);
  if (!options.provider)
    throw new Error(
      `You must provide a Storage provider or "${prefix + 'PROVIDER'}" env variable`,
    );
  if (options.provider !== 's3')
    throw new Error(`Unknown Storage provider (${options.provider})`);

  const s3: S3Config = { ...options.s3 };
  options.s3 = s3;
  const envValue = (name: string) => env[prefix + 'S3_' + name] || undefined;

  s3.region = s3.region ?? envValue('REGION');
  s3.endpoint = s3.endpoint ?? envValue('ENDPOINT');
  s3.forcePathStyle =
    s3.forcePathStyle ?? toBoolean(envValue('FORCE_PATH_STYLE'));
  s3.useAccelerateEndpoint =
    s3.useAccelerateEndpoint ?? toBoolean(envValue('ACCELERATE'));
  const accessKeyId = envValue('ACCESS_KEY');
  const secretAccessKey = envValue('SECRET_KEY');
  if (!s3.credentials && accessKeyId && secretAccessKey) {
    s3.credentials = {
      accessKeyId,
      secretAccessKey,
      sessionToken: envValue('SESSION_TOKEN'),
    };
  }
  // Leave out what is still unset, so the AWS SDK applies its own defaults.
  for (const key of Object.keys(s3) as (keyof S3Config)[]) {
    if (s3[key] === undefined) delete s3[key];
  }
  options.partSize = options.partSize ?? toInt(envValue('PART_SIZE'));
  if (options.partSize === undefined) delete options.partSize;
  return options;
}
