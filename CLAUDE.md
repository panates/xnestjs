# xnestjs

NestJS extension libraries, published to npm under the `@xnestjs` scope. A flat monorepo; every package is a library.

## Layout

| Directory | Package | What it does |
| --- | --- | --- |
| `packages/elasticsearch` | `@xnestjs/elasticsearch` | Elasticsearch client module |
| `packages/ioredis` | `@xnestjs/ioredis` | ioredis client module |
| `packages/kafka` | `@xnestjs/kafka` | Kafka (kafkajs) module |
| `packages/mongodb` | `@xnestjs/mongodb` | MongoDB client module |
| `packages/rabbitmq` | `@xnestjs/rabbitmq` | RabbitMQ module |
| `packages/redisess` | `@xnestjs/redisess` | Redis session module |
| `packages/storage` | `@xnestjs/storage` | File storage module |

- All packages share one version (lockstep): the release workflow bumps them together.
- pnpm workspace with `@panates/rman-preset`. Each package builds into its own `build/` directory, which is what gets published; rman writes the published `package.json` there and drops `private`. The source manifests keep `"private": true`.
- Tests live in `packages/<name>/test/` and run from the root through `.mocharc.cjs`.

## Commands

- `pnpm run build`: check, lint and build every package.
- `pnpm run lint`, `pnpm run check` (circular dependencies), `pnpm run compile` (type check with the tests).
- `pnpm test`: run all tests; `pnpm run citest` adds coverage.
- `pnpm run format`: prettier.

## Rules and traps

- `@nestjs/common` and `@nestjs/core` are peer dependencies with a range over several majors (`>=10 <=12`). Do not use an API that only the newest major has without widening the tests.
- `redis-semaphore` 6 removed `redis-semaphore/lib/Lock.js`, which `@xnestjs/ioredis` imports. The dev dependency stays on 5.x until the code moves to the 6.x API.
- `@xnestjs/kafka` imports types from `@nestjs/microservices`, which is only a dev dependency.

## Handoff

A handoff note between sessions goes to `.claude/local/handoff.md` (git-ignored); a new session reads it first.
