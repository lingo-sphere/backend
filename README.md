# Lingo-Sphere — Microservice Backend

## Tổng quan

**Lingo-Sphere** là nền tảng học tiếng Anh TOEIC với kiến trúc microservice, mỗi service sở hữu database riêng, giao tiếp đồng bộ qua TCP và bất đồng bộ qua RabbitMQ.

> 📖 **Dành cho Thành viên Mới / Onboarding:** Xem ngay tài liệu [ONBOARDING_GUIDE.md](file:///d:/lingo-sphere/backend/ONBOARDING_GUIDE.md) để nắm toàn bộ luồng code chạy từ A-Z và hướng dẫn tạo feature mới.

---

## 1. Kiến trúc tổng thể

```
                                                                                                    ┌─────────────────────┐
                                                                                                    │  DISCOVERY SERVER   │
                                                                                                    │    (Port: 8500)     │
                                                                                                    │                     │
                                                                                                    │  Service Registry   │
                                                                                                    │  Health Checks      │
                                                                                                    └──────────┬──────────┘
                                                                                                               │
                                                    -. Register / Lookup .->                          │
                                                                                                               │
┌─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────┐
│                                                                                                                                     │
│                                                        CLIENTS (Web, Mobile, API)                                           │
│                                                               │                                                                │
│                                                               ▼                                                                │
│                                                       ┌──────────────┐                                                     │
│                                                       │ API GATEWAY  │  -. Register / Lookup .->                           │
│                                                       │  Port: 8080  │                                                     │
│                                                       └──────┬───────┘                                                     │
│                                                             │                                                                 │
│                                                    ──────── ─┘ └──────────                                           │
│                                                   (TCP gọi service thực tế)                                              │
│                                                             │                                                                 │
│    -. Register / Lookup .->    -. Register / Lookup .->    │    -. Register / Lookup .->    -. Register / Lookup .->    │
│    ┌──────────────┐              ┌──────────────┐           │         ┌──────────────┐              ┌──────────────┐         │
│    │Auth Service  │              │ User Service │           │         │Course Service│              │Practice Svc  │         │
│    │  Port: 3000  │              │  Port: 3001  │           │         │  Port: 3002  │              │  Port: 3003  │         │
│    └──────────────┘              └──────────────┘           │         └──────────────┘              └──────────────┘         │
│                                                             │                                                                 │
│    -. Register / Lookup .->    -. Register / Lookup .->    │    -. Register / Lookup .->    -. Register / Lookup .->    │
│    ┌──────────────┐              ┌──────────────┐           │         ┌──────────────┐              ┌──────────────┐         │
│    │Exam Service  │              │Progress Svc  │           │         │Notification  │              │   AI Service │         │
│    │  Port: 3004  │              │  Port: 3005  │           │         │  Port: 3006  │              │  Port: 3007  │         │
│    └──────────────┘              └──────────────┘           │         └──────────────┘              └──────────────┘         │
│                                                             │                                                                 │
│                                                      ┌──────▼──────┐                                                      │
│                                                      │  RABBITMQ   │                                                      │
│                                                      │ Port: 5672  │                                                      │
│                                                      │ lingo.events│                                                      │
│                                                      └──────┬──────┘                                                      │
│                                                             │                                                                 │
│                                                      ┌──────▼──────┐                                                      │
│                                                      │  MONGODB    │                                                      │
│                                                      │Port: 27017  │                                                      │
│                                                      │  (10 DBs)   │                                                      │
│                                                      └─────────────┘                                                      │
│                                                             │                                                                 │
│                                                      ┌──────▼──────┐                                                      │
│                                                      │    REDIS    │                                                      │
│                                                      │ Port: 6379  │                                                      │
│                                                      │ Cache/Session│                                                     │
│                                                      └─────────────┘                                                      │
│                                                                                                                                     │
└─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────┘
```

### Quy ước luồng trong sơ đồ

| Loại kết nối | Ký hiệu | Mô tả |
|--------------|---------|--------|
| Luồng API thực tế | `──────▶` | Client → Gateway → Service |
| Register/Lookup | `-.─▶` | Service ↔ Discovery Server |

---


## 2. Công nghệ sử dụng

| Category | Technology | Mục đích |
|----------|------------|----------|
| Runtime | Node.js 20 LTS | JavaScript runtime |
| Language | TypeScript 5.x | Type-safe development |
| Framework | NestJS 10.x | Microservice architecture |
| API Gateway | NestJS Microservices (TCP) | Routing, Rate limiting, Auth |
| Database | MongoDB 7.0 | Document store per service |
| Cache/Session | Redis 7 | Sessions, tokens, rate limits |
| Message Broker | RabbitMQ 3 | Async event-driven communication |
| Service Discovery | Custom (Redis-backed) | Dynamic service registration |
| Container | Docker | Containerization |
| Monitoring | Prometheus, Grafana | Metrics & dashboards |
| Logging | Winston | Structured logging |
| Testing | Jest | Unit & integration tests |
| Auth | JWT (RS256), RBAC | Authentication & authorization |

---

## 3. Danh sách Services

| # | Service | Port | Database | Bounded Context |
|---|---------|------|----------|-----------------|
| 1 | `discovery-server` | 8500 | — | Service Registry & Discovery |
| 2 | `api-gateway` | 8080 | — | BFF Gateway, Routing, Rate Limiting |
| 3 | `auth-service` | 3000 | auth_db | Identity & Access Management |
| 4 | `user-service` | 3001 | user_db | User Profile & Preferences |
| 5 | `course-service` | 3002 | course_db | Learning Content & Curriculum |
| 6 | `practice-service` | 3003 | practice_db | Vocabulary & Grammar Practice |
| 7 | `exam-service` | 3004 | exam_db | TOEIC Testing & Scoring |
| 8 | `progress-service` | 3005 | progress_db | Progress Tracking & Achievements |
| 9 | `notification-service` | 3006 | notification_db | Email, Push & In-app Notifications |
| 10 | `ai-service` | 3007 | ai_db | AI Chatbot & Translation |

**Tổng: 10 services** — mỗi service là một NestJS application độc lập, build thành Docker image riêng.

---

## 4. Chi tiết từng Service

### 4.1. Discovery Server (Port: 8500)

**Discovery Server** là một thành phần trung tâm trong kiến trúc Microservices. Vai trò chính của nó là giúp các service trong hệ thống có thể tự động tìm thấy và giao tiếp với nhau mà không cần biết trước địa chỉ cụ thể của các service khác.

**Responsibilities:**
- Central registry cho tất cả services
- Health check monitoring
- Service-to-service discovery
- Load balancing info
- Metadata storage per service

**Tại sao cần Discovery Server:**
- Trong môi trường Docker/K8s, IP của services thay đổi khi container restart
- Services không biết host:port của services khác
- API Gateway cần biết gọi service nào ở đâu
- Dynamic scaling: khi service scale up/down, registry tự cập nhật
- Health monitoring: phát hiện service down nhanh chóng

**Endpoints:**

| Method | Endpoint | Mô tả |
|--------|----------|--------|
| GET | `/health` | Overall health status |
| GET | `/services` | List all registered services |
| GET | `/services/:name` | List instances của service |
| GET | `/services/:name/:instanceId` | Instance details |

**Implementation:**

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

  async getHealthyInstances(serviceName: string): Promise<ServiceInstance[]> {
    const instances = await this.getInstances(serviceName);
    return instances.filter(instance => this.checkHealth(instance));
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

---

### 4.2. API Gateway (Port: 8080)

**API Gateway** là điểm vào duy nhất của hệ thống, chịu trách nhiệm routing, authentication, rate limiting và giao tiếp với các services khác qua TCP.

**Responsibilities:**
- Rate Limiting (Redis sliding window)
- CORS handling
- JWT Authentication (verify only)
- Request Routing qua TCP
- Service Discovery integration
- Request/Response logging

**Request Flow:**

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
│   Authentication         │  ← Verify JWT (không sign)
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

**API Routes:**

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

### 4.3. Auth Service (Port: 3000)

**Auth Service** quản lý identity và access của người dùng.

**Responsibilities:**
- User registration & login
- JWT access token generation (RS256)
- Refresh token management (Redis)
- Token blacklist (logout)
- Password hashing (bcrypt)

**Token Flow:**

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

---

### 4.4. User Service (Port: 3001)

**User Service** quản lý profile và preferences của người dùng.

**Responsibilities:**
- User profile CRUD
- Preferences management
- Avatar & bio updates
- Listen events từ auth-service

**Listen Events:**
- `user.registered` → Tạo profile document

---

### 4.5. Course Service (Port: 3002)

**Course Service** quản lý nội dung học tập và curriculum.

**Responsibilities:**
- Course CRUD với RBAC
- Lesson management
- Enrollment tracking
- Publish events cho progress & notification

**Publish Events:**
- `course.enrolled` → progress-service, notification-service
- `lesson.completed` → progress-service

---

### 4.6. Practice Service (Port: 3003)

**Practice Service** quản lý vocabulary và grammar practice.

**Responsibilities:**
- Vocabulary management
- Grammar exercises
- Spaced repetition logic
- Progress tracking

**Publish Events:**
- `vocabulary.learned` → progress-service

---

### 4.7. Exam Service (Port: 3004)

**Exam Service** quản lý TOEIC testing và scoring.

**Responsibilities:**
- Exam session management
- Question & Answer handling
- Score calculation
- TOEIC format support (7 sections)

**Publish Events:**
- `exam.completed` → progress-service, notification-service

---

### 4.8. Progress Service (Port: 3005)

**Progress Service** theo dõi tiến độ học tập và achievements.

**Responsibilities:**
- Track enrolled courses, completed lessons
- Achievement unlocking
- Leaderboard
- Statistics

**Listen Events:**
- `course.enrolled`
- `lesson.completed`
- `exam.completed`
- `vocabulary.learned`

**Publish Events:**
- `achievement.unlocked` → notification-service

---

### 4.9. Notification Service (Port: 3006)

**Notification Service** quản lý notifications cho người dùng.

**Responsibilities:**
- In-app notifications
- Email notifications (via queue)
- Push notifications (Firebase)
- Mark read/unread

**Listen Events:**
- `user.registered`
- `course.enrolled`
- `exam.completed`
- `achievement.unlocked`

---

### 4.10. AI Service (Port: 3007)

**AI Service** cung cấp AI chatbot và translation.

**Responsibilities:**
- AI Chat (OpenAI/Anthropic)
- Translation
- Conversation history
- Rate limiting per user

---

## 5. Giao tiếp giữa các Services

### 5.1. Synchronous — TCP Transport

Dùng cho request-response cần kết quả ngay lập tức (Gateway → Service).

```
┌─────────────┐    TCP     ┌─────────────┐
│ API Gateway │ ──────────▶│ auth-service │
│   :8080    │ ◀────────── │   :3000     │
└─────────────┘             └─────────────┘
```

### 5.2. Asynchronous — RabbitMQ Events

Dùng cho fire-and-forget, cross-service updates.

```
Producer ──publish──▶ Exchange ──route──▶ Queue(s)
                                           │
Consumer ◀──subscribe───────────────────────┘
```

**Routing Keys:**

| Event | Routing Key | Producer | Consumers |
|-------|------------|----------|-----------|
| User đăng ký | `user.registered` | auth-service | user-service, notification-service |
| Đăng ký khóa học | `course.enrolled` | course-service | progress-service, notification-service |
| Hoàn thành bài học | `lesson.completed` | course-service | progress-service |
| Hoàn thành bài thi | `exam.completed` | exam-service | progress-service, notification-service |
| Học từ mới | `vocabulary.learned` | practice-service | progress-service |
| Mở khóa achievement | `achievement.unlocked` | progress-service | notification-service |

---

## 6. Database Strategy

### MongoDB — Single Instance, Multiple Databases

```
MongoDB (27017)
├── auth_db           → auth-service
├── user_db           → user-service
├── course_db         → course-service
├── practice_db       → practice-service
├── exam_db           → exam-service
├── progress_db       → progress-service
├── notification_db   → notification-service
└── ai_db             → ai-service
```

**Tại sao chọn MongoDB:**
- Schema linh hoạt — phù hợp nội dung học tập có cấu trúc thay đổi
- JSON-like documents phù hợp TypeScript ecosystem
- Horizontal scaling qua sharding khi cần
- Quản lý đơn giản (1 loại database)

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
│   │       ├── health/
│   │       └── dto/
│   │
│   ├── api-gateway/              # BFF Gateway
│   │   └── src/
│   │       ├── main.ts
│   │       ├── app.module.ts
│   │       ├── auth/
│   │       ├── course/
│   │       ├── common/
│   │       └── redis/
│   │
│   ├── auth-service/             # Identity & Access
│   │   └── src/
│   │       ├── main.ts
│   │       ├── auth/
│   │       ├── user/
│   │       ├── schemas/
│   │       └── bootstrap/
│   │
│   ├── user-service/             # User Profile
│   ├── course-service/           # Learning Content
│   ├── practice-service/         # Vocab & Grammar
│   ├── exam-service/             # TOEIC Testing
│   ├── progress-service/         # Progress Tracking
│   ├── notification-service/      # Notifications
│   └── ai-service/               # AI Chatbot
│
├── libs/
│   ├── common/                   # Decorators, Interceptors, Guards
│   ├── auth-lib/                 # JWT, Guards, Strategies
│   ├── database/                 # MongoDB Connection
│   ├── dto-validation/            # Shared DTOs
│   ├── errors/                    # Custom Exceptions
│   ├── events/                   # RabbitMQ Events
│   ├── logging/                  # Winston Logger
│   └── queue/                    # RabbitMQ Producer/Consumer
│
├── deployments/
│   └── docker/
│       ├── Dockerfile.service
│       ├── docker-compose.yml
│       └── nginx/
│
├── nest-cli.json
├── tsconfig.json
├── package.json
└── README.md
```

---

## 8. Hướng dẫn cài đặt & Chạy

### 8.1. Yêu cầu

- Node.js 20 LTS
- Docker & Docker Compose
- npm hoặc yarn

### 8.2. Cài đặt

```bash
# Clone repository
git clone <repo-url>
cd lingo-sphere/backend

# Install dependencies
npm install

# Build all services
npm run build
```

### 8.3. Chạy trong Development

```bash
# Chạy tất cả services với concurrently
npm run start:dev

# Hoặc chạy từng service
npm run start:dev -- --project=auth-service
```

### 8.4. Chạy với Docker

```bash
# Build và chạy tất cả services
docker-compose up -d

# Xem logs
docker-compose logs -f

# Stop
docker-compose down
```

### 8.5. Health Check

```bash
# Kiểm tra Discovery Server
curl http://localhost:8500/health

# Kiểm tra tất cả services đã đăng ký
curl http://localhost:8500/services

# Kiểm tra API Gateway
curl http://localhost:8080/health
```

---

## 9. Testing

```bash
# Chạy tất cả tests
npm run test

# Chạy tests cho một service
npm run test -- --project=auth-service

# Chạy tests với coverage
npm run test:cov
```

---

## 10. Environment Variables

### Auth Service
```
NODE_ENV=development
PORT=3000
HOST=localhost
MONGODB_URI=mongodb://mongo:27017/auth_db
REDIS_HOST=redis
REDIS_PORT=6379
JWT_ACCESS_SECRET=<secret>
JWT_REFRESH_SECRET=<secret>
```

### API Gateway
```
NODE_ENV=development
PORT=8080
REDIS_HOST=redis
REDIS_PORT=6379
AUTH_SERVICE_URL=http://localhost:3000
```

### Common
```
RABBITMQ_URI=amqp://guest:guest@rabbitmq:5672
LOG_LEVEL=debug
```
