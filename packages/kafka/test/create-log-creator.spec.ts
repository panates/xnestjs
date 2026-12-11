import { expect } from 'expect';
import { logLevel } from 'kafkajs';
import { createLogCreator } from '../src/create-log-creator.js';

function createLogger() {
  const calls: [string, any[]][] = [];
  const record =
    (name: string) =>
    (...args: any[]) => {
      calls.push([name, args]);
    };
  return {
    calls,
    logger: {
      error: record('error'),
      warn: record('warn'),
      log: record('log'),
      debug: record('debug'),
      verbose: record('verbose'),
    },
  };
}

const entry = (level: number) => ({
  namespace: 'Consumer',
  level,
  label: '',
  log: { message: 'hello', timestamp: 't', groupId: 'g' },
});

describe('createLogCreator', () => {
  it('does nothing without a logger', () => {
    const log = createLogCreator();
    expect(log(entry(logLevel.ERROR))).toBeUndefined();
  });

  it('sends each kafkajs level to the matching logger method', () => {
    const { logger, calls } = createLogger();
    const log = createLogCreator(logger);
    for (const level of [
      logLevel.ERROR,
      logLevel.WARN,
      logLevel.INFO,
      logLevel.DEBUG,
      logLevel.NOTHING,
    ])
      log(entry(level));
    expect(calls.map(c => c[0])).toStrictEqual([
      'error',
      'warn',
      'log',
      'debug',
      'verbose',
    ]);
  });

  it('passes the message and the other fields with the namespace', () => {
    const { logger, calls } = createLogger();
    const log = createLogCreator(logger);
    log(entry(logLevel.WARN));
    expect(calls[0][1]).toStrictEqual([
      'hello',
      { timestamp: 't', groupId: 'g', namespace: 'Consumer' },
    ]);
    log(entry(logLevel.ERROR));
    const [message, error, extra] = calls[1][1];
    expect(message).toStrictEqual('hello');
    expect(error).toBeInstanceOf(Error);
    expect(error.message).toStrictEqual('hello');
    expect(extra).toStrictEqual({
      timestamp: 't',
      groupId: 'g',
      namespace: 'Consumer',
    });
  });

  it('skips debug and verbose when the logger has no such method', () => {
    const calls: string[] = [];
    const log = createLogCreator({
      error: () => calls.push('error'),
      warn: () => calls.push('warn'),
      log: () => calls.push('log'),
    });
    log(entry(logLevel.DEBUG));
    log(entry(logLevel.NOTHING));
    expect(calls).toStrictEqual([]);
  });
});
