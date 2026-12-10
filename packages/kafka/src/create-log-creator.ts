import type { LoggerService } from '@nestjs/common';
import { logLevel } from 'kafkajs';

/**
 * Creates a kafkajs log function that writes to a NestJS logger.
 *
 * @remarks
 * kafkajs levels map to logger methods: `ERROR` to `error`, `WARN` to `warn`,
 * `INFO` to `log`, `DEBUG` to `debug` and any other level to `verbose`.
 * The kafkajs namespace and the extra log fields are passed as the last
 * argument. For `ERROR`, an `Error` with the log message is passed too.
 *
 * @param logger - Logger to write to. When not given, the function drops every
 * log entry.
 * @returns A function that takes one kafkajs log entry. Return it from the
 * kafkajs `logCreator` option.
 */
export function createLogCreator(logger?: LoggerService) {
  return ({ namespace, level, log }) => {
    if (!logger) return;
    const { message, ...extra } = log;

    switch (level) {
      case logLevel.ERROR:
        return logger.error(message, new Error(message), {
          ...extra,
          namespace,
        });
      case logLevel.WARN:
        return logger.warn(message, {
          ...extra,
          namespace,
        });
      case logLevel.INFO:
        return logger.log(message, {
          ...extra,
          namespace,
        });
      case logLevel.DEBUG:
        return logger.debug?.(message, {
          ...extra,
          namespace,
        });
      default:
        return logger.verbose?.(message, {
          ...extra,
          namespace,
        });
    }
  };
}
