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
- Each package builds into its own `build/` directory, which is what gets published. `support/postbuild.cjs` writes the published `package.json` there.
- Tests live in `packages/<name>/test/` and run from the root through `.mocharc.cjs`.

## Commands

- `npm run build`: build every package.
- `npm run qc`: lint, dependency cycle check and type check.
- `npm test`: run all tests. Some tests need the services (Kafka, Redis, MongoDB, Elasticsearch, RabbitMQ) running locally.
- `npm run format`: prettier.

## Rules and traps

- `@nestjs/common` and `@nestjs/core` are peer dependencies with a range over several majors (`>=10 <=12`). Do not use an API that only the newest major has without widening the tests.

## Handoff

A handoff note between sessions goes to `.claude/local/handoff.md` (git-ignored); a new session reads it first.
