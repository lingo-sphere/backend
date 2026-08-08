# Lingo-Sphere — Microservice Backend

## Tổng quan

**Lingo-Sphere** là nền tảng học tiếng Anh với kiến trúc microservice độc lập, mỗi service sở hữu database riêng, giao tiếp đồng bộ qua TCP và bất đồng bộ qua RabbitMQ.

---

## 1. Kiến trúc tổng thể

```
                          ┌─────────────────────────────────┐
                          │         CLIENTS                  │
                          │  (Web App, Mobile App, API)     │
                          └──────────────┬──────────────────┘
                                         │ HTTP/REST
                                         ▼
                          ┌─────────────────────────────────┐
                          │         API GATEWAY             │
                          │    Port: 8080                   │
                          │  - Rate Limiting (Redis)         │
                          │  - CORS                         │
                          │  - Request Routing (TCP)        │
                          │  - Authentication (JWT Verify)   │
                          │  - Service Discovery            │
                          └──────────────┬──────────────────┘
                    ┌─────────────┼─────────────┼─────────────┐
                    │             │             │             │
                  ┌──▼──┐    ┌────▼───┐   ┌─────▼────┐   ┌───▼────┐
                  │ Auth│    │ Course │   │  User   │   │Practice│
                  │ :3000    │  :3001 │   │  :3001  │   │ :3003  │
                  └──┬──┘    └───┬────┘   └────┬────┘   └───┬────┘
                     │            │             │           │
                     └────────────┴──────┬──────┴───────────┘
                                          │
                          ┌───────────────▼───────────────────┐
                          │        DISCOVERY SERVER             │
                          │            Port: 8500                │
                          │   (Redis-backed, Health Checks)     │
                          └───────────────┬───────────────────┘
                                          │
                          ┌───────────────▼───────────────────┐
                          │            RABBITMQ                │
                          │   Port: 5672  │  MGMT: 15672     │
                          │   Topic Exchange: lingo.events   │
                          └───────────────┬──────────────────┘
                   ┌──────────────┼──────────────┼──────────────┐
                   │              │              │              │
              ┌────▼────┐  ┌─────▼────┐  ┌─────▼────┐  ┌────▼────────┐
              │Progress │  │Exam      │  │Notification│ │ AI          │
              │ :3004   │  │ :3005    │  │  :3006     │ │  :3007      │
              └────┬────┘  └────┬────┘  └─────┬────┘  └─────┬────────┘
                   │            │             │              │
                   └────────────┴──────┬──────┴──────────────┘
                                         │
                          ┌──────────────▼────────────────────┐
                          │          MONGODB                  │
                          │   Port: 27017                     │
                          │   ┌─────────────────────────────┐ │
                          │   │ auth_db                     │ │
                          │   │ user_db                    │ │
                          │   │ course_db                  │ │
                          │   │ practice_db                │ │
                          │   │ exam_db                    │ │
                          │   │ progress_db                │ │
                          │   │ notification_db            │ │
                          │   │ ai_db                      │ │
                          │   └─────────────────────────────┘ │
                          └───────────────────────────────────┘
                                         ▲
                          ┌──────────────┴────────────────────┐
                          │           REDIS                   │
                          │   Port: 6379                      │
                          │   - Session store                 │
                          │   - Refresh token                │
                          │   - Rate limit counters           │
                          │   - Token blacklist               │
                          └───────────────────────────────────┘
```

---

## 2. Danh sách Services

| # | Service | Port | Database | Bounded Context | Ngôn ngữ lập trình |
|---|--------|------|----------|-----------------|-------------------|
| 1 | `discovery-server` | 8500 | — | Service Registry & Discovery | TypeScript |
| 2 | `auth-service` | 3000 | auth_db | Identity & Access Management | TypeScript |
| 3 | `user-service` | 3001 | user_db | User Profile & Preferences | TypeScript |
| 4 | `course-service` | 3002 | course_db | Learning Content & Curriculum | TypeScript |
| 5 | `practice-service` | 3003 | practice_db | Vocabulary & Grammar Practice | TypeScript |
| 6 | `exam-service` | 3004 | exam_db | TOEIC Testing & Scoring | TypeScript |
| 7 | `progress-service` | 3005 | progress_db | Progress Tracking & Achievements | TypeScript |
| 8 | `notification-service` | 3006 | notification_db | Email, Push & In-app Notifications | TypeScript |
| 9 | `ai-service` | 3007 | ai_db | AI Chatbot & Translation | TypeScript |
| 10 | `api-gateway` | 8080 | — | BFF Gateway, Routing, Rate Limiting | TypeScript |

**Tổng: 10 services** — mỗi service là một NestJS application độc lập, build thành Docker image riêng.

#### 2.1. Discovery Server

```
┌─────────────────────────────────────────────────────────────────┐
│                    DISCOVERY SERVER                             │
│                     Port: 8500                                   │
│                                                               │
│  Responsibilities:                                              │
│  • Central registry cho tất cả services                        │
│  • Health check monitoring                                     │
│  • Service-to-service discovery                               │
│  • Load balancing info                                         │
│  • Metadata storage per service                               │
└─────────────────────────────────────────────────────────────────┘
        ▲                ▲                ▲
        │ Register        │ Register        │ Register
        │ Health          │ Health          │ Health
┌───────┴─────┐    ┌──────┴─────┐    ┌─────┴──────┐
│auth-service │    │user-service│    │course-svc  │
│  :3000      │    │  :3001     │    │  :3002     │
└─────────────┘    └────────────┘    └────────────┘
```

**Tại sao cần Discovery Server:**
- Services không biết host:port của services khác (trong Docker/K8s, IPs thay đổi)
- API Gateway cần biết gọi service nào ở đâu
- Dynamic scaling: khi service scale up/down, registry tự cập nhật
- Health monitoring: phát hiện service down nhanh chóng

**Implementation: NestJS Native (không cần external server)**

Sử dụng `@nestjs/microservices` với built-in service registry. Mỗi service tự register vào một shared registry (sử dụng Redis làm backing store).

```typescript
// libs/discovery/src/registry.service.ts
@Injectable()
export class ServiceRegistry {
  constructor(private redis: Redis) {}

  async register(service: ServiceInstance): Promise<void> {
    const key = `service:${service.name}:${service.instanceId}`;
    await this.redis.hset(key, {
      host: service.host,
      port: String(service.port),
      metadata: JSON.stringify(service.metadata || {}),
      registeredAt: String(Date.now()),
    });
    await this.redis.expire(key, 30); // TTL 30s — heartbeat
  }

  async heartbeat(instanceId: string, serviceName: string): Promise<void> {
    const key = `service:${serviceName}:${instanceId}`;
    await this.redis.expire(key, 30);
  }

  async deregister(serviceName: string, instanceId: string): Promise<void> {
    await this.redis.del(`service:${serviceName}:${instanceId}`);
  }

  async getInstances(serviceName: string): Promise<ServiceInstance[]> {
    const keys = await this.redis.keys(`service:${serviceName}:*`);
    const instances: ServiceInstance[] = [];

    for (const key of keys) {
      const data = await this.redis.hgetall(key);
      if (data && Object.keys(data).length > 0) {
        instances.push({
          name: serviceName,
          instanceId: key.split(':')[2],
          host: data.host,
          port: Number(data.port),
          metadata: JSON.parse(data.metadata || '{}'),
          registeredAt: Number(data.registeredAt),
        });
      }
    }
    return instances;
  }

  async getHealthyInstances(serviceName: string): Promise<ServiceInstance[]> {
    const instances = await this.getInstances(serviceName);
    const healthy: ServiceInstance[] = [];

    for (const instance of instances) {
      const isHealthy = await this.checkHealth(instance);
      if (isHealthy) healthy.push(instance);
    }
    return healthy;
  }

  private async checkHealth(instance: ServiceInstance): Promise<boolean> {
    try {
      const response = await fetch(`http://${instance.host}:${instance.port}/health`);
      return response.ok;
    } catch {
      return false;
    }
  }
}
```

**Discovery Module:**

```typescript
// libs/discovery/src/discovery.module.ts
@Module({
  providers: [ServiceRegistry, DiscoveryService],
  exports: [ServiceRegistry, DiscoveryService],
})
export class DiscoveryModule {}

// libs/discovery/src/discovery.service.ts
@Injectable()
export class DiscoveryService {
  constructor(private registry: ServiceRegistry) {}

  async resolve(serviceName: string): Promise<ServiceInstance> {
    const instances = await this.registry.getHealthyInstances(serviceName);
    if (instances.length === 0) {
      throw new ServiceUnavailableException(
        `No healthy instance of ${serviceName} found`,
      );
    }
    // Round-robin load balancing
    return instances[Math.floor(Math.random() * instances.length)];
  }

  async resolveUrl(serviceName: string): Promise<string> {
    const instance = await this.resolve(serviceName);
    return `http://${instance.host}:${instance.port}`;
  }
}
```

**Service Registration (mỗi service gọi khi start):**

```typescript
// apps/auth-service/src/bootstrap.ts
@Injectable()
export class BootstrapService implements OnModuleInit, OnModuleDestroy {
  constructor(
    private registry: ServiceRegistry,
    private config: ConfigService,
  ) {}

  async onModuleInit() {
    const instanceId = uuidv4();
    await this.registry.register({
      name: 'auth-service',
      instanceId,
      host: this.config.get('HOST', 'localhost'),
      port: Number(this.config.get('PORT', 3000)),
      metadata: { version: '1.0.0', region: 'vn' },
    });

    // Heartbeat mỗi 10s
    this.heartbeatInterval = setInterval(() => {
      this.registry.heartbeat(instanceId, 'auth-service');
    }, 10000);
  }

  async onModuleDestroy() {
    clearInterval(this.heartbeatInterval);
    await this.registry.deregister('auth-service', this.instanceId);
  }
}
```

**API Gateway sử dụng Discovery để route:**

```typescript
// apps/api-gateway/src/gateway.module.ts
@Module({
  imports: [DiscoveryModule],
})
export class GatewayModule {}

// apps/api-gateway/src/proxy.service.ts
@Injectable()
export class ProxyService {
  constructor(private discovery: DiscoveryService) {}

  async callService(serviceName: string, pattern: any, data: any) {
    const instance = await this.discovery.resolve(serviceName);

    const client = ClientProxyFactory.create({
      transport: Transport.TCP,
      options: {
        host: instance.host,
        port: instance.port,
      },
    });

    return client.send(pattern, data).toPromise();
  }
}
```

**Health Check Endpoint (mỗi service cần implement):**

```typescript
// apps/auth-service/src/health.controller.ts
@Controller('health')
export class HealthController {
  @Get()
  check() {
    return {
      status: 'ok',
      service: 'auth-service',
      timestamp: new Date().toISOString(),
    };
  }

  @Get('ready')
  ready() {
    // Check database, redis, rabbitmq connectivity
    return { status: 'ready' };
  }

  @Get('live')
  live() {
    return { status: 'alive' };
  }
}
```

**Discovery Config trong docker-compose:**

```yaml
# docker-compose.yml
services:
  discovery-server:
    build:
      context: ./apps/discovery-server
    ports:
      - "8500:8500"
    environment:
      - NODE_ENV=production
      - REDIS_HOST=redis
      - REDIS_PORT=6379
    depends_on:
      - redis
    networks:
      - lingo-network
    healthcheck:
      test: ["CMD", "curl", "-f", "http://localhost:8500/health"]
      interval: 10s
      timeout: 5s
      retries: 5

  # Tất cả services đều depends_on discovery-server và phải register
  auth-service:
    depends_on:
      discovery-server:
        condition: service_healthy
```

---

## 4. Database Strategy

### MongoDB — Single Instance, Isolated Databases

```
MongoDB Instance (27017)
├── auth_db              — auth-service
├── user_db              — user-service
├── course_db            — course-service
├── practice_db          — practice-service
├── exam_db              — exam-service
├── progress_db          — progress-service
├── notification_db      — notification-service
└── ai_db                — ai-service
```

**Tại sao chọn MongoDB cho tất cả:**
- Schema linh hoạt — phù hợp nội dung học tập có cấu trúc thay đổi
- Horizontal scaling qua sharding khi cần
- JSON-like documents phù hợp NestJS/TypeScript ecosystem
- Đọc nhiều > ghi nhiều — use case học tập
- Quản lý đơn giản (1 loại database)

**Nhược điểm & Giải pháp:**
- Không có multi-document ACID → dùng Saga pattern cho cross-service transactions
- eventual consistency → event-driven updates

**Connection string pattern:**
```
mongodb://mongo:27017/<db_name>?authSource=admin
```

---

## 5. Inter-Service Communication

### 4.1. Synchronous — TCP Transport (NestJS Microservices)

Dùng cho request-response cần kết quả ngay lập tức.

```
┌─────────────┐    TCP (port)     ┌─────────────┐
│ API Gateway │ ────────────────▶│ auth-service│  :3000
│   :8080    │ ◀─────────────── │             │
└─────────────┘                  └─────────────┘
       │
       │ TCP (port)
       ▼
┌─────────────────┐
│  user-service   │  :3001
│  course-service │  :3002
│  practice-svc   │  :3003
│  exam-service   │  :3004
│  progress-svc   │  :3005
│  notification-svc│ :3006
│  ai-service     │  :3007
└─────────────────┘
```

**Pattern trong code:**

```typescript
// API Gateway — gọi service khác qua TCP
@MessagePattern({ cmd: 'validate-token' }, transport.TCP)
validateToken(@Payload() payload: { token: string }) {
  return this.authClient.send(payload);
}

// Hoặc dùng ClientProxy
constructor() {
  this.authClient = ClientProxyFactory.create({
    transport: Transport.TCP,
    options: { host: 'auth-service', port: 3000 }
  });
}
```

### 4.2. Asynchronous — RabbitMQ Events

Dùng cho các tác vụ không cần response ngay, fire-and-forget.

```
┌────────────────────────────────────────────────────────────────┐
│                    RABBITMQ                                    │
│  Exchange: lingo.events (topic)                                │
│                                                                  │
│  Routing Key Pattern: <entity>.<action>                         │
│    e.g., user.registered, course.enrolled, exam.completed      │
└────────────────────────────────────────────────────────────────┘

Producer (service A) ──publish──▶ Exchange ──route──▶ Queue(s)
                                                    │
Consumer (service B) ◀──subscribe───────────────────┘
```

**Routing Keys:**

| Event | Routing Key | Producer | Consumers |
|-------|------------|----------|-----------|
| User đăng ký | `user.registered` | auth-service | user-service, notification-service |
| User cập nhật profile | `user.profile.updated` | user-service | — |
| Đăng ký khóa học | `course.enrolled` | course-service | progress-service, notification-service |
| Hoàn thành bài học | `lesson.completed` | course-service | progress-service |
| Hoàn thành bài thi | `exam.completed` | exam-service | progress-service, notification-service |
| Mở khóa achievement | `achievement.unlocked` | progress-service | notification-service, community-service |
| Học từ mới | `vocabulary.learned` | practice-service | progress-service |
| Gửi notification | `notification.send` | * | notification-service |
| Chat với AI | `ai.chat` | user-service | ai-service |
| Dịch text | `ai.translate` | * | ai-service |

**Pattern trong code:**

```typescript
// Producer — publish event
@Injectable()
class CourseService {
  constructor(private readonly eventBus: EventBus) {}

  async enrollCourse(userId: string, courseId: string) {
    // business logic...
    this.eventBus.publish(new CourseEnrolledEvent(userId, courseId));
  }
}

// Consumer — subscribe event
@Injectable()
class NotificationHandler {
  @EventHandler(CourseEnrolledEvent)
  async handleCourseEnrolled(event: CourseEnrolledEvent) {
    // send welcome notification
  }
}
```

---

## 6. Authentication & Authorization

### 5.1. JWT Authentication Flow

```
┌──────────┐    1. POST /auth/login      ┌─────────────┐
│  Client  │ ──────────────────────────▶ │ API Gateway │
│          │ ◀────────────────────────── │   :8080     │
└──────────┘    2. JWT Access Token       └──────┬──────┘
  (15 phút)           +                         │
                       Refresh Token             │ 3. TCP validate
                       (7 ngày)                  ▼
                   ┌─────────────────────────┌─────────────┐
                   │      Redis             │ auth-service │
                   │   :6379                │    :3000    │
                   │  • Refresh tokens     └─────────────┘
                   │  • Blacklist tokens
                   └─────────────────────────┘
```

**Access Token (JWT):**
- Thời hạn: 15 phút
- Payload: `{ sub: userId, email, roles, iat, exp }`
- Thuật toán: RS256 (RSA private key sign, public key verify)
- Nơi lưu: Memory (client-side)

**Refresh Token:**
- Thời hạn: 7 ngày
- Payload: `{ sub: userId, jti: uuid, type: 'refresh' }`
- Lưu trong Redis: `refresh_token:<jti>` → user data
- Gửi qua HttpOnly, Secure cookie

**Token Blacklist (Logout):**
- Khi logout: thêm JWT ID (`jti`) vào Redis set `token_blacklist`
- TTL = thời gian còn lại của token
- Khi validate: check `jti` có trong blacklist không

### 5.2. Role-Based Access Control (RBAC)

```
┌──────────────────────────────────────────────┐
│                  ROLES                        │
│                                              │
│   USER ──▶ Basic access (học tập)           │
│     │                                        │
│     ├── TEACHER ──▶ Tạo nội dung, quản lý   │
│     │               khóa học                 │
│     │                                        │
│     └── ADMIN ──▶ Toàn quyền hệ thống       │
│                                              │
└──────────────────────────────────────────────┘
```

**API Permissions Matrix:**

| Endpoint | USER | TEACHER | ADMIN |
|----------|------|---------|-------|
| `GET /courses` | ✓ | ✓ | ✓ |
| `POST /courses` | ✗ | ✓ | ✓ |
| `PUT /courses/:id` | ✗ | Owner | ✓ |
| `DELETE /courses/:id` | ✗ | ✗ | ✓ |
| `POST /admin/users` | ✗ | ✗ | ✓ |

### 5.3. Shared Auth Library

```typescript
// libs/auth-lib/src/
├── strategies/
│   └── jwt.strategy.ts        // Passport JWT strategy
├── guards/
│   ├── jwt-auth.guard.ts      // Verify JWT
│   ├── jwt-refresh.guard.ts   // Verify refresh token
│   └── roles.guard.ts         // Check roles
├── decorators/
│   ├── current-user.decorator.ts  // @CurrentUser()
│   └── roles.decorator.ts         // @Roles('ADMIN')
├── interfaces/
│   ├── jwt-payload.interface.ts
│   └── user.interface.ts
└── auth-lib.module.ts
```

---

## 7. Cấu trúc Monorepo

```
lingo-sphere/
│
├── apps/
│   ├── discovery-server/         # Service Registry & Discovery
│   │   └── src/
│   │       ├── main.ts
│   │       ├── app.module.ts
│   │       ├── registry/
│   │       │   ├── registry.service.ts
│   │       │   ├── registry.controller.ts
│   │       │   └── registry.module.ts
│   │       ├── health/
│   │       │   └── health.controller.ts
│   │       └── dto/
│   │           └── service-instance.dto.ts
│   │
│   ├── api-gateway/              # BFF Gateway
│   │   ├── src/
│   │   │   ├── main.ts
│   │   │   ├── app.module.ts
│   │   │   ├── gateway.module.ts
│   │   │   ├── auth/
│   │   │   │   ├── auth.controller.ts
│   │   │   │   ├── auth.service.ts
│   │   │   │   └── dto/
│   │   │   ├── course/
│   │   │   │   ├── course.controller.ts
│   │   │   │   └── dto/
│   │   │   ├── common/
│   │   │   │   ├── filters/
│   │   │   │   │   └── http-exception.filter.ts
│   │   │   │   ├── interceptors/
│   │   │   │   │   └── logging.interceptor.ts
│   │   │   │   └── middleware/
│   │   │   │       └── rate-limit.middleware.ts
│   │   │   └── redis/
│   │   │       └── redis.service.ts
│   │   ├── test/
│   │   └── tsconfig.app.json
│   │
│   ├── auth-service/             # Identity & Access
│   │   └── src/
│   │       ├── main.ts
│   │       ├── app.module.ts
│   │       ├── auth/
│   │       │   ├── auth.controller.ts
│   │       │   ├── auth.service.ts
│   │       │   ├── auth.module.ts
│   │       │   └── strategies/
│   │       ├── user/
│   │       │   ├── user.controller.ts
│   │       │   ├── user.service.ts
│   │       │   └── user.module.ts
│   │       └── schemas/
│   │           └── user.schema.ts
│   │
│   ├── user-service/             # User Profile
│   │
│   ├── course-service/           # Learning Content
│   │
│   ├── practice-service/         # Vocab & Grammar
│   │
│   ├── exam-service/             # TOEIC Testing
│   │
│   ├── progress-service/         # Progress Tracking
│   │
│   ├── notification-service/     # Notifications
│   │
│   └── ai-service/               # AI Chatbot & Translation
│
├── libs/
│   ├── common/                   # Decorators, Interceptors, Guards
│   │   └── src/
│   │       ├── decorators/
│   │       │   ├── public.decorator.ts
│   │       │   └── response.decorator.ts
│   │       ├── interceptors/
│   │       │   ├── logging.interceptor.ts
│   │       │   └── transform.interceptor.ts
│   │       ├── filters/
│   │       │   └── all-exceptions.filter.ts
│   │       └── interfaces/
│   │           └── pagination.interface.ts
│   │
│   ├── auth-lib/                 # JWT, Guards, Strategies
│   │   └── src/
│   │       ├── strategies/
│   │       │   └── jwt.strategy.ts
│   │       ├── guards/
│   │       │   ├── jwt-auth.guard.ts
│   │       │   ├── roles.guard.ts
│   │       │   └── guest.guard.ts
│   │       ├── decorators/
│   │       │   ├── current-user.decorator.ts
│   │       │   ├── roles.decorator.ts
│   │       │   └── public.decorator.ts
│   │       ├── auth-lib.module.ts
│   │       └── index.ts
│   │
│   ├── database/                 # MongoDB Connection Factory
│   │   └── src/
│   │       ├── mongoose.module.ts
│   │       ├── database.config.ts
│   │       └── indexes/
│   │           └── mongodb-indexes.ts
│   │
│   ├── dto-validation/           # Shared DTOs
│   │   └── src/
│   │       ├── create-user.dto.ts
│   │       ├── update-user.dto.ts
│   │       ├── login.dto.ts
│   │       ├── register.dto.ts
│   │       ├── pagination.dto.ts
│   │       └── index.ts
│   │
│   ├── errors/                   # Custom Exceptions
│   │   └── src/
│   │       ├── exceptions/
│   │       │   ├── business.exception.ts
│   │       │   ├── not-found.exception.ts
│   │       │   └── forbidden.exception.ts
│   │       ├── filters/
│   │       │   └── http-exception.filter.ts
│   │       ├── codes.ts           # Error code constants
│   │       └── index.ts
│   │
│   ├── events/                   # RabbitMQ Events
│   │   └── src/
│   │       ├── user/
│   │       │   ├── user-registered.event.ts
│   │       │   └── user-profile-updated.event.ts
│   │       ├── course/
│   │       │   ├── course-enrolled.event.ts
│   │       │   └── lesson-completed.event.ts
│   │       ├── exam/
│   │       │   └── exam-completed.event.ts
│   │       ├── progress/
│   │       │   └── achievement-unlocked.event.ts
│   │       ├── practice/
│   │       │   └── vocabulary-learned.event.ts
│   │       ├── event-bus.module.ts
│   │       └── event-handler.decorator.ts
│   │
│   ├── logging/                  # Winston Logger
│   │   └── src/
│   │       ├── logger.module.ts
│   │       ├── logger.service.ts
│   │       └── logger.config.ts
│   │
│   └── queue/                    # RabbitMQ Producer/Consumer
│       └── src/
│           ├── producer/
│           │   └── rabbitmq.producer.ts
│           ├── consumer/
│           │   └── rabbitmq.consumer.ts
│           ├── rabbitmq.module.ts
│           └── rabbitmq.config.ts
│
├── deployments/
│   └── docker/
│       ├── Dockerfile.service    # Multi-stage build cho service
│       ├── Dockerfile.gateway
│       ├── docker-compose.yml    # Full stack
│       ├── docker-compose.dev.yml
│       └── nginx/
│           └── gateway.conf
│
├── config/
│   └── development/
│       ├── auth-service.env
│       ├── user-service.env
│       └── ...
│
├── nest-cli.json
├── tsconfig.json                 # Base config
├── tsconfig.base.json
├── package.json
└── README.md
```

---

## 8. Shared Libraries Chi tiết

### 7.1. `@lingo-sphere/common`

Chứa decorators, interceptors, filters dùng chung.

```typescript
// Ví dụ sử dụng
@Public()           // Bỏ qua JWT verification
@ResponseSuccess()  // Transform response { data, meta }
@Paginated(Course)  // Phân trang tự động
```

### 7.2. `@lingo-sphere/auth-lib`

JWT authentication hoàn chỉnh.

```typescript
// Service sử dụng
@Injectable()
export class CourseService {
  @UseGuards(JwtAuthGuard)
  async enroll(@CurrentUser() user: User) { }
}

// Gateway sử dụng (verify only, không generate)
@Injectable()
export class AuthGateway {
  @UseGuards(JwtAuthGuard)
  async validate(@CurrentUser() user: User) { }
}
```

### 7.3. `@lingo-sphere/database`

Factory pattern cho MongoDB connection.

```typescript
// Service sử dụng
@Module({
  imports: [
    DatabaseModule.forRoot({
      uri: process.env.MONGODB_URI,
      dbName: 'auth_db',
    }),
  ],
})
export class AuthModule {}
```

### 7.4. `@lingo-sphere/events`

Event definitions cho RabbitMQ.

```typescript
// Import và sử dụng
import { UserRegisteredEvent } from '@lingo-sphere/events';

@Injectable()
class AuthService {
  constructor(private readonly eventBus: EventBus) {}

  async register(dto: RegisterDto) {
    const user = await this.userRepo.create(dto);
    this.eventBus.publish(new UserRegisteredEvent(user.id, user.email));
    return user;
  }
}
```

### 7.5. `@lingo-sphere/errors`

Custom exceptions với error codes.

```typescript
// Error codes
export enum ErrorCode {
  USER_NOT_FOUND = 'USER_001',
  INVALID_CREDENTIALS = 'AUTH_001',
  TOKEN_EXPIRED = 'AUTH_002',
  COURSE_NOT_FOUND = 'COURSE_001',
  ENROLLMENT_EXISTS = 'COURSE_002',
}

// Sử dụng
throw new BusinessException(ErrorCode.INVALID_CREDENTIALS);
```

### 7.6. `@lingo-sphere/queue`

RabbitMQ producer/consumer decorators.

```typescript
// Producer
@Injectable()
class CourseService {
  @EventPublisher('course.enrolled')
  publishCourseEnrolled(data: CourseEnrolledEvent) { }
}

// Consumer
@Injectable()
class ProgressService {
  @EventConsumer('course.enrolled')
  async handleCourseEnrolled(data: CourseEnrolledEvent) { }
}
```

### 7.7. `@lingo-sphere/logging`

Winston logger với structured logging.

```typescript
// Sử dụng
this.logger.log('User logged in', { userId, ip });
this.logger.error('Payment failed', { error, userId });
```

### 7.8. `@lingo-sphere/dto-validation`

Reusable DTOs.

```typescript
// Sử dụng
import { CreateUserDto, PaginationDto } from '@lingo-sphere/dto-validation';

@Post()
async create(@Body() dto: CreateUserDto) { }

@Get()
async findAll(@Query() query: PaginationDto) { }
```

---

## 9. API Gateway Responsibilities

### 8.1. Request Flow

```
Client Request
     │
     ▼
┌─────────────────────────┐
│   Rate Limiting          │  ← Redis (sliding window)
│   (100 req/min per IP)  │
└────────────┬────────────┘
             │
             ▼
┌─────────────────────────┐
│   CORS Check             │  ← Whitelist domains
└────────────┬────────────┘
             │
             ▼
┌─────────────────────────┐
│   Authentication         │  ← Verify JWT (không generate)
│   (JwtAuthGuard)         │     Redirect sang auth-service
└────────────┬────────────┘
             │
             ▼
┌─────────────────────────┐
│   Request Logging        │  ← Winston
└────────────┬────────────┘
             │
             ▼
    Route to Service (TCP)
```

### 8.2. API Routes

```
# Auth (proxy to auth-service :3000)
POST   /auth/register
POST   /auth/login
POST   /auth/refresh
POST   /auth/logout
GET    /auth/me

# User (proxy to user-service :3001)
GET    /users/profile
PUT    /users/profile
PUT    /users/preferences

# Course (proxy to course-service :3002)
GET    /courses
GET    /courses/:id
POST   /courses              [TEACHER, ADMIN]
PUT    /courses/:id          [TEACHER (owner), ADMIN]
DELETE /courses/:id          [ADMIN]
POST   /courses/:id/enroll
GET    /courses/:id/lessons
PUT    /lessons/:id/complete

# Practice (proxy to practice-service :3003)
GET    /practice/vocabulary
GET    /practice/grammar
POST   /practice/vocabulary/:id/learn
POST   /practice/grammar/:id/submit

# Exam (proxy to exam-service :3004)
GET    /exams
GET    /exams/:id
POST   /exams/:id/start
POST   /exams/:id/submit
GET    /exams/:id/results

# Progress (proxy to progress-service :3005)
GET    /progress
GET    /progress/achievements
GET    /progress/statistics

# AI (proxy to ai-service :3007)
POST   /ai/chat
POST   /ai/translate
GET    /ai/conversation-history

# Notification (proxy to notification-service :3006)
GET    /notifications
PUT    /notifications/:id/read
PUT    /notifications/read-all
```

---

## 10. Docker & Infrastructure

### 9.1. Docker Compose Overview

```yaml
# services
api-gateway:         image, port 8080:8080
auth-service:        image, port 3000:3000
user-service:        image, port 3001:3001
course-service:      image, port 3002:3002
practice-service:    image, port 3003:3003
exam-service:        image, port 3004:3004
progress-service:    image, port 3005:3005
notification-service: image, port 3006:3006
ai-service:          image, port 3007:3007

# databases
mongodb:             image mongo:7, port 27017:27017
redis:               image redis:7-alpine, port 6379:6379

# message broker
rabbitmq:            image rabbitmq:3-management, ports 5672:5672, 15672:15672

# observability
prometheus:          image prom/prometheus
grafana:             image grafana/grafana
```

### 9.2. Dockerfile.service Template

```dockerfile
# Stage 1: Build
FROM node:20-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build --workspace=apps/<service-name>

# Stage 2: Production
FROM node:20-alpine AS production
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY --from=builder /app/dist ./dist
EXPOSE <port>
CMD ["node", "dist/apps/<service-name>/main.js"]
```

---

## 11. Lộ trình triển khai

### Phase 1 — Foundation & Core (Tuần 1-6)

**Mục tiêu:** Nền tảng hoàn chỉnh, auth-service production-ready.

#### 1.1. Infrastructure Setup (Tuần 1)

- [ ] Setup `nest-cli.json` monorepo structure (10 services: discovery + 9 business services)
- [ ] Cấu hình `tsconfig.base.json`, `tsconfig.json` cho monorepo
- [ ] Cài đặt root dependencies (`@nestjs/*`, `mongoose`, `ioredis`, `amqplib`, `winston`, `class-validator`, etc.)
- [ ] Tạo `docker-compose.yml` với MongoDB, Redis, RabbitMQ, discovery-server
- [ ] Tạo Dockerfiles cho tất cả services
- [ ] Setup development workflow (concurrently start all services)

#### 1.2. Shared Libraries (Tuần 2)

- [ ] `@lingo-sphere/common` — decorators, interceptors, filters
- [ ] `@lingo-sphere/auth-lib` — JWT strategy, guards, RSA key management
- [ ] `@lingo-sphere/database` — Mongoose factory
- [ ] `@lingo-sphere/dto-validation` — base DTOs
- [ ] `@lingo-sphere/errors` — exception system, error codes
- [ ] `@lingo-sphere/logging` — Winston logger với structured logging
- [ ] `@lingo-sphere/events` — event class definitions
- [ ] `@lingo-sphere/queue` — RabbitMQ producer/consumer
- [ ] `@lingo-sphere/discovery` — service registry, discovery service, heartbeat

#### 1.3. Discovery Server (Tuần 3)

- [ ] Setup discovery-server NestJS app
- [ ] Implement `ServiceRegistry` — Redis-backed registry
  - `register()` — đăng ký service instance với TTL 30s
  - `deregister()` — hủy đăng ký khi service shutdown
  - `heartbeat()` — gia hạn TTL, gọi mỗi 10s
  - `getInstances()` — lấy tất cả instances của service
  - `getHealthyInstances()` — lấy instances đang healthy
- [ ] Implement health check endpoints:
  - `GET /health` — overall health
  - `GET /services` — list all registered services
  - `GET /services/:name` — list instances của service
  - `GET /services/:name/:instanceId` — instance details
- [ ] Implement `DiscoveryService` cho client services:
  - `resolve()` — round-robin load balancing
  - `resolveUrl()` — trả về URL của instance
- [ ] Add health check endpoint vào tất cả services
- [ ] Test discovery flow: service start → register → heartbeat → deregister on shutdown

#### 1.4. API Gateway (Tuần 3-4)

- [ ] Setup gateway với microservices transport (TCP)
- [ ] Integrate Discovery Service để resolve service URLs động
- [ ] Implement rate limiting middleware (Redis sliding window)
- [ ] Implement CORS middleware
- [ ] Implement JWT verification guard (verify-only, không sign)
- [ ] Implement request logging interceptor
- [ ] Implement global exception filter
- [ ] Setup routes proxying đến tất cả services qua discovery
- [ ] Health check endpoint (`/health`)

#### 1.5. Auth Service (Tuần 4-5)

- [ ] User schema: `{ _id, email, passwordHash, firstName, lastName, roles, createdAt, updatedAt }`
- [ ] Register endpoint: hash password, create user, publish `user.registered` event
- [ ] Login endpoint: verify credentials, generate JWT access + refresh tokens
- [ ] Refresh token endpoint: validate refresh, generate new access token
- [ ] Logout endpoint: blacklist token trong Redis
- [ ] Me endpoint: get current user profile
- [ ] Redis integration: refresh token storage, blacklist
- [ ] RSA key pair setup cho JWT signing
- [ ] Service registration với Discovery Server (bootstrap)
- [ ] Unit tests cho auth flows
- [ ] Integration tests với real Redis

#### 1.6. User Service (Tuần 6)

- [ ] User profile schema: `{ _id, userId, avatar, bio, preferences, stats }`
- [ ] Get/Update profile endpoints
- [ ] Update preferences endpoint
- [ ] Listen `user.registered` event → create profile document
- [ ] Listen `user.profile.updated` event → audit log
- [ ] Service registration với Discovery Server (bootstrap)

---

### Phase 2 — Learning Services (Tuần 7-10)

**Mục tiêu:** Course, Practice, Exam, Progress services hoạt động đầy đủ.

#### 2.1. Course Service (Tuần 7)

- [ ] Course schema: `{ _id, title, description, instructorId, level, lessons[], enrolledCount, createdAt }`
- [ ] Lesson schema: `{ _id, courseId, title, content, type, order, duration }`
- [ ] CRUD endpoints cho courses (RBAC: TEACHER tạo, ADMIN xóa)
- [ ] Enrollment endpoint: increment enrolledCount, publish `course.enrolled`
- [ ] Complete lesson endpoint: publish `lesson.completed`
- [ ] Course listing với filters (level, search, pagination)

#### 2.2. Practice Service (Tuần 8)

- [ ] Vocabulary schema: `{ _id, word, phonetic, meaning, examples[], level }`
- [ ] Grammar schema: `{ _id, title, explanation, exercises[] }`
- [ ] Vocabulary practice endpoints
- [ ] Grammar practice endpoints
- [ ] Submit answer endpoint: validate, update progress
- [ ] Publish `vocabulary.learned` event
- [ ] Spaced repetition logic (sử dụng reviewDate)

#### 2.3. Exam Service (Tuần 9)

- [ ] Exam schema: `{ _id, title, type, duration, sections[], passingScore }`
- [ ] Question schema: `{ _id, examId, type, content, options[], correctAnswer }`
- [ ] Start exam endpoint: create exam session
- [ ] Submit exam endpoint: calculate score, publish `exam.completed`
- [ ] Get results endpoint
- [ ] TOEIC format support (7 sections)

#### 2.4. Progress Service (Tuần 10)

- [ ] Progress schema: `{ _id, userId, courseId, completedLessons[], score, lastActivity }`
- [ ] Achievement schema: `{ _id, name, description, icon, criteria }`
- [ ] Listen `course.enrolled`, `lesson.completed`, `exam.completed`, `vocabulary.learned`
- [ ] Progress calculation (percentage complete)
- [ ] Achievement unlock logic
- [ ] Publish `achievement.unlocked` event
- [ ] Leaderboard endpoint

---

### Phase 3 — Supporting Services (Tuần 11-14)

**Mục tiêu:** Notification, AI services và production hardening.

#### 3.1. Notification Service (Tuần 11)

- [ ] Notification schema: `{ _id, userId, type, title, message, read, data }`
- [ ] Listen tất cả events, create notification records
- [ ] Get notifications endpoint
- [ ] Mark read endpoints
- [ ] Email integration (sử dụng queue)
- [ ] Push notification setup (Firebase Cloud Messaging)

#### 3.2. AI Service (Tuần 12-13)

- [ ] Conversation schema: `{ _id, userId, messages[] }`
- [ ] Message schema: `{ _id, conversationId, role, content, timestamp }`
- [ ] Chat endpoint: store message, call AI provider, store response
- [ ] Translation endpoint
- [ ] AI provider integration (OpenAI/Anthropic)
- [ ] Rate limiting per user
- [ ] Conversation history endpoint

#### 3.3. Service Catalog (Tuần 14)

- [ ] OpenAPI/Swagger documentation cho gateway
- [ ] API versioning (`/v1/`, `/v2/`)
- [ ] API deprecation policy
- [ ] Consumer-driven contracts (Pact)

---

### Phase 4 — Production & Scale (Tuần 15-16)

**Mục tiêu:** Production-ready deployment và monitoring.

#### 4.1. Kubernetes Setup

- [ ] K8s manifests cho tất cả services
- [ ] Ingress controller configuration
- [ ] Horizontal Pod Autoscaling (HPA)
- [ ] Pod Disruption Budgets
- [ ] Resource limits và requests

#### 4.2. Observability

- [ ] Prometheus metrics (request count, latency, error rate)
- [ ] Grafana dashboards
- [ ] Distributed tracing (OpenTelemetry/Jaeger)
- [ ] Log aggregation (ELK stack hoặc Loki)
- [ ] Alerting rules

#### 4.3. CI/CD

- [ ] GitHub Actions workflow
- [ ] Build → Test → Lint → Docker Build → Push
- [ ] Helm chart cho Kubernetes deployment
- [ ] Blue-green deployment strategy
- [ ] Database migration scripts (MongoDB)

#### 4.4. Security Hardening

- [ ] Security scan (Trivy, Snyk)
- [ ] Secrets management (Vault hoặc K8s secrets)
- [ ] Network policies (K8s)
- [ ] WAF rules (CloudFlare/AWS WAF)
- [ ] Penetration testing

---

## 12. Critical Files

### Cần tạo mới

| File | Mô tả |
|------|--------|
| `apps/discovery-server/src/` | Service registry, health checks, Redis integration |
| `apps/api-gateway/src/` | Full implementation + discovery integration |
| `apps/auth-service/src/auth/` | Auth module (login, register, refresh) |
| `apps/auth-service/src/user/` | User module (CRUD) |
| `apps/auth-service/src/schemas/` | Mongoose schemas |
| `apps/auth-service/src/bootstrap/` | Service registration, heartbeat |
| `apps/user-service/src/` | User profile service |
| `apps/course-service/src/` | Course & lesson service |
| `apps/practice-service/src/` | Vocab & grammar service |
| `apps/exam-service/src/` | Exam service |
| `apps/progress-service/src/` | Progress tracking |
| `apps/notification-service/src/` | Notification service |
| `apps/ai-service/src/` | AI chatbot service |
| `libs/common/src/` | Common utilities |
| `libs/auth-lib/src/` | Auth library |
| `libs/database/src/` | Database module |
| `libs/dto-validation/src/` | DTOs |
| `libs/errors/src/` | Error handling |
| `libs/events/src/` | Event definitions |
| `libs/logging/src/` | Logger |
| `libs/queue/src/` | RabbitMQ module |
| `libs/discovery/` | Discovery library (registry service, discovery service) |
| `deployments/docker/Dockerfile.*` | Dockerfiles |
| `deployments/docker/docker-compose.yml` | Full stack |
| `deployments/k8s/` | K8s manifests |

### Cần cập nhật

| File | Thay đổi |
|------|-----------|
| `nest-cli.json` | Thêm discovery-server + 9 services |
| `package.json` | Dependencies cho tất cả services |
| `tsconfig.json` | References cho all projects |

---

## 13. Verification Checklist

### Phase 1 Complete ✓ Khi:

- [ ] `docker-compose up` chạy thành công tất cả services
- [ ] Auth register → nhận được `user.registered` event ở user-service
- [ ] Auth login → nhận JWT, có thể gọi protected endpoint qua gateway
- [ ] Refresh token → nhận access token mới
- [ ] Logout → token bị blacklist, không sử dụng được
- [ ] Health check `/health` trả về status của tất cả services
- [ ] Rate limiting trigger đúng (101 req/min → 429)
- [ ] Invalid JWT → 401 Unauthorized
- [ ] Missing RBAC permission → 403 Forbidden

### Phase 2 Complete ✓ Khi:

- [ ] Enroll course → progress được tạo, notification được gửi
- [ ] Complete lesson → progress updated, achievement check
- [ ] Submit exam → score calculated, results available
- [ ] Practice vocabulary → spaced repetition scheduling
- [ ] All RBAC permissions enforced đúng

### Phase 3 Complete ✓ Khi:

- [ ] AI chat → response từ AI provider, conversation stored
- [ ] All notification types trigger (in-app, email, push)
- [ ] Swagger docs complete và accurate

### Phase 4 Complete ✓ Khi:

- [ ] K8s deployment thành công
- [ ] HPA scale up/down đúng
- [ ] Prometheus metrics available
- [ ] Grafana dashboards functional
- [ ] CI/CD pipeline chạy tự động
- [ ] Security scan pass

---

## 14. Tech Stack Summary

| Category | Technology |
|----------|------------|
| Runtime | Node.js 20 LTS |
| Language | TypeScript 5.x |
| Framework | NestJS 10.x |
| Database | MongoDB 7.0 |
| Cache/Session | Redis 7 |
| Message Broker | RabbitMQ 3 |
| Service Discovery | NestJS Native (Redis-backed) |
| API Gateway | NestJS Microservices (TCP) |
| Container | Docker, Kubernetes |
| CI/CD | GitHub Actions |
| Monitoring | Prometheus, Grafana |
| Logging | Winston |
| Testing | Jest |
| Auth | JWT (RS256), RBAC |
| API Docs | Swagger/OpenAPI |
