import { Injectable, type InjectionToken, Scope } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { MongoClient } from 'mongodb';
import type { HealthIndicatorResult } from './types.js';

function keyedResult<Key extends string>(
  key: Key,
  value: HealthIndicatorResult<Key>[Key],
): HealthIndicatorResult<Key> {
  const result = {} as HealthIndicatorResult<Key>;
  result[key] = value;
  return result;
}

/**
 * Options for `MongodbHealthIndicator.pingCheck`.
 */
export interface MongodbPingCheckSettings {
  /**
   * The client to ping: a `MongoClient` instance, or the injection token it
   * is registered under. A token is resolved with `ModuleRef.get`.
   * Default: the `MongoClient` token. If you set a custom `token` in the
   * module options, pass the same token here.
   */
  connection?: MongoClient | InjectionToken;
  /**
   * Time in milliseconds after which the ping fails and the check reports
   * `down`. Default: 5000. A value of 0 also means 5000.
   */
  timeout?: number;
}

/**
 * Health indicator that checks a MongoDB connection with a `ping` command.
 * The module does not provide it; add it to the `providers` of your own
 * module. It is transient, so each consumer gets its own instance.
 */
@Injectable({ scope: Scope.TRANSIENT })
export class MongodbHealthIndicator {
  constructor(private readonly moduleRef: ModuleRef) {}

  /**
   * Sends a `ping` command to the admin database of the client.
   *
   * It never throws. Every failure is reported in the result: the client
   * cannot be resolved, no client is found, or the ping fails or times out.
   *
   * @param key - Name of the check. The result is keyed by it.
   * @param options - Which client to ping and the timeout.
   * @returns A promise of `{ [key]: { status: 'up' } }` when the ping
   *   succeeds, or of `{ [key]: { status: 'down', message } }` with the error
   *   message when it fails. This is the `HealthIndicatorResult` shape of
   *   `@nestjs/terminus`.
   *
   * @example
   * ```ts
   * const result = await indicator.pingCheck('mongodb', { timeout: 2000 });
   * if (result.mongodb.status === 'down') console.error(result.mongodb.message);
   * ```
   */
  async pingCheck<Key extends string>(
    key: Key,
    options?: MongodbPingCheckSettings,
  ): Promise<HealthIndicatorResult<Key>> {
    const down = (message: string) =>
      keyedResult(key, { status: 'down', message });
    let connection: MongoClient | undefined;
    try {
      connection =
        options?.connection instanceof MongoClient
          ? options?.connection
          : this.moduleRef.get(options?.connection || MongoClient);
      if (!connection) return down('No connection provided');
    } catch (err: any) {
      return down(err.message);
    }
    const timeout = options?.timeout || 5000;
    try {
      await connection.db().admin().ping({
        timeoutMS: timeout,
      });
    } catch (err: any) {
      return down(err.message);
    }
    return keyedResult(key, { status: 'up' });
  }
}
