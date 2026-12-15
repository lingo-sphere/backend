# LingoSphere Backend

LingoSphere's backend supports the learner web application, mobile application, and administration portal. It manages identity, course delivery, practice, assessments, vocabulary learning, subscriptions, media, notifications, and community chat. This is a NestJS multi-application workspace: an HTTP gateway, a discovery server, and eleven domain services run as separate processes.

This document describes the checked-in implementation. TOEIC scores produced by the application are reference estimates, not official ETS scores or a validated prediction of an official examination result.

## Table of contents

- [Technology stack](#technology-stack)
- [Architecture and request lifecycle](#architecture-and-request-lifecycle)
- [Project structure](#project-structure)
- [Services and business modules](#services-and-business-modules)
- [Data ownership and persistence](#data-ownership-and-persistence)
- [Authentication and authorization](#authentication-and-authorization)
- [Core workflows](#core-workflows)
- [API conventions and examples](#api-conventions-and-examples)
- [Configuration and local setup](#configuration-and-local-setup)
- [Commands](#commands)
- [Production and deployment](#production-and-deployment)
- [Operations and troubleshooting](#operations-and-troubleshooting)
- [Integration and development guidelines](#integration-and-development-guidelines)
- [License and verification limits](#license-and-verification-limits)
- [Configuration reference](#configuration-reference)
- [Gateway endpoint reference](#gateway-endpoint-reference)

## Technology stack

Versions below are declared in [package.json](package.json); the exact installation is recorded in [package-lock.json](package-lock.json).

| Category | Technology | Declared version | Implementation role |
| --- | --- | --- | --- |
| Language | TypeScript | 5.1.3 | Decorated controllers, DTOs, schemas, services, shared libraries |
| Runtime | Node.js | Docker uses `20-alpine` | Development is not pinned by a Node engines field; container runtime is Node 20 |
| Framework | NestJS common/core/platform-express | 10.0.0 | Dependency injection and HTTP services |
| Database | Mongoose / Nest Mongoose | 8.5.1 / 10.0.10 | MongoDB models and service-specific database connections |
| Authentication | Nest JWT / Passport / bcrypt | 10.2.0 / 0.7.0 / 5.1.1 | JWT sessions, credential verification, password hashing |
| Validation | class-validator / class-transformer | 0.14.1 / 0.5.1 | DTO validation and transformation |
| Cache and coordination | ioredis | 5.4.1 | Sessions, permissions, locks, quotas, counters, cache, pub/sub |
| Messaging | amqplib | 0.10.4 | RabbitMQ confirm channels and consumers |
| Storage | AWS S3 client and presigner | 3.1115.0 | Cloudflare R2 object storage and signed upload/download flows |
| Realtime | Socket.IO | 4.7.5 | Community chat; session invalidation also uses SSE |
| API documentation | Nest Swagger | 7.4.0 | Gateway OpenAPI and protected Swagger UI |
| AI and speech | google-auth-library / Azure Speech SDK | 11.0.2 / 1.53.0 | Google identity verification and speech assessment; Gemini/Groq calls also use HTTP |
| Media | sharp / bundled ffmpeg installer | 0.35.6 / 1.1.0 | Image processing and audio conversion |
| Build | Nest CLI / webpack | 10.0.0 / 5.94.0 | Per-application compilation |
| Deployment | Docker, Compose, PM2 | Node image is pinned by major; PM2 is installed globally in Docker | Multiple processes inside the backend container |

MongoDB, Redis, RabbitMQ, PM2, and external service versions are not all pinned in this repository. Do not infer their server versions from client package versions.

## Architecture and request lifecycle

```mermaid
flowchart LR
  Web[Web learner app] --> Gateway[API gateway]
  Mobile[Expo mobile app] --> Gateway
  Admin[Administration portal] --> Gateway
  Gateway --> Discovery[Discovery server]
  Gateway --> Services[Domain HTTP services]
  Services --> Discovery
  Services --> Mongo[(MongoDB databases)]
  Gateway --> Redis[(Redis)]
  Services --> Redis
  Services --> Outbox[Persistent outbox]
  Outbox --> MQ[RabbitMQ]
  MQ --> Services
  Services --> R2[Cloudflare R2]
  Services --> Providers[AI, speech, SMTP, payment services]
  Gateway --> Socket[Community Socket.IO gateway]
```

1. Express middleware handles scanner filtering, correlation IDs where configured, JSON parsing, cookies, CORS, and security headers.
2. Global guards validate JWT identity and permissions. Public decorators and explicitly trusted internal requests have separate paths.
3. DTO validation runs with transformation and whitelisting; the gateway rejects non-whitelisted fields.
4. Gateway controllers choose a domain service. [ApiGatewayService](apps/api-gateway/src/api-gateway.service.ts) resolves its address through discovery, with configured host/port fallback, and forwards HTTP requests with a correlation ID and internal secret.
5. Domain controllers call injectable services and Mongoose models. Selected changes publish events directly or through a persistent outbox for asynchronous consumers.
6. The gateway normalizes JSON responses. Binary streams, SSE, rendered views, and responses already written by a controller are exceptions.

The system uses HTTP for synchronous calls, RabbitMQ for asynchronous work, Redis for shared coordination, and MongoDB for durable state. It is not an exclusively event-driven system. The service layer also performs discovery-based calls to other services; there is no universal repository abstraction or single distributed database transaction spanning all applications.

## Project structure

```text
backend/
  apps/
    api-gateway/          HTTP entry point, Swagger views, session SSE
    discovery-server/     Registration, heartbeat, resolution
    auth-service/         Accounts, sessions, roles, permissions
    user-service/         Profiles, gamification, plans, payments
    course-service/       Courses, modules, lessons, enrollment
    practice-service/     Skill exercises, attempts, mistakes, review
    exam-service/         TOEIC question banks, exams, attempts
    progress-service/     Course assessment and learner progression
    notification-service/ In-app, email, push and reminder delivery
    ai-service/           AI providers, grading, quotas and telemetry
    vocabulary-service/   Lexicon, flashcards, grammar and SRS
    media-service/        R2 media lifecycle and submitted recordings
    community-service/    Chat room, membership and moderation
  libs/
    common/src/           Guards, interceptors, messaging, scoring, grading utilities
    config/               Configuration factories, validators, discovery client
  db/                     Schema-related resources and seed scripts
  scripts/                Build orchestration and soft-delete dependency patch
  Dockerfile              Backend build and PM2 runtime
  Dockerfile.whisper      Whisper service image
  docker-compose.yml      Backend and Whisper containers
  ecosystem.config.js     PM2 process definitions
  nest-cli.json           Application mappings and default project
```

## Services and business modules

| Service | Implemented responsibilities and important rules |
| --- | --- |
| `discovery-server` | Service registration, heartbeats, deregistration and resolution. Keep its address private to trusted services. |
| `api-gateway` | Frontend-facing HTTP routing, JWT/RBAC checks, rate-limited routes, health/discovery views, app-version metadata, protected API docs, session SSE and community WebSocket proxying. |
| `auth-service` | Email/OTP registration and verification, resend, password login, Google social login, refresh rotation, logout, password recovery/change, account deletion, account administration, roles and method/path permissions. |
| `user-service` | Profiles/settings, public profile lookup, behavior tracking, notes, FAQ votes, daily activities/goals, XP/streaks/achievements, leaderboard, subscription plans, orders/history, SePay callbacks, staff account status and learner resets. |
| `course-service` | Course authoring and approval, teacher-owned course lists, curriculum/modules/lessons, assessment edit locks, enrollment/student lists, recommendations/bestsellers, cart, wishlist, reviews, Q&A/upvotes/answers, timestamped notes and lesson completion. |
| `practice-service` | Grammar, reading, listening Parts 1–4, dictation, speaking, writing and pronunciation exercises; session/draft/attempt management; AI explanations; taxonomy/context trees; mistakes, remedial practice and spaced repetition; skill dashboards and adaptive recommendations. Separate administrative controllers manage exercise content, restore operations, submitted-work review queues, grading retries, independent assessment and recording policies. |
| `exam-service` | TOEIC parts/passages/questions, exam composition, authoring locks, active attempts, answer synchronization, submission/results, learning profiles, placement and TOEIC administrative history, score adjustments and analytics. |
| `progress-service` | Course enrollment/progression, watch records, schedules, baseline establishment, chapter/final test sessions, draft synchronization, expiration/finalization, objective results, speaking/writing submission queues, teacher claims/reviews, independent grading, chapter unlocks, mistake explanations, measurement profiles and telemetry integrations. |
| `notification-service` | User notifications and read/pin/delete/clear operations, delivery preferences, device registration, templates, campaigns, daily reminders and reminder timelines; queued email/push/in-app delivery. |
| `ai-service` | Gemini/Groq provider orchestration, chat sessions/context, translation memory/history, evaluation and explanations, weakness diagnosis, vocabulary/quiz/topic generation, prompts/models, per-user quotas, provider settings, grading versions, calibration anchors, usage/performance and Azure speech telemetry. |
| `vocabulary-service` | Lexical items with meanings/examples/audio, lookup/search history, moderated contributions/import, topics and IPA symbols, deck/card authoring and enrollment/fork/rating, saved vocabulary, learning settings/sessions, wrong-word tracking, SRS review, grammar articles and TOEIC tips with publication controls. |
| `media-service` | Direct and presigned uploads, confirmation/completion, collections, file metadata and deletion, quotas/usage, temporary-media cleanup, assessment images, system assets, submitted-recording resolution/retention, audio streaming, TTS and pronunciation/dialogue/vocabulary audio generation. |
| `community-service` | Shared chat room and eligibility, message history/pins/reactions, Socket.IO delivery, room settings/title, moderator assignment and member bans/mutes/kicks. Eligibility and moderation are enforced by service logic, not just the UI. |

Staff operations depend on both route metadata and dynamic role permissions. Ownership, enrollment, subscription, queue state and other domain checks remain in their corresponding services; a visible frontend button does not establish backend access.

## Data ownership and persistence

Each domain service connects through its own `MONGODB_URI_<DOMAIN>`. Cross-service relationships commonly use string identifiers and HTTP/events instead of cross-database joins. Important model groups are:

| Domain | Principal models and relationships |
| --- | --- |
| Identity | `AuthAccount`, `AuthRefreshToken`, `AuthAuditLog`, `Role`, `Permission`; account roles resolve to method/path permission records. |
| Learner | `UserProfile`, `UserSetting`, `UserGamification`, achievements, daily activity/goal, behavior, notes, subscriptions, plans, orders and subscription events/history. |
| Courses | `Course` → `CourseModule` → `CourseLesson`; `CourseEnrollment` relates a learner to a course; notes, Q&A, reviews, cart and wishlist refer to course/lesson identifiers. |
| Course progress | `UserCourseProgress`, `UserModuleProgress`, `UserLessonRecord`, `CourseTestSession`, `UserSkillSubmission`, measurement profiles, chapter lock state and mistake explanations. |
| Exams | `ToeicExam`, `ToeicPart`, `ToeicPassage`, `ToeicQuestion`, `ToeicExamQuestion`, `ExamAttempt`, `ExamAnswer`, learning profiles and part analysis. |
| Practice | Skill exercises/attempts/sessions, speaking/writing grading requests and evidence, user practice/skill/weakness profiles, mistakes, pronunciation attempts and spaced-repetition schedules. |
| Vocabulary | `Vocabulary` with meanings/examples, topics and lexical relationships, deck/card/enrollment, saved vocabulary, learning/review sessions, progress, wrong words, grammar points/examples, tips and IPA symbols. |
| AI | Models/prompts/settings, chats/messages/context, translation sessions/memory, evaluation results, caches, quotas/alerts, calibration anchors, usage/performance and speech usage. |
| Media | `MediaFile`, upload/usage logs, collections/files, quotas, audio generation and pronunciation records. |
| Delivery/chat | Notifications, templates/campaigns/delivery logs/preferences/device registrations; chat messages, room and community membership. |

Schemas define timestamps, enum constraints, required fields and indexes. Examples include unique learner/module and learner/lesson progress keys, unique subscription user keys, and partial unique user/session/skill/task submission keys. Review the relevant `src/schemas` or practice module schemas before adding queries or changing constraints.

Many models use `soft-delete-plugin-mongoose`; deletion semantics therefore depend on model operations rather than assuming every delete physically removes a document. [scripts/patch-soft-delete.js](scripts/patch-soft-delete.js) patches that dependency during installation/build. The persistent [outbox](libs/common/src/outbox/outbox.service.ts) supports an optional MongoDB `ClientSession`, retries, reconciliation and reconnect delivery. This does not guarantee every producer operation is transactional. Operations using MongoDB transactions require a transaction-capable deployment, such as a replica set.

There is no single versioned migration runner exposed in package scripts. [db/seeds](db/seeds) contains initialization/import utilities. Seed only the needed data with the corresponding database configured; `npm run db:drop` is destructive and is not an installation step.

## Authentication and authorization

- Registration validates email, password (minimum six characters in the registration DTO), and `full_name`; verification supports OTP and token flows. Password hashes use bcrypt; password service operations use cost 10.
- Access and refresh tokens use separate secrets and configurable lifetimes. Set both expiry variables: being optional in startup validation does not establish a default in the token-generation configuration.
- Refresh tokens are stored using hashes, rotated on refresh, and checked against persisted token/session state. The token service has a short grace mechanism for concurrent refresh requests.
- Redis tracks active sessions by staff (`admin`) and learner (`client`) scope. New sessions can invalidate older sessions in the same scope; gateway SSE broadcasts termination events across gateway processes through Redis pub/sub.
- Gateway cookies are selected using `x-client-app`: `admin_refresh_token`, `web_refresh_token`, or the default `refresh_token`. They are HTTP-only, production-secure and `sameSite: lax`; persistence also depends on remember-me and token expiry. Native clients supply their stored token through `x-refresh-token`; the gateway resolves that header/cookie and forwards a `refresh_token` body to auth-service. A body-only refresh request to the public gateway is not the implemented client contract.
- [JwtStrategy](libs/common/src/strategies/jwt.strategy.ts) verifies the signature/expiry, rechecks current identity through auth-service, matches account identifiers, and checks the active session. An unavailable identity service can produce a service-unavailable response, not just a login failure.
- System roles are `ADMIN`, `INSTRUCTOR`, and `STUDENT`. Staff role handling also supports custom roles other than `STUDENT`/`GUEST`; do not invent a fixed `MODERATOR` account role from community moderator membership.
- [RolesGuard](libs/common/src/guards/roles.guard.ts) gives administrators a bypass, applies role decorators, then matches dynamic method/path permissions when required. Some learner route families are allowed by default, with explicit administrative/teacher exclusions and special checks. Staff delegation and permission cache invalidation are part of this implementation.
- Internal services use [InternalSecretGuard](libs/common/src/guards/internal-secret.guard.ts). Gateway identity headers must be trusted only with the internal secret. Keep service ports private and never expose that secret to any frontend bundle.

```mermaid
sequenceDiagram
  participant Client
  participant Gateway
  participant Auth
  participant Redis
  Client->>Gateway: POST /auth/login
  Gateway->>Auth: Validate credentials
  Auth->>Redis: Record scoped active session
  Auth-->>Gateway: User, access token, refresh token
  Gateway-->>Client: JSON and app-specific refresh cookie
  Client->>Gateway: API request with Bearer token
  Gateway->>Auth: Resolve current account identity
  Gateway->>Redis: Verify active session and permission cache
  Gateway-->>Client: Authorized result or 401/403/503
  Client->>Gateway: POST /auth/refresh-token
  Gateway->>Auth: Validate and rotate refresh token
  Auth-->>Client: Refreshed credentials via gateway
```

## Core workflows

### Course learning and assessment

An enrolled learner opens the curriculum, records lesson/video progress and starts a server-backed chapter or final assessment. The progress service creates a timed session with an assessment snapshot; the client synchronizes answers and submits that session. Objective answers are scored directly; speaking/writing tasks create separately tracked submissions and may require asynchronous AI processing or teacher review. Finalization updates results, progression/locks and notifications. Retries, independent grading, edit locks and teacher queue claims protect state transitions. A missing/unfinished skill result is not a fabricated zero score.

Legacy test-type identifiers include `challenge` and `post-mini`; they are implementation identifiers, not evidence of a separately named pre-chapter product feature. The learner interface groups chapter assessments separately from `final-test`.

### TOEIC estimates

[toeic-scoring.util.ts](libs/common/src/utils/toeic-scoring.util.ts) defines `APP_TOEIC_TABLE_V1`. Objective accuracy is normalized to a rounded 0–100 index; Listening and Reading use different lookup tables, each 5–495, and their complete sum is 10–990. Speaking/Writing each map a 0–100 skill score to `round(score / 5) × 10`, bounded to 0–200. The application keeps course internal scores out of 100 separate from these estimates; pass/fail uses the assessment's configured threshold. No combined official 1,390-point four-skill score is claimed. Missing skills yield nullable estimates.

### Practice, grading and review

Practice sessions store attempts/drafts, grade objective answers, and produce skill profiles, weaknesses and mistake/SRS evidence. Speaking converts submitted audio into the expected format before acoustic assessment; writing/speaking grading has provider capacity/admission controls and status/retry endpoints. Teacher review, independent assessment and score adjustment are separate operations with role/ownership/queue checks. AI availability or capacity errors must not be presented as a completed grade.

### Vocabulary learning

Learners discover or enroll in decks, save vocabulary, start a learning/review session, submit answers and update scheduling/mastery. Meanings/examples and topic/grammar/IPA data provide context. Service-side learning sessions and SRS scheduling are durable backend state; frontend cache is not an offline synchronization engine.

### Subscription payment and delivery

The user service creates a plan-related payment order, the client displays payment information, and SePay webhooks reconcile the order. Subscription changes generate quota and notification events. A displayed QR code or successful frontend navigation is not payment confirmation. Administrative simulation is an explicitly separate restricted endpoint.

## API conventions and examples

There is **no global `/api` prefix** on all gateway business routes. Controllers expose `/auth`, `/courses`, `/practice`, `/exams`, `/progress`, `/users`, `/vocabulary`, `/ai`, `/media`, `/notifications`, `/roles`, `/permissions`, and `/community`. `/api/docs` and `/api/system/app-version` are explicit paths/aliases. Use a frontend base URL consistent with these controller paths.

Normal JSON results use `{ statusCode, message, data }`. Paginated `{ data, total/page, ... }` results are flattened to `{ statusCode, message, items, ...pagination }` by [TransformInterceptor](libs/common/src/interceptors/transform.interceptor.ts). Frontend HTTP wrappers account for these shapes. SSE, streaming media, direct controller responses and Swagger HTML do not follow that envelope. [AllExceptionsFilter](libs/common/src/filters/all-exceptions.filter.ts) handles errors and logging; DTO validation can return field-level details. Common statuses include 400 validation, 401 authentication, 403 access denial, 404 missing resources, 409 conflicting state, 429 rate/capacity limits and 5xx upstream failures; individual controllers determine exact statuses.

For example, after assigning local gateway port 8080:

```bash
curl http://localhost:8080/health
curl -X POST http://localhost:8080/auth/register \
  -H 'Content-Type: application/json' \
  -d '{"email":"learner@example.com","password":"ExamplePassword123!","full_name":"Example Learner"}'
curl -X POST http://localhost:8080/auth/login \
  -H 'Content-Type: application/json' -H 'x-client-app: web' \
  -d '{"email":"learner@example.com","password":"ExamplePassword123!"}'
```

These are illustrative inputs, not real accounts. On Windows use `curl.exe` or equivalent `Invoke-RestMethod` syntax. Registration requires working notification/email configuration to complete verification. Use the returned access token as `Authorization: Bearer <access-token>` for protected requests; never commit it.

Swagger UI is at `/api/docs`, with `/api/docs-json` and `/api/docs-yaml`. These documents require an `ADMIN` session; browsers are redirected to `/api/docs/login`, while unauthenticated JSON access returns 401. Request models are defined by controller decorators and DTOs; some forwarding methods intentionally accept generic objects. The endpoint reference below includes all statically declared gateway routes and points to their source rather than inventing stricter contracts for those generic bodies.

## Configuration and local setup

1. Obtain this backend repository and install the runtime/tooling. Docker uses Node 20; there is no separate Node engines pin for direct development. Native dependencies such as bcrypt/sharp and optional audio tooling may need platform-compatible binaries/build tools.
2. Provision MongoDB, Redis and RabbitMQ. Compose does **not** provision these three dependencies; managed or separately hosted instances are required. Use a MongoDB replica set for transaction-dependent flows.
3. Install from the lock file and copy the sample environment file:

   ```bash
   npm ci
   ```

   ```powershell
   Copy-Item .env.example .env
   ```

   On macOS/Linux use `cp .env.example .env`. [.npmrc](.npmrc) already enables legacy peer dependency handling.
4. Fill the required variables from the reference below, plus operational values used by enabled features. The sample has many empty assignments; copying it alone does not make a usable deployment. Assign a different host/port to every service, use the same internal/JWT secrets consistently, and configure all eleven MongoDB URIs.
5. An **example local allocation**, not built-in defaults, is gateway `8080`, discovery `8761`, and distinct available ports for the eleven domain services. Use `127.0.0.1` for direct local processes, `DISCOVERY_URL=http://127.0.0.1:8761`, `API_GATEWAY_URL=http://localhost:8080`, and explicit CORS origins for web/admin. Set finite token lifetimes such as `15m` and `7d` as your own configuration choices. Choose strong local secrets, not the placeholder names in documentation.
6. Configure feature dependencies: R2 variables are startup-required for media; SePay account/webhook variables are startup-required for user-service. SMTP, AI provider credentials, speech settings and Whisper determine whether corresponding workflows can complete. Azure/provider keys can also be managed through the AI administrative configuration; inspect that service before assuming an environment variable is the only key source.
7. Start discovery first, then domain services, then gateway for a deterministic boot. The convenience command starts all thirteen concurrently and clients retry/re-register while dependencies become ready:

   ```bash
   npm run dev
   ```

   Individual processes can be started with `npx nest start discovery-server --watch`, `npx nest start auth-service --watch`, and the other exact application names from [nest-cli.json](nest-cli.json).
8. Verify gateway `/health`, then authenticate and open `/api/docs`. The health report includes infrastructure and discovery details; its aggregate status does not prove every business workflow is available. Seed only required content using the commands below.

## Commands

| Command | Behavior |
| --- | --- |
| `npm run dev` | Watch all thirteen applications using concurrently. |
| `npm start`, `npm run start:dev`, `npm run start:debug` | Start the Nest default project; currently auth-service, not the complete backend. |
| `npm run build` | Build the default Nest project after the soft-delete patch. |
| `npm run build:all` | Build all thirteen projects with bounded parallelism after the patch. |
| `npm run start:pm2` | Start compiled process paths from ecosystem.config.js; PM2 must be available. |
| `npm run seed:ipa` | Seed IPA symbols; provide vocabulary MongoDB configuration in the process environment. |
| `npm run seed:topics` | Seed vocabulary topics, loading dotenv. |
| `npm run seed:toeic-decks` | Seed TOEIC decks, loading dotenv. |
| `npm run seed:toeic-vocab` | Seed TOEIC vocabulary, loading dotenv. |
| `npm run lint` | ESLint with `--fix`; this command can modify source. |
| `npm run format` | Prettier writes application/library/database TypeScript files. |
| `npm run db:drop` | Destructively drops configured databases; never use as routine setup. |

No automated test command is declared in package scripts. Do not infer test coverage from the presence of utilities or development dependencies.

## Production and deployment

- [Dockerfile](Dockerfile) uses a Node 20 Alpine builder, installs from the lock file, builds every service and prunes development dependencies. The runner installs ffmpeg and PM2, copies views/email templates and launches `pm2-runtime` with [ecosystem.config.js](ecosystem.config.js).
- The PM2 file specifies compiled entry paths explicitly. Practice and gateway default to two clustered instances, configurable through `PM2_PRACTICE_INSTANCES` and `PM2_GATEWAY_INSTANCES`; other services generally use one. Keep Redis-backed session/coordination and RabbitMQ accessible to all processes. Community socket state is process-local unless the implementation is extended with an adapter; do not assume horizontally scaled socket fan-out from gateway clustering alone.
- [docker-compose.yml](docker-compose.yml) defines `backend` and `whisper`, maps backend host/container port `8080:8080`, and maps Whisper `127.0.0.1:8081:8080`. Match `API_GATEWAY_PORT` to 8080 inside this setup. A backend container reaches the other container by its service name (for example `http://whisper:8080`), not by the host's loopback address.

  ```bash
  docker compose up -d --build
  docker compose logs -f backend
  ```

  Whisper's model volume is persistent. Its custom [Dockerfile.whisper](Dockerfile.whisper) controls model/server startup; provisioning and resource requirements differ from NestJS. Only enable local Piper/Whisper integrations when the corresponding executable/model/service is available.
- [.github/workflows/deploy.yml](.github/workflows/deploy.yml) builds/pushes a GHCR image and deploys to a VPS using repository secrets. Its existence is deployment configuration, not evidence of a currently healthy public deployment. Supply the workflow's required secrets through the hosting platform, not README files.
- Expose the gateway through an appropriately configured reverse proxy/TLS endpoint. Forward `/socket.io` upgrades and allow long-lived SSE. Keep domain/discovery/database/broker ports private, configure exact CORS origins and pass `.env` securely to runtime. Compose has no explicit healthcheck declaration; HTTP health verification remains an operational step.

## Operations and troubleshooting

| Symptom | Source-specific checks |
| --- | --- |
| Startup reports missing environment variables | The validator terminates the affected service. Check the reference and nonempty values; config factories may require additional operational values beyond validator flags. |
| Frontend receives 404 for `/api/auth/...` | Business routes are rooted at `/auth/...`; verify frontend base URL/proxy configuration rather than adding a global prefix. |
| Gateway refuses connections or port is busy | Confirm the configured gateway port and process logs. Run one copy per port; root workspace scripts can already have started this service. |
| 502/503 or services shown offline | Check discovery, domain host/ports, Redis, RabbitMQ and MongoDB connectivity. Some requests retry resolution and connection failures. |
| 401 after another login or refresh | Check scoped active-session records, refresh rotation, current account state and app-specific cookies/headers. |
| Staff navigation works but API is forbidden | Match the exact HTTP method/path to role permissions; frontend visibility is not authorization. Check explicit ADMIN-only operations and ownership checks. |
| Media upload or recording grading fails | Check R2, signed URLs, CORS, object lifecycle/retention, ffmpeg decoding and provider/admission limits. Distinguish pending/retryable grading from a final grade. |
| AI requests queue or return capacity errors | Inspect provider quotas and `AI_*` admission limits. Provider-wide ceilings and grading/light classes are separate controls. |
| Subscription does not update | Verify order reconciliation, webhook credentials, user-service logs and quota/notification consumers. Do not simulate a payment to mask a production callback failure. |
| Notifications or reminders are missing | Verify preferences/device tokens, SMTP/push transport, scheduler and notification consumers. |
| Documentation is inaccessible | Swagger intentionally requires ADMIN authentication. Check `/api/docs/login` rather than treating this as a missing route. |

Validation, rate-limit guards, scanner blocking, security headers, correlation tracing, Better Stack logging and slow-request/AI telemetry are implemented, but their scope varies by entry point and decorator. CORS and headers do not replace transport security or service-side authorization. No penetration-test or compliance certification is claimed.

## Integration and development guidelines

The [admin](../frontend-admin/README.md), [mobile](../frontend-mobile/README.md), and [web](../frontend-web/README.md) applications communicate with this gateway over HTTP, using bearer access tokens and their platform-specific refresh persistence. They share backend entities, not a shared frontend state store. Community uses Socket.IO through the gateway, and session invalidation uses SSE. Most other UI updates use query invalidation/refetching or polling.

Start infrastructure and backend before testing frontend workflows. The parent workspace's `npm run dev` is Windows-specific because it opens mobile with `cmd /c start`, then runs backend/web/admin concurrently. Start the applications individually on other operating systems. See each sibling README for its own runtime and environment requirements; backend's Node 20 container is not a universal frontend runtime requirement.

When extending a feature, update its DTO, controller, service/schema, permission definition and clients together. Preserve internal trust boundaries, idempotency/queue semantics and nullable grading state. Change scoring in the shared scoring utility rather than duplicating a conversion in clients. Keep secrets out of logs and version control, and verify that schema/index changes are safe for existing data.

## License and verification limits

`package.json` declares `UNLICENSED`. No MIT grant is supplied by this README; third-party packages retain their respective licenses.

Documentation was checked against tracked source/configuration and lock files. External credentials, live database contents, actual provider quotas, payment settlement, production availability, performance and test coverage cannot be established from repository inspection. Examples use synthetic data and proposed local addresses. No deployment, data reset, dependency update or application-source change is required to produce this documentation.


## Configuration reference

Startup flags below come from [env.validator.ts](libs/config/src/env.validator.ts); values also flow through [ports.config.ts](libs/config/ports.config.ts). **Required** means required by at least one named service validator. **Feature/runtime** means not startup-required by those validators, but an enabled feature or config getter may still require it. There is no blanket default for blank sample assignments. Defaults are stated only where verified explicitly; otherwise consult the linked implementation. No real environment file values are reproduced.

| Variable | Required by validator | Verified default | Purpose / source |
| --- | --- | --- | --- |
| `AI_GEMINI_INPUT_TOKENS_PER_MINUTE` | Feature/runtime | 0 (unconfigured) | inputTokensPerMinute: integer 0–9007199254740991; default 0 ([source](libs/config/src/env.validator.ts)) |
| `AI_GEMINI_MAX_CONCURRENT` | Feature/runtime | 4 | maxConcurrent: integer 1–100; default 4 ([source](libs/config/src/env.validator.ts)) |
| `AI_GEMINI_MAX_WAITING` | Feature/runtime | 50 | maxWaiting: integer 1–1000; default 50 ([source](libs/config/src/env.validator.ts)) |
| `AI_GEMINI_PROJECT_SCOPE` | Feature/runtime | shared-default-project | Shared nonsecret provider project scope ([source](libs/config/src/env.validator.ts)) |
| `AI_GEMINI_REQUESTS_PER_MINUTE` | Feature/runtime | 0 (unconfigured/provider metadata) | requestsPerMinute: integer 0–9007199254740991; default 0 ([source](libs/config/src/env.validator.ts)) |
| `AI_GRADING_MAX_CONCURRENT` | Feature/runtime | 4 | Speaking/Writing grading concurrency only (1–100); Azure remains capped at 10 ([source](libs/config/src/env.validator.ts)) |
| `AI_GROQ_INPUT_TOKENS_PER_MINUTE` | Feature/runtime | 0 (unconfigured) | inputTokensPerMinute: integer 0–9007199254740991; default 0 ([source](libs/config/src/env.validator.ts)) |
| `AI_GROQ_MAX_CONCURRENT` | Feature/runtime | 4 | maxConcurrent: integer 1–100; default 4 ([source](libs/config/src/env.validator.ts)) |
| `AI_GROQ_MAX_WAITING` | Feature/runtime | 50 | maxWaiting: integer 1–1000; default 50 ([source](libs/config/src/env.validator.ts)) |
| `AI_GROQ_PROJECT_SCOPE` | Feature/runtime | shared-default-project | Shared nonsecret provider project scope ([source](libs/config/src/env.validator.ts)) |
| `AI_GROQ_REQUESTS_PER_MINUTE` | Feature/runtime | 0 (unconfigured/provider metadata) | requestsPerMinute: integer 0–9007199254740991; default 0 ([source](libs/config/src/env.validator.ts)) |
| `AI_LIGHT_MAX_CONCURRENT` | Feature/runtime | 4 | Independent concurrency for other AI tasks (1–100) ([source](libs/config/src/env.validator.ts)) |
| `AI_PROVIDER` | Feature/runtime | No universal default documented | AI provider choice (gemini or groq) ([source](apps/practice-service/src/modules/core/services/dashboard-diagnosis.service.ts)) |
| `AI_SERVICE_HOST` | progress-service, ai-service | No universal default documented | AI service host ([source](libs/config/ports.config.ts)) |
| `AI_SERVICE_PORT` | progress-service, ai-service | No universal default documented | AI service port ([source](libs/config/ports.config.ts)) |
| `AI_VERIFICATION_API_KEY` | Feature/runtime | No universal default documented | Gemini Verification API Key for secondary passes ([source](libs/config/ports.config.ts)) |
| `AI_VERIFICATION_MODEL` | Feature/runtime | No universal default documented | Gemini Verification Model for secondary passes ([source](libs/config/ports.config.ts)) |
| `API_GATEWAY_HOST` | api-gateway | No universal default documented | Gateway host ([source](libs/config/ports.config.ts)) |
| `API_GATEWAY_PORT` | api-gateway | No universal default documented | Gateway port ([source](libs/config/ports.config.ts)) |
| `API_GATEWAY_URL` | progress-service | No universal default documented | API Gateway public URL ([source](libs/common/src/media-reference.module.ts)) |
| `AUTH_SERVICE_HOST` | auth-service | No universal default documented | Service host ([source](libs/config/ports.config.ts)) |
| `AUTH_SERVICE_PORT` | auth-service | No universal default documented | Service port ([source](libs/config/ports.config.ts)) |
| `AZURE_SPEECH_ENABLED` | Feature/runtime | No universal default documented | Enable Azure Speech Services for pronunciation scoring ([source](libs/config/src/env.validator.ts)) |
| `AZURE_SPEECH_ENABLE_PROSODY` | Feature/runtime | No universal default documented | Enable prosody assessment in Azure Speech ([source](libs/config/src/env.validator.ts)) |
| `AZURE_SPEECH_ESTIMATED_USD_PER_HOUR` | Feature/runtime | No universal default documented | Estimated Azure Speech USD cost per audio hour ([source](libs/config/src/env.validator.ts)) |
| `AZURE_SPEECH_KEY` | Feature/runtime | No universal default documented | Azure Cognitive Services Speech Key ([source](libs/config/src/env.validator.ts)) |
| `AZURE_SPEECH_LOCALE` | Feature/runtime | No universal default documented | Azure Speech recognition locale (e.g. en-US) ([source](libs/config/src/env.validator.ts)) |
| `AZURE_SPEECH_MAX_CONCURRENT` | Feature/runtime | Derived from grading capacity; capped at 10 | Maximum concurrent Azure Speech leases ([source](libs/config/src/env.validator.ts)) |
| `AZURE_SPEECH_REGION` | Feature/runtime | No universal default documented | Azure Speech Region (e.g. japanwest) ([source](libs/config/src/env.validator.ts)) |
| `AZURE_SPEECH_TIMEOUT_MS` | Feature/runtime | 90000 ms; bounded to 15000–180000 ms | Azure Speech timeout in milliseconds ([source](apps/ai-service/src/services/azure-speech.service.ts)) |
| `BETTERSTACK_COLLECTION` | Feature/runtime | No universal default documented | BetterStack SQL collection / database ([source](libs/config/src/env.validator.ts)) |
| `BETTERSTACK_INGEST_HOST` | Feature/runtime | No universal default documented | Better Stack ingestion host ([source](libs/config/src/env.validator.ts)) |
| `BETTERSTACK_SOURCE_TOKEN` | Feature/runtime | No universal default documented | Better Stack source token for cloud logging ([source](libs/config/src/env.validator.ts)) |
| `BETTERSTACK_SQL_HOST` | Feature/runtime | No universal default documented | BetterStack SQL endpoint for live telemetry ([source](libs/config/src/env.validator.ts)) |
| `BETTERSTACK_SQL_PASS` | Feature/runtime | No universal default documented | BetterStack SQL password ([source](libs/config/src/env.validator.ts)) |
| `BETTERSTACK_SQL_USER` | Feature/runtime | No universal default documented | BetterStack SQL user ([source](libs/config/src/env.validator.ts)) |
| `CALIBRATION_ANCHORS_CACHE_TTL_SEC` | Feature/runtime | 21600 seconds | Redis cache TTL for calibration anchors ([source](apps/ai-service/src/services/calibration-anchor.service.ts)) |
| `CALIBRATION_ANCHORS_ENABLED` | Feature/runtime | true | Enable structured calibration anchors in Writing/Speaking prompts ([source](apps/ai-service/src/services/calibration-anchor.service.ts)) |
| `COMMUNITY_SERVICE_HOST` | community-service | No universal default documented | Service host ([source](libs/config/ports.config.ts)) |
| `COMMUNITY_SERVICE_PORT` | community-service | No universal default documented | Service port ([source](libs/config/ports.config.ts)) |
| `CORS_ORIGINS` | Feature/runtime | No universal default documented | Allowed CORS origins ([source](libs/config/ports.config.ts)) |
| `COURSE_SERVICE_HOST` | course-service, progress-service | No universal default documented | Service host ([source](libs/config/ports.config.ts)) |
| `COURSE_SERVICE_PORT` | course-service, progress-service | No universal default documented | Service port ([source](libs/config/ports.config.ts)) |
| `DISCOVERY_SERVER_HOST` | discovery-server | No universal default documented | Discovery server host ([source](libs/config/ports.config.ts)) |
| `DISCOVERY_SERVER_PORT` | discovery-server | No universal default documented | Discovery server port ([source](libs/config/ports.config.ts)) |
| `DISCOVERY_TTL` | Feature/runtime | No universal default documented | Discovery TTL ([source](libs/config/ports.config.ts)) |
| `DISCOVERY_URL` | auth-service, user-service, course-service, practice-service, exam-service, progress-service, notification-service, ai-service, vocabulary-service, media-service, community-service, api-gateway | No universal default documented | Discovery server URL ([source](libs/config/ports.config.ts)) |
| `EXAM_SERVICE_HOST` | exam-service | No universal default documented | Service host ([source](libs/config/ports.config.ts)) |
| `EXAM_SERVICE_PORT` | exam-service | No universal default documented | Service port ([source](libs/config/ports.config.ts)) |
| `FFMPEG_PATH` | Feature/runtime | No universal default documented | Optional custom ffmpeg binary path for audio decoding ([source](libs/config/src/env.validator.ts)) |
| `FRONTEND_URL` | Feature/runtime | No universal default documented | Frontend web application URL ([source](libs/config/ports.config.ts)) |
| `GEMINI_API_KEY` | Feature/runtime | No universal default documented | Gemini Cloud API Key ([source](libs/config/ports.config.ts)) |
| `GEMINI_MODEL` | Feature/runtime | No universal default documented | Gemini model name ([source](apps/practice-service/src/modules/core/services/dashboard-diagnosis.service.ts)) |
| `GOOGLE_ANDROID_CLIENT_ID` | Feature/runtime | No universal default documented | google android client id ([source](libs/config/ports.config.ts)) |
| `GOOGLE_CLIENT_ID` | Feature/runtime | No universal default documented | Google OAuth Client ID ([source](libs/config/ports.config.ts)) |
| `GOOGLE_CLIENT_SECRET` | Feature/runtime | No universal default documented | Google OAuth Client Secret ([source](libs/config/ports.config.ts)) |
| `GOOGLE_IOS_CLIENT_ID` | Feature/runtime | No universal default documented | Google OAuth iOS Client ID ([source](libs/config/ports.config.ts)) |
| `GROQ_API_KEY` | Feature/runtime | No universal default documented | Groq Cloud API Key ([source](libs/config/ports.config.ts)) |
| `GROQ_MODEL` | Feature/runtime | No universal default documented | Groq Model ([source](apps/practice-service/src/modules/core/services/dashboard-diagnosis.service.ts)) |
| `INTERNAL_GATEWAY_SECRET` | auth-service, user-service, course-service, practice-service, exam-service, progress-service, notification-service, ai-service, vocabulary-service, media-service, community-service, api-gateway | No universal default documented | Internal secret for microservices communication ([source](libs/config/src/env.validator.ts)) |
| `JEST_WORKER_ID` | Feature/runtime | No universal default documented | jest worker id ([source](apps/ai-service/src/services/writing-grammar-checker.service.ts)) |
| `JWT_ACCESS_EXPIRES_IN` | Feature/runtime | No universal default documented | Access token expiry ([source](libs/config/ports.config.ts)) |
| `JWT_ACCESS_SECRET` | auth-service, practice-service, progress-service | No universal default documented | JWT access token secret ([source](libs/config/ports.config.ts)) |
| `JWT_REFRESH_EXPIRES_IN` | Feature/runtime | No universal default documented | Refresh token expiry ([source](libs/config/ports.config.ts)) |
| `JWT_REFRESH_SECRET` | auth-service | No universal default documented | JWT refresh token secret ([source](libs/config/ports.config.ts)) |
| `MAIL_FROM` | Feature/runtime | No universal default documented | Default sender address ([source](libs/config/ports.config.ts)) |
| `MAIL_HOST` | Feature/runtime | No universal default documented | SMTP host ([source](libs/config/ports.config.ts)) |
| `MAIL_PASS` | Feature/runtime | No universal default documented | SMTP password ([source](libs/config/ports.config.ts)) |
| `MAIL_PORT` | Feature/runtime | No universal default documented | SMTP port ([source](libs/config/ports.config.ts)) |
| `MAIL_USER` | Feature/runtime | No universal default documented | SMTP username/email ([source](libs/config/ports.config.ts)) |
| `MEDIA_SERVICE_HOST` | media-service | No universal default documented | Service host ([source](libs/config/ports.config.ts)) |
| `MEDIA_SERVICE_PORT` | media-service | No universal default documented | Service port ([source](libs/config/ports.config.ts)) |
| `MOBILE_ANDROID_DOWNLOAD_URL` | Feature/runtime | No universal default documented | Android APK / Play Store download URL ([source](libs/config/ports.config.ts)) |
| `MOBILE_FORCE_UPDATE` | Feature/runtime | No universal default documented | Whether mobile app must force update ([source](libs/config/ports.config.ts)) |
| `MOBILE_IOS_DOWNLOAD_URL` | Feature/runtime | No universal default documented | iOS TestFlight / App Store download URL ([source](libs/config/ports.config.ts)) |
| `MOBILE_LATEST_VERSION` | Feature/runtime | No universal default documented | Latest released mobile app version ([source](libs/config/ports.config.ts)) |
| `MOBILE_MIN_VERSION` | Feature/runtime | No universal default documented | Minimum supported mobile app version ([source](libs/config/ports.config.ts)) |
| `MONGODB_URI_AI` | ai-service | No universal default documented | MongoDB connection URI ([source](libs/config/ports.config.ts)) |
| `MONGODB_URI_AUTH` | auth-service | No universal default documented | MongoDB connection URI ([source](libs/config/ports.config.ts)) |
| `MONGODB_URI_COMMUNITY` | community-service | No universal default documented | MongoDB connection URI ([source](libs/config/ports.config.ts)) |
| `MONGODB_URI_COURSE` | course-service | No universal default documented | MongoDB connection URI ([source](libs/config/ports.config.ts)) |
| `MONGODB_URI_EXAM` | exam-service | No universal default documented | MongoDB connection URI ([source](libs/config/ports.config.ts)) |
| `MONGODB_URI_MEDIA` | media-service | No universal default documented | MongoDB connection URI ([source](libs/config/ports.config.ts)) |
| `MONGODB_URI_NOTIFICATION` | notification-service | No universal default documented | MongoDB connection URI ([source](libs/config/ports.config.ts)) |
| `MONGODB_URI_PRACTICE` | practice-service | No universal default documented | MongoDB connection URI ([source](libs/config/ports.config.ts)) |
| `MONGODB_URI_PROGRESS` | progress-service | No universal default documented | MongoDB connection URI ([source](libs/config/ports.config.ts)) |
| `MONGODB_URI_USER` | user-service | No universal default documented | MongoDB connection URI ([source](libs/config/ports.config.ts)) |
| `MONGODB_URI_VOCABULARY` | vocabulary-service | No universal default documented | MongoDB connection URI ([source](libs/config/ports.config.ts)) |
| `NODE_ENV` | Feature/runtime | No universal default documented | Runtime environment (development, production) ([source](apps/ai-service/src/services/writing-grammar-checker.service.ts)) |
| `NOTIFICATION_SERVICE_HOST` | notification-service | No universal default documented | Service host ([source](libs/config/ports.config.ts)) |
| `NOTIFICATION_SERVICE_PORT` | notification-service | No universal default documented | Service port ([source](libs/config/ports.config.ts)) |
| `PIPER_COMMAND` | Feature/runtime | No universal default documented | piper command ([source](libs/config/src/env.validator.ts)) |
| `PM2_GATEWAY_INSTANCES` | Feature/runtime | 2 | pm2 gateway instances ([source](ecosystem.config.js)) |
| `PM2_PRACTICE_INSTANCES` | Feature/runtime | 2 | pm2 practice instances ([source](ecosystem.config.js)) |
| `POSTHOG_HOST` | Feature/runtime | No universal default documented | PostHog host URL ([source](libs/config/src/env.validator.ts)) |
| `POSTHOG_PERSONAL_API_KEY` | Feature/runtime | No universal default documented | PostHog personal API key for analytics ([source](libs/config/src/env.validator.ts)) |
| `POSTHOG_PROJECT_ID` | Feature/runtime | No universal default documented | PostHog project ID ([source](libs/config/src/env.validator.ts)) |
| `PRACTICE_SERVICE_HOST` | practice-service | No universal default documented | Service host ([source](libs/config/ports.config.ts)) |
| `PRACTICE_SERVICE_PORT` | practice-service | No universal default documented | Service port ([source](libs/config/ports.config.ts)) |
| `PROGRESS_SERVICE_HOST` | progress-service | No universal default documented | Service host ([source](libs/config/ports.config.ts)) |
| `PROGRESS_SERVICE_PORT` | progress-service | No universal default documented | Service port ([source](libs/config/ports.config.ts)) |
| `R2_ACCESS_KEY_ID` | media-service | No universal default documented | Cloudflare R2 Access Key ID ([source](libs/config/ports.config.ts)) |
| `R2_ACCOUNT_ID` | media-service | No universal default documented | Cloudflare R2 Account ID ([source](libs/config/ports.config.ts)) |
| `R2_BUCKET_NAME` | media-service | No universal default documented | Cloudflare R2 Bucket Name ([source](libs/config/ports.config.ts)) |
| `R2_PUBLIC_URL` | media-service, api-gateway | No universal default documented | Cloudflare R2 Public URL ([source](libs/common/src/media-reference.module.ts)) |
| `R2_SECRET_ACCESS_KEY` | media-service | No universal default documented | Cloudflare R2 Secret Access Key ([source](libs/config/ports.config.ts)) |
| `RABBITMQ_URL` | auth-service, user-service, course-service, practice-service, exam-service, progress-service, notification-service, ai-service, vocabulary-service, media-service, community-service, api-gateway | No universal default documented | RabbitMQ connection URL ([source](libs/config/ports.config.ts)) |
| `REDIS_URL` | auth-service, user-service, course-service, practice-service, exam-service, progress-service, notification-service, ai-service, vocabulary-service, media-service, community-service, api-gateway, discovery-server | No universal default documented | Redis connection URL ([source](libs/config/ports.config.ts)) |
| `SEPAY_ACCOUNT_NAME` | user-service | No universal default documented | SePay bank account holder name ([source](libs/config/ports.config.ts)) |
| `SEPAY_ACCOUNT_NUMBER` | user-service | No universal default documented | SePay bank account number ([source](libs/config/ports.config.ts)) |
| `SEPAY_API_KEY` | user-service | No universal default documented | SePay webhook API key ([source](libs/config/ports.config.ts)) |
| `SEPAY_BANK_CODE` | user-service | No universal default documented | SePay bank code ([source](libs/config/ports.config.ts)) |
| `SEPAY_BANK_NAME` | user-service | No universal default documented | SePay bank name ([source](libs/config/ports.config.ts)) |
| `SPEAKING_AUDIO_QUALITY_GATE_ENABLED` | Feature/runtime | No universal default documented | Enable PCM VAD/SNR/clipping audio quality gate before Azure Speech (default true) ([source](libs/config/src/env.validator.ts)) |
| `SPEAKING_AZURE_TURN_CONCURRENCY` | Feature/runtime | No universal default documented | Optional Speaking scheduling override; constrained by shared provider capacity ([source](libs/config/src/env.validator.ts)) |
| `SPEAKING_GRADING_MAX_WORKERS` | Feature/runtime | No universal default documented | Optional Speaking scheduling override; constrained by shared provider capacity ([source](libs/config/src/env.validator.ts)) |
| `SPEAKING_MULTIMODAL_UNCLEAR_VERIFY_ENABLED` | Feature/runtime | No universal default documented | Enable multimodal audio verification for low-confidence/unclear UNSCRIPTED speaking (default true) ([source](libs/config/src/env.validator.ts)) |
| `TTS_MODELS_PATH` | Feature/runtime | No universal default documented | tts models path ([source](libs/config/src/env.validator.ts)) |
| `USER_SERVICE_HOST` | user-service, progress-service | No universal default documented | Service host ([source](libs/config/ports.config.ts)) |
| `USER_SERVICE_PORT` | user-service, progress-service | No universal default documented | Service port ([source](libs/config/ports.config.ts)) |
| `VOCABULARY_SERVICE_HOST` | vocabulary-service | No universal default documented | Service host ([source](libs/config/ports.config.ts)) |
| `VOCABULARY_SERVICE_PORT` | vocabulary-service | No universal default documented | Service port ([source](libs/config/ports.config.ts)) |
| `WHISPER_PORT` | Feature/runtime | No universal default documented | whisper port ([source](libs/config/ports.config.ts)) |
| `WHISPER_URL` | Feature/runtime | No universal default documented | Whisper STT service URL ([source](apps/ai-service/src/services/ai-evaluation.service.ts)) |
| `WRITING_GEC_ENABLED` | Feature/runtime | No universal default documented | Enable in-process Harper WASM Writing GEC pre-check (default true) ([source](libs/config/src/env.validator.ts)) |

Optional validator flags are not a promise that a feature works without its credentials. In particular, configure JWT expirations, the gateway JWT secret/CORS origins, AI model/provider access, mail delivery and any enabled telemetry integration. The database/provider administration screens may persist configuration in addition to environment settings.

## Gateway endpoint reference

This inventory expands literal route aliases from gateway controller decorators. Paths are rooted at the gateway origin. `JWT` routes pass the global identity and role guards; `Public` routes can still perform handler-level verification (for example payment callbacks, docs login, or signed media). `Dynamic/allowlist` refers to the exact behavior of RolesGuard described above, not a permission grant to every user. Explicit role gates are shown separately. Body contracts and query validation should be checked in the linked controller and its forwarded DTO/service; generic forwarding bodies are not a complete OpenAPI schema.

### AiGatewayController

[Controller source](apps/api-gateway/src/controllers/ai-gateway.controller.ts).

| Method | Endpoint | Operation and input | Authentication | Role / permission gate |
| --- | --- | --- | --- | --- |
| GET | `/ai/quota` | get Ai Quota | JWT | Dynamic/allowlist |
| GET | `/ai/admin/performance-logs` | performance Logs; query: `query` | JWT | ADMIN |
| POST | `/ai/admin/performance-logs/:executionId/review` | performance Teacher Review; body: `Record<string, unknown>` | JWT | ADMIN |
| GET | `/ai/admin/usage-logs` | usage Logs; query: `query` | JWT | ADMIN |
| GET | `/ai/admin/azure-speech/usage-logs` | azure Speech Usage Logs; query: `query` | JWT | ADMIN |
| GET | `/ai/analytics/metrics` | get Ai Analytics Metrics | Public | Handler checks |
| POST | `/ai/chat` | chat With Ai; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| POST | `/ai/generate` | generate Ai Text; body: `Record<string, unknown>` | JWT | ADMIN |
| POST | `/ai/evaluations/evaluate` | evaluate Ai Submission; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| POST | `/ai/evaluations/explain-test-errors` | explain Test Errors; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| GET | `/ai/writing/daily-prompt` | get Daily Journal Prompt | JWT | Dynamic/allowlist |
| POST | `/ai/teacher/generate-quiz` | generate Quiz For Teacher; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| POST | `/ai/generate-topic-questions` | generate Topic Questions; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| GET | `/ai/evaluations/my` | get My Ai Evaluations; query: `query` | JWT | Dynamic/allowlist |
| POST | `/ai/translations/translate` | translate Ai Text; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| GET | `/ai/translations/my` | get My Ai Translations | JWT | Dynamic/allowlist |
| POST | `/ai/chat/sessions` | create Ai Chat Session; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| GET | `/ai/chat/sessions/my` | get My Ai Chat Sessions | JWT | Dynamic/allowlist |
| POST | `/ai/chat/sessions/messages` | send Ai Chat Message; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| GET | `/ai/chat/sessions/:id/messages` | get Ai Session Messages | JWT | Dynamic/allowlist |
| GET | `/ai/learning-profile/my` | get My Ai Learning Profile | JWT | Dynamic/allowlist |
| GET | `/ai/quotas/my` | get My Ai Quota | JWT | Dynamic/allowlist |
| POST | `/ai/feedback` | submit Ai Feedback; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| GET | `/ai/models` | get Ai Models | JWT | ADMIN |
| POST | `/ai/models` | create Ai Model; body: `Record<string, unknown>` | JWT | ADMIN |
| GET | `/ai/prompts` | get Ai Prompts | JWT | ADMIN |
| POST | `/ai/prompts` | create Ai Prompt; body: `Record<string, unknown>` | JWT | ADMIN |
| GET | `/ai/admin/config/provider` | get Ai Provider Config | JWT | ADMIN |
| PUT | `/ai/admin/config/provider` | update Ai Provider Config; body: `Record<string, unknown>` | JWT | ADMIN |
| GET | `/ai/admin/config/free-limits` | get Ai Free Tier Limits | JWT | ADMIN |
| PUT | `/ai/admin/config/free-limits` | update Ai Free Tier Limits; body: `Record<string, unknown>` | JWT | ADMIN |
| GET | `/ai/admin/users/:userId/quota` | get Admin User Quota | JWT | ADMIN |
| PUT | `/ai/admin/users/:userId/quota` | update Admin User Quota; body: `Record<string, unknown>` | JWT | ADMIN |
| POST | `/ai/admin/users/:userId/quota/reset` | reset User Quota | JWT | ADMIN |
| POST | `/ai/admin/quotas/reset-all` | reset All Quotas | JWT | ADMIN |

### AuthGatewayController

[Controller source](apps/api-gateway/src/controllers/auth-gateway.controller.ts).

| Method | Endpoint | Operation and input | Authentication | Role / permission gate |
| --- | --- | --- | --- | --- |
| POST | `/auth/register` | register; body: `Record<string, unknown>` | Public | Handler checks |
| POST | `/auth/verify-email-otp` | verify Email Otp; body: `Record<string, unknown>` | Public | Handler checks |
| POST | `/auth/verify-email-token` | verify Email Token; body: `Record<string, unknown>` | Public | Handler checks |
| POST | `/auth/resend-verification-otp` | resend Verification Otp; body: `Record<string, unknown>` | Public | Handler checks |
| POST | `/auth/login` | login; body: `Record<string, unknown>` | Public | Handler checks |
| POST | `/auth/social-login` | social Login; body: `Record<string, unknown>` | Public | Handler checks |
| POST | `/auth/refresh-token` | refresh Token | Public | Handler checks |
| POST | `/auth/logout` | logout | Public | Handler checks |
| POST | `/auth/forgot-password` | forgot Password; body: `Record<string, unknown>` | Public | Handler checks |
| POST | `/auth/reset-password` | reset Password; body: `Record<string, unknown>` | Public | Handler checks |
| POST | `/auth/change-password/:userId` | change Password; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| GET | `/auth/session-status` | get Session Status | JWT | Dynamic/allowlist |
| GET | `/auth/me` | get Me | JWT | Dynamic/allowlist |
| POST | `/auth/admin/users` | create Admin User; body: `Record<string, unknown>` | JWT | ADMIN |
| POST | `/auth/admin/users/:userId/update` | update Admin User; body: `Record<string, unknown>` | JWT | ADMIN |
| DELETE | `/auth/account` | delete My Account | JWT | Dynamic/allowlist |
| GET (SSE) | `/auth/session-stream` | session Stream | Public | Handler checks |

### CommunityGatewayController

[Controller source](apps/api-gateway/src/controllers/community-gateway.controller.ts).

| Method | Endpoint | Operation and input | Authentication | Role / permission gate |
| --- | --- | --- | --- | --- |
| GET | `/community/eligibility` | check Eligibility | JWT | Dynamic/allowlist |
| GET | `/community/room` | get Room | Public | Handler checks |
| PUT | `/community/room/settings` | update Room Settings; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| PATCH | `/community/room/title` | update Room Title; body: `Record<string, unknown>` | JWT | ADMIN |
| GET | `/community/messages` | get Messages; query: `limit`, `before_id`, `order` | Public | Handler checks |
| GET | `/community/messages/pinned` | get Pinned Messages | Public | Handler checks |
| DELETE | `/community/messages/:id` | delete Message | JWT | Dynamic/allowlist |
| POST | `/community/messages/:id/pin` | pin Message | JWT | ADMIN, INSTRUCTOR |
| POST | `/community/messages/:id/unpin` | unpin Message | JWT | ADMIN, INSTRUCTOR |
| POST | `/community/messages/:id/reactions` | toggle Reaction; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| POST | `/community/moderators` | set Moderator; body: `Record<string, unknown>` | JWT | ADMIN |
| DELETE | `/community/moderators/:userId` | remove Moderator | JWT | ADMIN |
| GET | `/community/moderators` | get Moderators | JWT | ADMIN, INSTRUCTOR |
| GET | `/community/banned-members` | get Banned Members | JWT | ADMIN, INSTRUCTOR |
| POST | `/community/ban` | ban Member; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| POST | `/community/mute` | mute Member; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| POST | `/community/kick` | kick Member; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| POST | `/community/unban/:userId` | unban Member | JWT | ADMIN, INSTRUCTOR |
| POST | `/community/unmute/:userId` | unmute Member | JWT | ADMIN, INSTRUCTOR |

### CourseGatewayController

[Controller source](apps/api-gateway/src/controllers/course-gateway.controller.ts).

| Method | Endpoint | Operation and input | Authentication | Role / permission gate |
| --- | --- | --- | --- | --- |
| POST | `/courses` | create Course; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| GET | `/courses/teacher/my-courses` | get Teacher Courses | JWT | ADMIN, INSTRUCTOR |
| GET | `/courses/admin/qna` | get Admin Course Qn A; query: `query` | JWT | ADMIN, INSTRUCTOR |
| GET | `/courses/test-lock-status/batch` | get Batch Course Test Lock Status; query: `courseIds` | JWT | ADMIN, INSTRUCTOR |
| GET | `/courses/:courseId/test-lock-status` | get Course Test Lock Status; query: `scope` | Public | Handler checks |
| POST | `/courses/:courseId/test-edit-lock` | acquire Course Test Edit Lock; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| DELETE | `/courses/:courseId/test-edit-lock` | release Course Test Edit Lock; query: `scope` | JWT | ADMIN, INSTRUCTOR |
| GET | `/courses/modules/batch` | get Courses Modules Batch; query: `courseIds` | Public | Handler checks |
| PATCH | `/courses/:id/approval-status` | update Course Approval Status; body: `Record<string, unknown>` | JWT | ADMIN |
| GET | `/courses` | get All Courses; query: `query` | Public | Handler checks |
| GET | `/courses/recommendations` | get Recommended Courses; query: `query` | Public | Handler checks |
| GET | `/courses/bestsellers` | get Bestsellers; query: `query` | Public | Handler checks |
| GET | `/courses/cart` | get Cart | JWT | Dynamic/allowlist |
| POST | `/courses/cart/items` | add To Cart; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| DELETE | `/courses/cart/items/:courseId` | remove From Cart | JWT | Dynamic/allowlist |
| DELETE | `/courses/cart/clear` | clear Cart | JWT | Dynamic/allowlist |
| GET | `/courses/wishlist` | get Wishlist | JWT | Dynamic/allowlist |
| POST | `/courses/wishlist/items` | add To Wishlist; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| DELETE | `/courses/wishlist/items/:courseId` | remove From Wishlist | JWT | Dynamic/allowlist |
| POST | `/courses/wishlist/toggle/:courseId` | toggle Wishlist | JWT | Dynamic/allowlist |
| POST | `/courses/:courseId/reviews` | create Course Review; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| GET | `/courses/:courseId/reviews` | get Course Reviews | Public | Handler checks |
| POST | `/courses/:courseId/notes` | create Course Note; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| GET | `/courses/my/notes` | get My Course Notes | JWT | Dynamic/allowlist |
| GET | `/courses/:courseId/notes` | get Course Notes; query: `lesson_id` | JWT | Dynamic/allowlist |
| DELETE | `/courses/notes/:noteId` | delete Course Note | JWT | Dynamic/allowlist |
| POST | `/courses/:courseId/qna` | create Course Qn A; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| GET | `/courses/:courseId/qna` | get Course Qn A; query: `lesson_id` | Public | Handler checks |
| POST | `/courses/qna/:qnaId/answers` | add Qn AAnswer; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| DELETE | `/courses/qna/:qnaId` | delete Qn A | JWT | ADMIN, INSTRUCTOR |
| POST | `/courses/qna/:qnaId/upvote` | toggle Qn AUpvote | JWT | Dynamic/allowlist |
| POST | `/courses/:courseId/enroll` | enroll Course | JWT | Dynamic/allowlist |
| DELETE | `/courses/:courseId/enroll` | unenroll Course | JWT | Dynamic/allowlist |
| GET | `/courses/my/enrolled` | get My Enrolled Courses | JWT | Dynamic/allowlist |
| GET | `/courses/:courseId/enrollment-status` | get Enrollment Status | JWT | Dynamic/allowlist |
| GET | `/courses/:id` | get Course By Id; query: `sanitize` | Public | Handler checks |
| GET | `/courses/:id/curriculum` | get Course Curriculum; query: `sanitize` | Public | Handler checks |
| PUT | `/courses/:id` | update Course; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| DELETE | `/courses/:id` | delete Course | JWT | ADMIN, INSTRUCTOR |
| POST | `/courses/:courseId/modules` | create Module; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| GET | `/courses/:courseId/modules` | get Course Modules | Public | Handler checks |
| DELETE | `/courses/modules/:moduleId` | delete Module | JWT | ADMIN, INSTRUCTOR |
| PUT | `/courses/modules/:moduleId` | update Module; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| POST | `/courses/:courseId/modules/:moduleId/lessons` | create Lesson; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| GET | `/courses/modules/:moduleId/lessons` | get Module Lessons | Public | Handler checks |
| GET | `/courses/lessons/:lessonId` | get Course Lesson By Id | JWT | Dynamic/allowlist |
| PUT | `/courses/lessons/:lessonId` | update Course Lesson; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| DELETE | `/courses/lessons/:lessonId` | delete Course Lesson | JWT | ADMIN, INSTRUCTOR |
| POST | `/courses/lessons/:lessonId/complete` | complete Course Lesson; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |

### ExamGatewayController

[Controller source](apps/api-gateway/src/controllers/exam-gateway.controller.ts).

| Method | Endpoint | Operation and input | Authentication | Role / permission gate |
| --- | --- | --- | --- | --- |
| POST | `/exams` | create Exam; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| GET | `/exams` | get All Exams; query: `query` | Public | Handler checks |
| GET | `/exams/parts` | get Toeic Parts | Public | Handler checks |
| POST | `/exams/parts` | create Toeic Part; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| POST | `/exams/passages` | create Toeic Passage; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| POST | `/exams/questions` | create Toeic Question; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| POST | `/exams/:id/questions` | add Questions To Exam; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| GET | `/exams/:id/lock-status` | get Exam Lock Status | Public | Handler checks |
| POST | `/exams/:id/edit-lock` | acquire Exam Edit Lock | JWT | ADMIN, INSTRUCTOR |
| DELETE | `/exams/:id/edit-lock` | release Exam Edit Lock | JWT | ADMIN, INSTRUCTOR |
| GET | `/exams/analytics/overview` | get Exam Analytics Overview | Public | Handler checks |
| GET | `/exams/:id` | get Exam By Id | Public | Handler checks |
| PUT | `/exams/:id` | update Exam; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| DELETE | `/exams/:id` | delete Exam | JWT | ADMIN, INSTRUCTOR |
| POST | `/exams/:id/start` | start Exam Attempt; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| POST | `/exams/attempts/:attemptId/submit` | submit Exam Attempt; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| PUT | `/exams/attempts/:attemptId/sync-answers` | sync Exam Answers; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| GET | `/exams/:id/active` | get Active Exam Attempt | JWT | Dynamic/allowlist |
| GET | `/exams/attempts/:attemptId/result` | get Exam Attempt Result | JWT | Dynamic/allowlist |
| GET | `/exams/profile/my` | get My Exam Profile | JWT | Dynamic/allowlist |
| GET | `/exams/admin/placement-attempts` | get Admin Placement Attempts; query: `query` | JWT | ADMIN, INSTRUCTOR |
| GET | `/exams/admin/toeic-attempts` | get Admin Toeic Attempts; query: `query` | JWT | ADMIN, INSTRUCTOR |
| GET | `/exams/admin/attempts/:attemptId/result` | get Admin Attempt Result | JWT | ADMIN, INSTRUCTOR |
| GET | `/exams/admin/users/:userId/attempts` | get Admin User Attempts | JWT | ADMIN, INSTRUCTOR |
| PUT | `/exams/admin/attempts/:attemptId/score` | update Admin Attempt Score; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| GET | `/exams/attempts/history` | get My Exam Attempts | JWT | Dynamic/allowlist |

### GatewayRootController

[Controller source](apps/api-gateway/src/controllers/gateway-root.controller.ts).

| Method | Endpoint | Operation and input | Authentication | Role / permission gate |
| --- | --- | --- | --- | --- |
| GET | `/` | get Landing Page | Public | Handler checks |
| GET | `/favicon.ico` | get Favicon | Public | Handler checks |
| GET | `/assets/lingosphere-logo.png` | get Favicon | Public | Handler checks |
| GET | `/health` | health Check | Public | Handler checks |
| GET | `/system/health` | health Check | Public | Handler checks |
| GET | `/discovery` | get Discovery | Public | Handler checks |
| GET | `/system/discovery` | get Discovery | Public | Handler checks |
| GET | `/system/app-version` | get App Version; query: `platform` | Public | Handler checks |
| GET | `/api/system/app-version` | get App Version; query: `platform` | Public | Handler checks |
| GET | `/api/docs/login` | get Docs Login Page | Public | Handler checks |
| POST | `/api/docs/login` | handle Docs Login; body: `Record<string, string>` | Public | Handler checks |
| GET | `/api/docs/logout` | handle Docs Logout | Public | Handler checks |

### GrammarTheoryGatewayController

[Controller source](apps/api-gateway/src/controllers/grammar-theory-gateway.controller.ts).

| Method | Endpoint | Operation and input | Authentication | Role / permission gate |
| --- | --- | --- | --- | --- |
| GET | `/practice/grammar/theory/:slug/topics` | get Targets | JWT | Dynamic/allowlist |
| POST | `/practice/grammar/theory/:slug/sessions` | start; body: `StartTheoryPracticeDto` | JWT | Dynamic/allowlist |

### MediaGatewayController

[Controller source](apps/api-gateway/src/controllers/media-gateway.controller.ts).

| Method | Endpoint | Operation and input | Authentication | Role / permission gate |
| --- | --- | --- | --- | --- |
| POST | `/media/complete` | complete Upload; body: `{ media_id: string }` | JWT | Dynamic/allowlist |
| GET | `/media/admin/library` | library; query: `query` | JWT | ADMIN, INSTRUCTOR |
| GET | `/media/stream/*` | stream Media | Public | Handler checks |
| OPTIONS | `/media/stream/*` | handle Stream Options | Public | Handler checks |
| POST | `/media/upload` | upload Media; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| POST | `/media/presigned-url` | get Presigned Upload Url; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| POST | `/media/confirm` | confirm Media; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| POST | `/media/cleanup-temp` | cleanup Temp Media; body: `Record<string, unknown>` | JWT | ADMIN |
| GET | `/media/files/:id` | get Media File By Id | Public | Handler checks |
| DELETE | `/media/files/:id` | delete Media File | JWT | Dynamic/allowlist |
| POST | `/media/pronunciations` | create Audio Pronunciation; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| GET | `/media/pronunciations/by-source` | get Pronunciations By Source; query: `query` | Public | Handler checks |
| POST | `/media/tts/generate` | generate Tts; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| POST | `/media/collections` | create Media Collection; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| GET | `/media/collections` | get All Media Collections; query: `query` | Public | Handler checks |
| GET | `/media/collections/:id` | get Media Collection By Id | Public | Handler checks |
| POST | `/media/collections/:id/files` | add Files To Media Collection; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| GET | `/media/storage/usage` | get Media Storage Usage Direct | JWT | ADMIN |
| GET | `/media/storage-usage` | get Media Storage Usage | JWT | ADMIN |
| GET | `/media/storage/quota` | get My Storage Quota | JWT | Dynamic/allowlist |
| POST | `/media/practice/audio/generate` | generate Practice Audio; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |

### NotificationGatewayController

[Controller source](apps/api-gateway/src/controllers/notification-gateway.controller.ts).

| Method | Endpoint | Operation and input | Authentication | Role / permission gate |
| --- | --- | --- | --- | --- |
| GET | `/notifications/my` | get My Notifications; query: `is_read`, `category` | JWT | Dynamic/allowlist |
| POST | `/notifications` | create Notification; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| PUT | `/notifications/:id/read` | mark Notification As Read; query: `is_read`; body: `{ is_read?: boolean }` | JWT | Dynamic/allowlist |
| PUT | `/notifications/my/read-all` | mark All Notifications As Read | JWT | Dynamic/allowlist |
| DELETE | `/notifications/my/clear-all` | clear All Notifications | JWT | Dynamic/allowlist |
| PUT | `/notifications/:id/pin` | toggle Pin Notification; body: `{ is_pinned: boolean; replace_notification_id?: string }` | JWT | ADMIN, INSTRUCTOR |
| DELETE | `/notifications/:id` | delete Notification | JWT | Dynamic/allowlist |
| GET | `/notifications/preferences/my` | get My Preferences | JWT | Dynamic/allowlist |
| PUT | `/notifications/preferences/my` | update My Preferences; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| POST | `/notifications/devices/register` | register Device; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| DELETE | `/notifications/devices/:deviceId` | unregister Device | JWT | Dynamic/allowlist |
| POST | `/notifications/templates` | create Template; body: `Record<string, unknown>` | JWT | ADMIN |
| GET | `/notifications/templates` | get All Templates | JWT | ADMIN |
| POST | `/notifications/campaigns` | create Campaign; body: `Record<string, unknown>` | JWT | ADMIN |
| POST | `/notifications/cron/run-daily-reminders` | trigger Daily Reminders; body: `Record<string, unknown>` | JWT | ADMIN |
| GET | `/notifications/admin/learners/:userId/reminders` | get Learner Reminders; query: `course_id` | JWT | ADMIN, INSTRUCTOR |

### PermissionGatewayController

[Controller source](apps/api-gateway/src/controllers/permission-gateway.controller.ts).

| Method | Endpoint | Operation and input | Authentication | Role / permission gate |
| --- | --- | --- | --- | --- |
| POST | `/permissions/sync` | sync Permissions From Backend | JWT | ADMIN |
| GET | `/permissions` | get All Permissions; query: `query` | JWT | ADMIN |
| GET | `/permissions/:id` | get Permission By Id | JWT | ADMIN |
| PUT | `/permissions/:id` | update Permission; body: `UpdatePermissionDto` | JWT | ADMIN |
| DELETE | `/permissions/:id` | delete Permission | JWT | ADMIN |

### PracticeGatewayController

[Controller source](apps/api-gateway/src/controllers/practice-gateway.controller.ts).

| Method | Endpoint | Operation and input | Authentication | Role / permission gate |
| --- | --- | --- | --- | --- |
| GET | `/practice/admin/grammar/tree` | tree Admin Grammar | JWT | ADMIN, INSTRUCTOR |
| GET | `/practice/admin/grammar/:kind` | list Admin Grammar; query: `query` | JWT | ADMIN, INSTRUCTOR |
| GET | `/practice/admin/grammar/:kind/:id` | get Admin Grammar; query: `query` | JWT | ADMIN, INSTRUCTOR |
| POST | `/practice/admin/grammar/:kind` | create Admin Grammar; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| PUT | `/practice/admin/grammar/:kind/:id` | update Admin Grammar; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| DELETE | `/practice/admin/grammar/:kind/:id` | delete Admin Grammar; query: `query` | JWT | ADMIN, INSTRUCTOR |
| POST | `/practice/admin/grammar/:kind/:id/restore` | restore Admin Grammar; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| GET | `/practice/admin/reading` | list Admin Reading; query: `query` | JWT | ADMIN, INSTRUCTOR |
| GET | `/practice/admin/reading/grammar-options` | grammar Options Admin Reading | JWT | ADMIN, INSTRUCTOR |
| GET | `/practice/admin/reading/:id` | get Admin Reading; query: `query` | JWT | ADMIN, INSTRUCTOR |
| POST | `/practice/admin/reading` | create Admin Reading; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| PUT | `/practice/admin/reading/:id` | update Admin Reading; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| DELETE | `/practice/admin/reading/:id` | delete Admin Reading; query: `query` | JWT | ADMIN, INSTRUCTOR |
| POST | `/practice/admin/reading/:id/restore` | restore Admin Reading; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| GET | `/practice/admin/writing` | list Admin Writing; query: `query` | JWT | ADMIN, INSTRUCTOR |
| GET | `/practice/admin/writing/grammar-options` | grammar Options Admin Writing | JWT | ADMIN, INSTRUCTOR |
| GET | `/practice/admin/writing/:id` | get Admin Writing; query: `query` | JWT | ADMIN, INSTRUCTOR |
| POST | `/practice/admin/writing` | create Admin Writing; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| PUT | `/practice/admin/writing/:id` | update Admin Writing; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| DELETE | `/practice/admin/writing/:id` | delete Admin Writing; query: `query` | JWT | ADMIN, INSTRUCTOR |
| POST | `/practice/admin/writing/:id/restore` | restore Admin Writing; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| GET | `/practice/admin/speaking` | list Admin Speaking; query: `query` | JWT | ADMIN, INSTRUCTOR |
| POST | `/practice/admin/speaking/tts` | tts Admin Speaking; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| GET | `/practice/admin/speaking/target-options/:kind` | speaking Target Options; query: `query` | JWT | ADMIN, INSTRUCTOR |
| GET | `/practice/admin/speaking/:id` | get Admin Speaking; query: `query` | JWT | ADMIN, INSTRUCTOR |
| POST | `/practice/admin/speaking` | create Admin Speaking; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| PUT | `/practice/admin/speaking/:id` | update Admin Speaking; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| DELETE | `/practice/admin/speaking/:id` | delete Admin Speaking; query: `query` | JWT | ADMIN, INSTRUCTOR |
| POST | `/practice/admin/speaking/:id/restore` | restore Admin Speaking; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| GET | `/practice/admin/listening/:type` | list Admin Listening; query: `query` | JWT | ADMIN, INSTRUCTOR |
| GET | `/practice/admin/listening/:type/:id` | get Admin Listening; query: `query` | JWT | ADMIN, INSTRUCTOR |
| POST | `/practice/admin/listening/:type` | create Admin Listening; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| PUT | `/practice/admin/listening/:type/:id` | update Admin Listening; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| DELETE | `/practice/admin/listening/:type/:id` | delete Admin Listening; query: `query` | JWT | ADMIN, INSTRUCTOR |
| POST | `/practice/admin/listening/:type/:id/restore` | restore Admin Listening; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| GET | `/practice/admin/ipa-exercises` | list Admin Ipa Exercises; query: `query` | JWT | ADMIN, INSTRUCTOR |
| GET | `/practice/admin/ipa-exercises/:id` | get Admin Ipa Exercise; query: `query` | JWT | ADMIN, INSTRUCTOR |
| POST | `/practice/admin/ipa-exercises` | create Admin Ipa Exercise; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| PUT | `/practice/admin/ipa-exercises/:id` | update Admin Ipa Exercise; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| DELETE | `/practice/admin/ipa-exercises/:id` | delete Admin Ipa Exercise; query: `query` | JWT | ADMIN, INSTRUCTOR |
| POST | `/practice/admin/ipa-exercises/:id/restore` | restore Admin Ipa Exercise; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| POST | `/practice/sets` | create Practice Set; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| GET | `/practice/sets` | get All Practice Sets; query: `query` | Public | Handler checks |
| GET | `/practice/sets/:id` | get Practice Set By Id | Public | Handler checks |
| POST | `/practice/questions` | create Practice Question; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| GET | `/practice/sets/:setId/questions` | get Questions By Set Id | Public | Handler checks |
| POST | `/practice/sessions/start` | start Practice Session; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| POST | `/practice/sessions/:sessionId/submit` | submit Practice Session; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| POST | `/practice/srs/items` | create Srs Item; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| GET | `/practice/srs/due` | get Due Srs Items; query: `query` | JWT | Dynamic/allowlist |
| POST | `/practice/srs/review` | submit Srs Review; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| POST | `/practice/listening/exercises` | create Listening Exercise; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| GET | `/practice/listening/exercises` | get All Listening Exercises; query: `query` | Public | Handler checks |
| GET | `/practice/listening/practice-items` | get All Listening Practice Items; query: `query` | Public | Handler checks |
| GET | `/practice/listening/exercises/:id` | get Listening Exercise By Id | Public | Handler checks |
| POST | `/practice/listening/segments` | create Transcript Segment; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| POST | `/practice/listening/dictation/submit` | submit Listening Dictation; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| POST | `/practice/listening/sessions` | create Listening Session; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| GET | `/practice/listening/sessions` | get Listening Sessions; query: `query` | JWT | Dynamic/allowlist |
| GET | `/practice/listening/sessions/:sessionId` | get Listening Session | JWT | Dynamic/allowlist |
| POST | `/practice/listening/sessions/answer` | submit Listening Answer; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| POST | `/practice/listening/sessions/submit` | submit Listening Session; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| GET | `/practice/listening/sessions/:sessionId/result` | get Listening Session Result | JWT | Dynamic/allowlist |
| GET | `/practice/grammar/progress/levels` | get My Grammar Levels | JWT | Dynamic/allowlist |
| GET | `/practice/grammar/progress/topics` | get My Grammar Topics; query: `query` | JWT | Dynamic/allowlist |
| GET | `/practice/grammar/levels` | get Grammar Levels | Public | Handler checks |
| GET | `/practice/grammar/topics` | get Grammar Topics; query: `query` | Public | Handler checks |
| POST | `/practice/grammar/sessions` | create Grammar Session; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| POST | `/practice/grammar/sessions/answer` | submit Grammar Answer; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| POST | `/practice/grammar/sessions/submit` | submit Grammar Session; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| GET | `/practice/grammar/sessions` | get Grammar Sessions; query: `query` | JWT | Dynamic/allowlist |
| GET | `/practice/grammar/sessions/:id` | get Grammar Session | JWT | Dynamic/allowlist |
| PUT | `/practice/grammar/sessions/:id` | save Grammar Draft; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| POST | `/practice/speaking/exercises` | create Speaking Exercise; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| GET | `/practice/speaking/exercises` | get All Speaking Exercises; query: `query` | Public | Handler checks |
| GET | `/practice/speaking/exercises/:id` | get Speaking Exercise By Id | Public | Handler checks |
| POST | `/practice/speaking/sessions` | start Speaking Session; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| POST | `/practice/speaking/sessions/:sessionId/takes` | reserve Speaking Take; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| POST | `/practice/speaking/attempts/submit` | submit Speaking Attempt; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| GET | `/practice/writing/grading/:requestId` | writing Grading Status | JWT | Dynamic/allowlist |
| GET | `/practice/speaking/grading/:requestId` | speaking Grading Status | JWT | Dynamic/allowlist |
| GET | `/practice/speaking/attempts/:attemptId/vocabulary-source` | speaking Vocabulary Source; query: `query` | JWT | Dynamic/allowlist |
| POST | `/practice/speaking/attempts/:attemptId/vocabulary` | save Speaking Vocabulary; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| GET | `/practice/writing/submissions/:attemptId/vocabulary-source` | writing Vocabulary Source; query: `query` | JWT | Dynamic/allowlist |
| POST | `/practice/writing/submissions/:attemptId/vocabulary` | save Writing Vocabulary; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| POST | `/practice/speaking/attempts/submit-audio` | submit Speaking Audio Attempt; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| GET | `/practice/speaking/attempts/:attemptId/analysis` | get Speaking Analysis By Attempt Id | JWT | Dynamic/allowlist |
| GET | `/practice/speaking/attempts/my` | get My Speaking Attempts; query: `query` | JWT | Dynamic/allowlist |
| GET | `/practice/speaking/profile/my` | get My Speaking Profile | JWT | Dynamic/allowlist |
| GET | `/practice/speaking/mistakes/my` | get My Speaking Mistakes | JWT | Dynamic/allowlist |
| GET | `/practice/speaking/profile/:userId` | get Speaking Profile By User Id | JWT | Dynamic/allowlist |
| GET | `/practice/pronunciation/phoneme-mastery/:userId` | get Phoneme Mastery | JWT | Dynamic/allowlist |
| GET | `/practice/pronunciation/recommendations/:userId` | get Pronunciation Recommendations | JWT | Dynamic/allowlist |
| GET | `/practice/pronunciation/analytics/:userId` | get Pronunciation Analytics; query: `period` | JWT | Dynamic/allowlist |
| GET | `/practice/pronunciation/session/:userId` | get Pronunciation Practice Session; query: `query` | JWT | Dynamic/allowlist |
| POST | `/practice/pronunciation/attempts/:userId` | submit Pronunciation Attempt; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| GET | `/practice/pronunciation/attempts/:userId` | get Pronunciation Attempt History; query: `query` | JWT | Dynamic/allowlist |
| GET | `/practice/pronunciation/exercises` | get All Pronunciation Exercises; query: `query` | Public | Handler checks |
| GET | `/practice/pronunciation/exercises/:id` | get Pronunciation Exercise By Id | Public | Handler checks |
| POST | `/practice/writing/exercises` | create Writing Exercise; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| GET | `/practice/writing/exercises` | get All Writing Exercises; query: `query` | Public | Handler checks |
| GET | `/practice/writing/exercises/:id` | get Writing Exercise By Id | Public | Handler checks |
| GET | `/practice/writing/srs` | writing Srs List; query: `query` | JWT | Dynamic/allowlist |
| POST | `/practice/writing/srs/sync` | writing Srs Sync | JWT | Dynamic/allowlist |
| GET | `/practice/writing/srs/targets/:id` | writing Srs Detail | JWT | Dynamic/allowlist |
| POST | `/practice/writing/srs/targets/:id/start` | writing Srs Start; body: `Record<string,unknown>` | JWT | Dynamic/allowlist |
| PATCH | `/practice/writing/srs/targets/:id/pause` | writing Srs Pause; body: `Record<string,unknown>` | JWT | Dynamic/allowlist |
| GET | `/practice/writing/srs/sessions/:id` | writing Srs Session | JWT | Dynamic/allowlist |
| POST | `/practice/writing/srs/sessions/:id/hint` | writing Srs Hint | JWT | Dynamic/allowlist |
| POST | `/practice/writing/submissions/submit` | submit Writing Submission; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| GET | `/practice/writing/submissions/my` | get My Writing Submissions; query: `query` | JWT | Dynamic/allowlist |
| GET | `/practice/writing/submissions/:id/comparison` | get Submission Comparison | JWT | Dynamic/allowlist |
| GET | `/practice/recommendations/:userId` | get Adaptive Practice Recommendations; query: `query` | JWT | Dynamic/allowlist |
| GET | `/practice/writing/recommendations/:userId` | get Writing Recommendations; query: `query` | JWT | Dynamic/allowlist |
| GET | `/practice/writing/submissions/:id` | get Writing Submission By Id | JWT | Dynamic/allowlist |
| GET | `/practice/writing/journal/daily-prompt` | get Daily Journal Prompt | Public | Handler checks |
| POST | `/practice/writing/journal/submit` | submit Daily Journal; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| GET | `/practice/writing/journal/history` | get Daily Journal History; query: `query` | JWT | Dynamic/allowlist |
| GET | `/practice/profile/my` | get User Practice Profile | JWT | Dynamic/allowlist |
| POST | `/practice/mistakes/record-batch` | record Batch Mistakes; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| POST | `/practice/mistakes/record` | record Single Mistake; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| GET | `/practice/mistakes/my` | get My Mistakes; query: `query` | JWT | Dynamic/allowlist |
| GET | `/practice/mistakes/srs-due` | get Due Mistakes | JWT | Dynamic/allowlist |
| POST | `/practice/mistakes/:mistakeId/review` | review Mistake; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| GET | `/practice/topic-drill` | get Topic Drill Questions; query: `query` | JWT | Dynamic/allowlist |
| DELETE | `/practice/mistakes/:mistakeId` | delete Mistake | JWT | Dynamic/allowlist |
| GET | `/practice/contexts` | get Contexts; query: `query` | Public | Handler checks |
| GET | `/practice/contexts/search` | search Contexts; query: `query` | Public | Handler checks |
| GET | `/practice/contexts/listening-stats` | get Listening Context Stats | Public | Handler checks |
| GET | `/practice/contexts/:id` | get Context By Id | Public | Handler checks |
| POST | `/practice/contexts` | create Context; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| PUT | `/practice/contexts/reorder` | reorder Contexts; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| PUT | `/practice/contexts/:id` | update Context; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| DELETE | `/practice/contexts/:id` | delete Context | JWT | ADMIN, INSTRUCTOR |
| POST | `/practice/reading/passages` | create Reading Passage; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| GET | `/practice/reading/passages` | get All Reading Passages; query: `query` | Public | Handler checks |
| GET | `/practice/reading/passages/:id` | get Reading Passage By Id | Public | Handler checks |
| POST | `/practice/reading/questions` | create Reading Question; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| GET | `/practice/reading/passages/:passageId/questions` | get Questions By Passage | Public | Handler checks |
| POST | `/practice/reading/sessions` | start Reading Session; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| GET | `/practice/reading/sessions` | active Reading Sessions | JWT | Dynamic/allowlist |
| GET | `/practice/reading/sessions/:id` | get Reading Session | JWT | Dynamic/allowlist |
| PUT | `/practice/reading/sessions/:id` | save Reading Draft; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| GET | `/practice/reading/attempts/:id` | review Reading Attempt | JWT | Dynamic/allowlist |
| POST | `/practice/reading/ai-explanation/:id/retry` | retry Reading Explanation | JWT | Dynamic/allowlist |
| POST | `/practice/reading/attempts` | submit Reading Attempt; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| GET | `/practice/reading/attempts` | get Reading Attempt History; query: `query` | JWT | Dynamic/allowlist |
| GET | `/practice/reading/ai-explanation/:attemptId` | get Reading AIExplanation; query: `userId` | JWT | Dynamic/allowlist |
| GET | `/practice/reading/ai-explanations` | get My Reading AIExplanations; query: `query` | JWT | Dynamic/allowlist |
| GET | `/practice/dashboard/:userId` | get Dashboard; query: `query` | JWT | Dynamic/allowlist |
| GET | `/practice/dashboard/:userId/analysis-status` | get Dashboard Analysis Status; query: `query` | JWT | Dynamic/allowlist |
| POST | `/practice/dashboard/:userId/analyze` | analyze Dashboard; query: `query`; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| GET | `/practice/dashboard/:userId/daily` | get Daily Stats; query: `query` | JWT | Dynamic/allowlist |
| GET | `/practice/dashboard/:userId/weaknesses` | get Top Weaknesses; query: `query` | JWT | Dynamic/allowlist |
| GET | `/practice/analytics/:userId/summary` | get Skills Summary; query: `query` | JWT | Dynamic/allowlist |
| GET | `/practice/analytics/:userId/weaknesses/all` | get All Weaknesses; query: `query` | JWT | Dynamic/allowlist |
| GET | `/practice/analytics/:userId/insights` | get Cross Skill Insights | JWT | Dynamic/allowlist |
| GET | `/practice/analytics/:userId/skill/:skill/weaknesses` | get Skill Weaknesses; query: `query` | JWT | Dynamic/allowlist |
| GET | `/practice/analytics/:userId/skill/:skill/cefr` | get Skill CEFR; query: `query` | JWT | Dynamic/allowlist |
| GET | `/practice/analytics/:userId/skill/:skill/full` | get Full Skill Analysis; query: `query` | JWT | Dynamic/allowlist |
| GET | `/practice/analytics/:userId/skill/:skill` | get Skill Stats; query: `query` | JWT | Dynamic/allowlist |
| GET | `/practice/analytics/:userId/grammar/context-breakdown` | get Grammar Context Breakdown; query: `query` | JWT | Dynamic/allowlist |
| GET | `/practice/vocabulary/analytics/:userId/due` | get Words Needing Review; query: `query` | JWT | Dynamic/allowlist |
| GET | `/practice/vocabulary/analytics/:userId` | get Vocabulary Analytics | JWT | Dynamic/allowlist |
| POST | `/practice/listening/part1` | create Listening Part1; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| GET | `/practice/listening/part1` | get All Part1 Exercises; query: `query` | Public | Handler checks |
| GET | `/practice/listening/part1/:id` | get Part1 By Id | Public | Handler checks |
| GET | `/practice/listening/progress` | listening Progress | JWT | Dynamic/allowlist |
| GET | `/practice/listening/progress/history` | listening History; query: `query` | JWT | Dynamic/allowlist |
| POST | `/practice/listening/progress/:kind/:id/playback` | listening Playback; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| GET | `/practice/listening/progress/:kind/:id` | get Listening Progress | JWT | Dynamic/allowlist |
| PUT | `/practice/listening/progress/:kind/:id` | save Listening Progress; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| POST | `/practice/listening/part1/sessions` | create Part1 Session; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| GET | `/practice/listening/part1/sessions/:sessionId` | get Part1 Session | JWT | Dynamic/allowlist |
| POST | `/practice/listening/part1/sessions/answer` | submit Part1 Answer; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| POST | `/practice/listening/part1/sessions/submit` | submit Part1 Session; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| POST | `/practice/listening/part2/questions` | create Part2 Question; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| GET | `/practice/listening/part2/questions` | get All Part2 Questions; query: `query` | Public | Handler checks |
| GET | `/practice/listening/part2/questions/:id` | get Part2 Question By Id | Public | Handler checks |
| POST | `/practice/listening/part2/sessions` | create Part2 Session; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| GET | `/practice/listening/part2/sessions/:sessionId` | get Part2 Session | JWT | Dynamic/allowlist |
| POST | `/practice/listening/part2/sessions/answer` | submit Part2 Answer; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| POST | `/practice/listening/part2/sessions/submit` | submit Part2 Session; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| POST | `/practice/listening/part3/conversations` | create Part3 Conversation; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| GET | `/practice/listening/part3/conversations` | get All Part3 Conversations; query: `query` | Public | Handler checks |
| GET | `/practice/listening/part3/conversations/:id` | get Part3 Conversation By Id | Public | Handler checks |
| POST | `/practice/listening/part3/sessions` | create Part3 Session; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| GET | `/practice/listening/part3/sessions/:sessionId` | get Part3 Session | JWT | Dynamic/allowlist |
| POST | `/practice/listening/part3/sessions/answer` | submit Part3 Answer; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| POST | `/practice/listening/part3/sessions/replay` | replay Part3 Conversation; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| POST | `/practice/listening/part3/sessions/submit` | submit Part3 Session; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| POST | `/practice/listening/part4/talks` | create Part4 Talk; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| GET | `/practice/listening/part4/talks` | get All Part4 Talks; query: `query` | Public | Handler checks |
| GET | `/practice/listening/part4/talks/:id` | get Part4 Talk By Id | Public | Handler checks |
| POST | `/practice/listening/part4/sessions` | create Part4 Session; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| GET | `/practice/listening/part4/sessions/:sessionId` | get Part4 Session | JWT | Dynamic/allowlist |
| POST | `/practice/listening/part4/sessions/answer` | submit Part4 Answer; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| POST | `/practice/listening/part4/sessions/replay` | replay Part4 Talk; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| POST | `/practice/listening/part4/sessions/submit` | submit Part4 Session; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| POST | `/practice/dictation/exercises` | create Dictation; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| POST | `/practice/dictation/parse-audio` | parse Audio Dictation; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| GET | `/practice/dictation/exercises` | get All Dictations; query: `query` | Public | Handler checks |
| GET | `/practice/dictation/exercises/:id` | get Dictation By Id | Public | Handler checks |
| POST | `/practice/dictation/sessions` | create Dictation Session; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| GET | `/practice/dictation/sessions/:sessionId` | get Dictation Session | JWT | Dynamic/allowlist |
| POST | `/practice/dictation/sessions/:attemptId/blank-check` | check Dictation Blank; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| POST | `/practice/dictation/sessions/:attemptId/segment` | submit Dictation Segment; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| POST | `/practice/dictation/sessions/:attemptId/replay` | replay Dictation Segment; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| POST | `/practice/dictation/sessions/:attemptId/hint` | use Dictation Hint; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| POST | `/practice/dictation/sessions/:attemptId/submit` | submit Dictation; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |

### PracticeReviewGatewayController

[Controller source](apps/api-gateway/src/controllers/practice-review-gateway.controller.ts).

| Method | Endpoint | Operation and input | Authentication | Role / permission gate |
| --- | --- | --- | --- | --- |
| GET | `/practice/grading-jobs/:skill` | grading Jobs | JWT | Dynamic/allowlist |
| POST | `/practice/grading-jobs/:skill/:id/:action` | grading Job Action | JWT | Dynamic/allowlist |
| GET | `/practice/review-results/:skill/:id` | own | JWT | Dynamic/allowlist |
| POST | `/practice/review-results/:skill/:id/request` | request; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| GET | `/practice/review-results/:skill/:id/submission` | submission | JWT | Dynamic/allowlist |
| POST | `/practice/admin/submissions/:skill/:id/claim` | claim; body: `{ release?: boolean; expected_revision?: number }` | JWT | ADMIN, INSTRUCTOR |
| GET | `/practice/admin/work-queue` | work Queue | JWT | ADMIN, INSTRUCTOR |
| GET | `/practice/admin/independent-queue` | independent Queue | JWT | ADMIN, INSTRUCTOR |
| POST | `/practice/admin/grading-preview` | preview; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| POST | `/practice/admin/submissions/:skill/:id/independent/:action` | independent Assessment; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| GET | `/practice/admin/submissions/:skill` | list; query: `query` | JWT | ADMIN, INSTRUCTOR |
| GET | `/practice/admin/submissions/:skill/:id` | detail | JWT | ADMIN, INSTRUCTOR |
| POST | `/practice/admin/submissions/:skill/:id/review` | review; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| POST | `/practice/admin/submission-requests/:skill/:id/retry` | retry | JWT | ADMIN |

### ProgressGatewayController

[Controller source](apps/api-gateway/src/controllers/progress-gateway.controller.ts).

| Method | Endpoint | Operation and input | Authentication | Role / permission gate |
| --- | --- | --- | --- | --- |
| GET | `/progress/teacher/independent/queue` | global Independent Queue | JWT | ADMIN, INSTRUCTOR |
| GET | `/progress/teacher/courses/exam-stats` | get Courses Exam Stats; query: `courseIds` | JWT | INSTRUCTOR, ADMIN |
| GET | `/progress/teacher/independent/courses/:courseId/queue` | independent Queue | JWT | ADMIN, INSTRUCTOR |
| POST | `/progress/teacher/independent/submissions/:id/:action` | independent Skill; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| POST | `/progress/teacher/independent/courses/:courseId/sessions/:id/:action` | independent Session; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| GET | `/progress/measurement-profiles` | list Measurement Profiles | JWT | ADMIN, INSTRUCTOR |
| POST | `/progress/measurement-profiles` | publish Measurement Profile; body: `Record<string, unknown>` | JWT | ADMIN |
| POST | `/progress/enroll` | enroll Course; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| POST | `/progress/courses/:courseId/baseline` | establish Baseline; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| GET | `/progress/courses/:courseId/detail` | get Course Progress Detail | JWT | Dynamic/allowlist |
| GET | `/progress/courses/:courseId/schedule` | get Course Schedule | JWT | Dynamic/allowlist |
| POST | `/progress/courses/:courseId/schedule` | update Course Schedule; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| POST | `/progress/courses/:courseId/heartbeat` | record Video Watch | JWT | Dynamic/allowlist |
| GET | `/progress/courses/:courseId/growth-chart` | get Growth Chart | JWT | Dynamic/allowlist |
| POST | `/progress/courses/:courseId/modules/:moduleId/challenge` | submit Module Challenge; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| POST | `/progress/courses/:courseId/modules/:moduleId/post-mini` | submit Module Post Mini; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| POST | `/progress/courses/:courseId/final-test` | submit Course Final Test; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| POST | `/progress/courses/:courseId/modules/:moduleId/session/start` | start Course Test Session; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| PUT | `/progress/session/:sessionId/sync-answers` | sync Course Test Answers; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| GET | `/progress/courses/:courseId/modules/:moduleId/session/active` | get Active Course Test Session; query: `testType` | JWT | Dynamic/allowlist |
| POST | `/progress/lessons/complete` | complete Lesson; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| GET | `/progress/courses` | get My Progress | JWT | Dynamic/allowlist |
| GET | `/progress/test-attempts` | get My Test Attempts; query: `include_pending` | JWT | Dynamic/allowlist |
| GET | `/progress/attempts/:attemptId` | get Course Attempt Detail | JWT | Dynamic/allowlist |
| GET | `/progress/teacher/courses/:courseId/students` | get Course Students Progress | JWT | INSTRUCTOR, ADMIN |
| GET | `/progress/teacher/courses/:courseId/students/:userId/detail` | get Student Course Progress Detail | JWT | INSTRUCTOR, ADMIN |
| POST | `/progress/courses/:courseId/explain-errors` | explain Test Mistakes; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| GET | `/progress/monitoring/betterstack` | get Better Stack Monitoring; query: `query` | JWT | ADMIN |
| GET | `/progress/analytics/posthog` | get Post Hog Analytics; query: `query` | JWT | ADMIN |
| POST | `/progress/courses/:courseId/speaking` | submit Speaking Submission; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| GET | `/progress/courses/:courseId/skills/:sessionId/:skill` | get Skill Submission; query: `task` | JWT | Dynamic/allowlist |
| POST | `/progress/courses/:courseId/writing` | submit Writing Submission; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| GET | `/progress/teacher/courses/:courseId/grading-queue` | grading Queue | JWT | INSTRUCTOR, ADMIN |
| POST | `/progress/teacher/submissions/:submissionId/claim` | claim Submission; body: `{ release?: boolean; expected_revision?: number }` | JWT | INSTRUCTOR, ADMIN |
| GET | `/progress/teacher/courses/:courseId/submissions` | get Course Submissions; query: `query` | JWT | INSTRUCTOR, ADMIN |
| GET | `/progress/teacher/courses/:courseId/test-sessions` | get Course Test Sessions | JWT | INSTRUCTOR, ADMIN |
| GET | `/progress/teacher/courses/:courseId/test-sessions/:sessionId` | get Course Test Session | JWT | INSTRUCTOR, ADMIN |
| POST | `/progress/teacher/courses/:courseId/test-sessions/:sessionId/review` | review Course Test Session; body: `Record<string, unknown>` | JWT | INSTRUCTOR, ADMIN |
| POST | `/progress/teacher/submissions/:submissionId/review` | teacher Review Submission; body: `Record<string, unknown>` | JWT | INSTRUCTOR, ADMIN |
| POST | `/progress/courses/:courseId/manual-unlock/:userId` | manual Unlock Chapter | JWT | INSTRUCTOR, ADMIN |

### RoleGatewayController

[Controller source](apps/api-gateway/src/controllers/role-gateway.controller.ts).

| Method | Endpoint | Operation and input | Authentication | Role / permission gate |
| --- | --- | --- | --- | --- |
| POST | `/roles` | create Role; body: `CreateRoleDto` | JWT | ADMIN |
| GET | `/roles` | get All Roles; query: `query` | JWT | ADMIN |
| GET | `/roles/:id` | get Role By Id | JWT | ADMIN |
| PUT | `/roles/:id` | update Role; body: `UpdateRoleDto` | JWT | ADMIN |
| DELETE | `/roles/:id` | delete Role | JWT | ADMIN |
| POST | `/roles/assign/:userId` | assign User Role; body: `AssignUserRoleDto` | JWT | ADMIN |
| POST | `/roles/seed-default` | seed Default Roles And Permissions | JWT | ADMIN |
| GET | `/roles/:roleIdOrName/permissions` | get Role Permissions | JWT | Dynamic/allowlist |

### SpeakingGrammarGatewayController

[Controller source](apps/api-gateway/src/controllers/speaking-grammar-gateway.controller.ts).

| Method | Endpoint | Operation and input | Authentication | Role / permission gate |
| --- | --- | --- | --- | --- |
| GET | `/practice/speaking/attempts/:attemptId/grammar-remediation` | get | JWT | Dynamic/allowlist |
| POST | `/practice/speaking/attempts/:attemptId/grammar-remediation/:issueId/sessions` | start; body: `StartSpeakingGrammarRequestDto` | JWT | Dynamic/allowlist |

### WritingGrammarGatewayController

[Controller source](apps/api-gateway/src/controllers/speaking-grammar-gateway.controller.ts).

| Method | Endpoint | Operation and input | Authentication | Role / permission gate |
| --- | --- | --- | --- | --- |

### UserGatewayController

[Controller source](apps/api-gateway/src/controllers/user-gateway.controller.ts).

| Method | Endpoint | Operation and input | Authentication | Role / permission gate |
| --- | --- | --- | --- | --- |
| GET | `/users/hello` | get Hello User | Public | Handler checks |
| GET | `/users/profile` | get My Profile | JWT | Dynamic/allowlist |
| GET | `/users/profile/:userId` | get Profile By Id | JWT | Dynamic/allowlist |
| PUT | `/users/profile` | update My Profile; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| GET | `/users/settings` | get My Settings | JWT | Dynamic/allowlist |
| PUT | `/users/settings` | update My Settings; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| GET | `/users/gamification` | get My Gamification | JWT | Dynamic/allowlist |
| GET | `/users/gamification/leaderboard` | get Leaderboard; query: `query` | Public | Handler checks |
| POST | `/users/gamification/streak/freeze` | use Streak Freeze | JWT | Dynamic/allowlist |
| GET | `/users/gamification/daily-activities` | get My Daily Activities; query: `query` | JWT | Dynamic/allowlist |
| POST | `/users/gamification/daily-goals` | set My Daily Goal; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| GET | `/users/gamification/daily-goals` | get My Daily Goals; query: `query` | JWT | Dynamic/allowlist |
| POST | `/users/achievements` | create Achievement; body: `Record<string, unknown>` | JWT | ADMIN |
| GET | `/users/achievements` | get My Achievements | JWT | Dynamic/allowlist |
| POST | `/users/achievements/:id/claim` | claim Achievement Reward | JWT | Dynamic/allowlist |
| GET | `/users/subscriptions/plans` | get All Subscription Plans | Public | Handler checks |
| POST | `/users/subscriptions/plans` | create Subscription Plan; body: `Record<string, unknown>` | JWT | ADMIN |
| PUT | `/users/subscriptions/plans/:id` | update Subscription Plan; body: `Record<string, unknown>` | JWT | ADMIN |
| POST | `/users/subscriptions/orders` | create Payment Order; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| GET | `/users/subscriptions/orders/:orderCode/status` | get Payment Order Status | Public | Handler checks |
| GET | `/users/subscriptions/orders` | get All Payment Orders; query: `query` | JWT | ADMIN |
| POST | `/users/subscriptions/orders/:orderCode/simulate` | simulate Payment Order | JWT | ADMIN |
| POST | `/users/subscriptions/sepay-webhook` | handle Sepay Webhook; body: `Record<string, unknown>` | Public | Handler checks |
| POST | `/users/payments/sepay-webhook` | handle Sepay Webhook; body: `Record<string, unknown>` | Public | Handler checks |
| POST | `/users/sepay-webhook` | handle Sepay Webhook; body: `Record<string, unknown>` | Public | Handler checks |
| POST | `/users/subscriptions/subscribe` | subscribe Plan; body: `Record<string, unknown>` | JWT | ADMIN |
| GET | `/users/subscriptions/my` | get My Subscription | JWT | Dynamic/allowlist |
| POST | `/users/subscriptions/cancel` | cancel My Subscription; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| GET | `/users/subscriptions/history` | get My Subscription History | JWT | Dynamic/allowlist |
| POST | `/users/notes` | create My Note; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| GET | `/users/notes` | get My Notes; query: `query` | JWT | Dynamic/allowlist |
| PUT | `/users/notes/:id` | update My Note; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| DELETE | `/users/notes/:id` | delete My Note | JWT | Dynamic/allowlist |
| POST | `/users/behavior/track` | track Behavior; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| GET | `/users/support/faqs/votes` | get Support Faq Votes | Public | Handler checks |
| POST | `/users/support/faqs/:faqId/vote` | vote Support Faq; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| PATCH | `/users/admin/:userId/status` | update User Account Status; body: `{ status?: string; reason?: string }` | JWT | ADMIN, INSTRUCTOR |
| GET | `/users/admin/analytics/overview` | get Admin System Analytics | JWT | ADMIN, INSTRUCTOR |
| GET | `/users/admin/users` | get All Users; query: `query` | JWT | ADMIN, INSTRUCTOR |
| POST | `/users/admin/:userId/reset-data` | reset Student Data | JWT | ADMIN |
| PATCH | `/users/admin/:userId/subscription` | admin Set User Subscription; body: `{ plan_slug: string }` | JWT | ADMIN |

### VocabularyGatewayController

[Controller source](apps/api-gateway/src/controllers/vocabulary-gateway.controller.ts).

| Method | Endpoint | Operation and input | Authentication | Role / permission gate |
| --- | --- | --- | --- | --- |
| GET | `/vocabulary/hello` | get Hello Vocabulary | Public | Handler checks |
| POST | `/vocabulary/lexical-items` | create Lexical Item; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| POST | `/vocabulary/contribute` | contribute Vocabulary; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| GET | `/vocabulary/contributions` | list Pending Contributions; query: `query` | JWT | ADMIN, INSTRUCTOR |
| POST | `/vocabulary/contributions/:id/approve` | approve Contribution | JWT | ADMIN, INSTRUCTOR |
| DELETE | `/vocabulary/contributions/:id/reject` | reject Contribution | JWT | ADMIN, INSTRUCTOR |
| POST | `/vocabulary/bulk-import` | bulk Import Vocabulary; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| POST | `/vocabulary/ingest` | ingest Vocabulary; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| POST | `/vocabulary/ingest/batch` | ingest Vocabulary Batch; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| GET | `/vocabulary/lexical-items/search` | search Vocabulary; query: `query` | Public | Handler checks |
| POST | `/vocabulary/saved/speaking-status` | speaking Saved Status; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| GET | `/vocabulary/lookup` | lookup; query: `query` | Public | Handler checks |
| GET | `/vocabulary/search-history` | get Search History; query: `query` | JWT | Dynamic/allowlist |
| POST | `/vocabulary/search-history` | save Search History; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| DELETE | `/vocabulary/search-history/:id` | delete Search History | JWT | Dynamic/allowlist |
| GET | `/vocabulary/lexical-items` | list Lexical Items; query: `query` | Public | Handler checks |
| GET | `/vocabulary/lexical-items/all` | list All Vocabularies; query: `query` | Public | Handler checks |
| GET | `/vocabulary/lexical-items/view/:mode` | list Vocabularies By View Mode; query: `query` | Public | Handler checks |
| GET | `/vocabulary/lexical-items/:id` | get Lexical Item By Id | Public | Handler checks |
| PUT | `/vocabulary/lexical-items/:id` | update Lexical Item; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| DELETE | `/vocabulary/lexical-items/:id` | delete Lexical Item | JWT | ADMIN, INSTRUCTOR |
| GET | `/vocabulary/admin/ipa-symbols` | list Admin Ipa; query: `query` | JWT | ADMIN, INSTRUCTOR |
| GET | `/vocabulary/admin/ipa-symbols/:id` | get Admin Ipa | JWT | ADMIN, INSTRUCTOR |
| PUT | `/vocabulary/admin/ipa-symbols/:id` | update Admin Ipa; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| GET | `/vocabulary/ipa-symbols` | get All Ipa Symbols; query: `query` | Public | Handler checks |
| GET | `/vocabulary/ipa-symbols/:id` | get Ipa Symbol By Id | Public | Handler checks |
| PUT | `/vocabulary/ipa-symbols/:id` | update Ipa Symbol; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| POST | `/vocabulary/ipa-symbols/:id/upload-audio` | upload Ipa Symbol Audio; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| POST | `/vocabulary/topics` | create Topic; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| GET | `/vocabulary/topics` | get All Topics; query: `query` | Public | Handler checks |
| GET | `/vocabulary/topics/:id` | get Topic By Id | Public | Handler checks |
| PUT | `/vocabulary/topics/:id` | update Topic; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| DELETE | `/vocabulary/topics/:id` | delete Topic | JWT | ADMIN, INSTRUCTOR |
| POST | `/vocabulary/grammar-points` | create Grammar Point; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| GET | `/vocabulary/grammar-points` | get All Grammar Points; query: `query` | Public | Handler checks |
| GET | `/vocabulary/grammar-points/:id` | get Grammar Point By Id | Public | Handler checks |
| GET | `/vocabulary/toeic-tips` | get All Toeic Tips; query: `query` | Public | Handler checks |
| GET | `/vocabulary/toeic-tips/:id` | get Toeic Tip By Id | Public | Handler checks |
| POST | `/vocabulary/flashcards/decks` | create Flashcard Deck; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| GET | `/vocabulary/admin/flashcards/decks` | get Admin Flashcard Decks | JWT | ADMIN, INSTRUCTOR |
| GET | `/vocabulary/flashcards/decks` | get All Flashcard Decks; query: `query` | Public | Handler checks |
| GET | `/vocabulary/flashcards/decks/public/explore` | explore Public Decks; query: `query` | Public | Handler checks |
| GET | `/vocabulary/flashcards/decks/free-limits` | get Free Deck Limits | Public | Handler checks |
| GET | `/vocabulary/flashcards/decks/:id` | get Flashcard Deck By Id | Public | Handler checks |
| PUT | `/vocabulary/flashcards/decks/:id` | update Flashcard Deck; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| GET | `/vocabulary/flashcards/decks/:id/savers-count` | get Deck Savers Count | Public | Handler checks |
| POST | `/vocabulary/flashcards/decks/:deckId/cards` | add Card To Deck; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| DELETE | `/vocabulary/flashcards/decks/:deckId/cards/:cardId` | remove Card From Deck | JWT | Dynamic/allowlist |
| POST | `/vocabulary/flashcards/decks/:deckId/rate` | rate Flashcard Deck; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| POST | `/vocabulary/flashcards/decks/:deckId/fork` | fork Flashcard Deck | JWT | Dynamic/allowlist |
| DELETE | `/vocabulary/flashcards/decks/:id` | delete Flashcard Deck | JWT | Dynamic/allowlist |
| POST | `/vocabulary/flashcards/decks/:deckId/enroll` | enroll Deck | JWT | Dynamic/allowlist |
| DELETE | `/vocabulary/flashcards/decks/:deckId/enroll` | unenroll Deck | JWT | Dynamic/allowlist |
| GET | `/vocabulary/flashcards/enrollments/my` | get My Deck Enrollments | JWT | Dynamic/allowlist |
| POST | `/vocabulary/reviews/start` | start Review Session; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| POST | `/vocabulary/reviews/:sessionId/submit` | submit Review Session; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| POST | `/vocabulary/flashcards/package` | package Vocabulary; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| GET | `/vocabulary/learning-sessions` | list Learning Sessions | JWT | Dynamic/allowlist |
| GET | `/vocabulary/learning-sessions/:sessionId` | read Learning Session | JWT | Dynamic/allowlist |
| PUT | `/vocabulary/learning-sessions/:sessionId` | save Learning Session; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| POST | `/vocabulary/learning-sessions` | start Learning Session; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| GET | `/vocabulary/learning-sessions/:sessionId/next` | get Next Learning Question; query: `mode`, `vocabId` | JWT | Dynamic/allowlist |
| POST | `/vocabulary/learning-sessions/:sessionId/answers` | submit Learning Answer; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| POST | `/vocabulary/learning-sessions/:sessionId/complete` | complete Learning Session | JWT | Dynamic/allowlist |
| GET | `/vocabulary/wrong-words` | get Wrong Words; query: `query` | JWT | Dynamic/allowlist |
| GET | `/vocabulary/progress/my` | get My Vocab Progress; query: `query` | JWT | Dynamic/allowlist |
| GET | `/vocabulary/dashboard/overview` | get Vocabulary Dashboard Overview; query: `period` | JWT | Dynamic/allowlist |
| GET | `/vocabulary/settings` | get My Learning Settings | JWT | Dynamic/allowlist |
| PUT | `/vocabulary/settings` | update My Learning Settings; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| GET | `/vocabulary/daily-progress` | get My Daily Progress | JWT | Dynamic/allowlist |
| POST | `/vocabulary/saved` | save Vocabulary; body: `{ lexical_item_id: string; meaning_index: number }` | JWT | Dynamic/allowlist |
| DELETE | `/vocabulary/saved/:lexicalItemId/:meaningIndex` | unsave Vocabulary | JWT | Dynamic/allowlist |
| GET | `/vocabulary/saved` | get Saved Vocabulary; query: `query` | JWT | Dynamic/allowlist |
| GET | `/vocabulary/saved/check` | check Vocabulary Saved; query: `query` | JWT | Dynamic/allowlist |
| GET | `/vocabulary/saved/indices` | get Saved Meaning Indices; query: `query` | JWT | Dynamic/allowlist |
| POST | `/vocabulary/audio/auto-generate` | auto Generate Vocabulary Audio; body: `Record<string, unknown>` | JWT | Dynamic/allowlist |
| GET | `/vocabulary/admin/grammar-points` | get Admin Grammar Points; query: `query` | JWT | ADMIN, INSTRUCTOR |
| GET | `/vocabulary/admin/grammar-points/:id` | get Admin Grammar Point By Id | JWT | ADMIN, INSTRUCTOR |
| POST | `/vocabulary/admin/grammar-points` | create Admin Grammar Point; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| PUT | `/vocabulary/admin/grammar-points/:id` | update Admin Grammar Point; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| PATCH | `/vocabulary/admin/grammar-points/:id/publish` | toggle Publish Grammar Point; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| DELETE | `/vocabulary/admin/grammar-points/:id` | delete Admin Grammar Point | JWT | ADMIN, INSTRUCTOR |
| POST | `/vocabulary/admin/grammar-points/:id/upload-image` | upload Grammar Image | JWT | ADMIN, INSTRUCTOR |
| GET | `/vocabulary/admin/toeic-tips` | get Admin Toeic Tips; query: `query` | JWT | ADMIN, INSTRUCTOR |
| GET | `/vocabulary/admin/toeic-tips/:id` | get Admin Toeic Tip By Id | JWT | ADMIN, INSTRUCTOR |
| POST | `/vocabulary/admin/toeic-tips` | create Admin Toeic Tip; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| PUT | `/vocabulary/admin/toeic-tips/:id` | update Admin Toeic Tip; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| PATCH | `/vocabulary/admin/toeic-tips/:id/publish` | toggle Publish Toeic Tip; body: `Record<string, unknown>` | JWT | ADMIN, INSTRUCTOR |
| DELETE | `/vocabulary/admin/toeic-tips/:id` | delete Admin Toeic Tip | JWT | ADMIN, INSTRUCTOR |
| POST | `/vocabulary/admin/toeic-tips/:id/upload-image` | upload Toeic Tip Image | JWT | ADMIN, INSTRUCTOR |
