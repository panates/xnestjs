# Changelog
<!-- rman:documented-up-to 83a9a1780ddb73a7c55c3d332c86b0b13b0c1a86 -->

## v2.0.0 (2026-12-11)

### ✨ Features

- **storage:** replace minio with the AWS SDK v3 (57096ca)

---

## v1.15.1 (2026-12-11)

### 🐛 Bug Fixes

- **ioredis:** build against redis-semaphore 6 (146b2d1)
- **ioredis:** make sharedLock share the lock (aa309ae)
- **mongodb:** read pool size, TLS, proxy and heartbeat settings correctly (9701649)
- **elasticsearch:** split node lists and read the API key from AUTH_API_KEY (4996f2d)
- **rabbitmq:** read RETRY_LOW, NO_DELAY and CONNECTION_NAME as documented (1171190)
- **storage:** read and write S3 content headers correctly (3e451e1)
- **ioredis:** build a MultiSemaphore in obtainMultiSemaphore (dcb9dbe)
- **storage:** sign download links for 5 minutes by default (bd2589b)
- **kafka:** take option types from kafkajs only (147c1d2)
- **ioredis:** connect to a cluster from REDIS_NODES (c567449)
- **ioredis:** export the client to the importing module and share lock waits (cfb67be)
- **storage:** export the connection to the importing module (0d49e57)
- **elasticsearch:** export the client, apply imports and read TLS files (0d29e59)
- **mongodb:** export the client, apply imports and key the ping result (780a35c)
- **kafka:** export the client, read SSL files and close admin clients (c0cbe91)
- **rabbitmq:** export the client and handle connection errors (acae28a)
- **redisess:** export the session manager and apply imports (064bd77)

### 🔧 Refactoring

- remove fallbacks that no caller can reach (1623f72)

### 📚 Documentation

- add security policy (8cacbce)
- add badges and package table to READMEs (784f778)
- add issue templates, code of conduct and changelog (f89aaa0)
- **storage:** list STORAGE_S3_ACCESS_KEY in the environment variables (3c42287)
- correct the environment variable prefixes in the READMEs (b031a3c)
- document the public API of every package with TSDoc (2299c75)

### 🧪 Tests

- **mongodb:** cover MongodbHealthIndicator (11a34c3)
- **kafka:** cover getKafkaConfig and createLogCreator (4160e56)
- **ioredis:** cover getRedisConfig and the RedisClient lock cache (748ece3)
- **storage:** cover getStorageConfig (7b90956)
- **redisess:** cover getRedisessConfig (69b6bbc)
- **elasticsearch:** cover startup, shutdown and option branches (ce70a27)
- **ioredis:** cover startup, shutdown and option branches (b685f01)
- **kafka:** cover startup, shutdown and option branches (4d6d512)
- **mongodb:** cover startup, shutdown and option branches (90c35ae)
- **rabbitmq:** cover startup, shutdown and option branches (4dd986f)
- **redisess:** cover startup, shutdown and option branches (a685d05)
- **storage:** cover startup, shutdown and option branches (eb9aed7)

### 📦 Build System

- require Node.js 22 or later (b38b08d)
- move to pnpm and @panates/rman-preset (f69a6c9)

### 🤖 Continuous Integration

- accept pull requests into main from dev only (3b04118)
- move workflows to gh-setup-node v2 and github-actions v3 (83ddca2)
- type-check in the test workflow (dcd0081)

### 🧹 Chores

- add contributors to package manifests (7ff6958)
- add CLAUDE.md, shared Claude settings and ignore lines (810b37d)
- update dependencies (2289970)
- remove npm-check-updates and madge config (8bf76b5)
- remove Sonar configuration (e7705f5)
- remove unused ts-gems dev dependency (4c1dd59)

### 🎨 Code Style

- drop TSDoc tags the linter does not define (bb4d5bf)
