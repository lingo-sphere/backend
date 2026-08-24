# 📘 LingoSphere Backend — Hướng Dẫn Kiến Trúc, Quy Chuẩn & Luồng Chạy Mã Nguồn (Onboarding & Developer Guide)

> **Dành cho:** Thành viên mới gia nhập đội ngũ phát triển Backend LingoSphere.  
> **Mục tiêu:** Nắm vững toàn bộ kiến trúc microservice, hiểu rõ luồng dữ liệu (Data Flow), cơ chế giao tiếp đồng bộ/bất đồng bộ, quy tắc đặt tên, code conventions và các rule bất biến của dự án để có thể tự tin phát triển tính năng mới sau **1 - 2 ngày**.

---

## 📑 Mục lục
1. [1. Tổng quan Kiến trúc & Bản đồ Hệ thống (Big Picture)](#1-tổng-quan-kiến-trúc--bản-đồ-hệ-thống-big-picture)
2. [2. Cấu trúc Thư mục Monorepo & Thư viện dùng chung (`libs/`)](#2-cấu-trúc-thư-mục-monorepo--thư-viện-dùng-chung-libs)
3. [3. Quy tắc Đặt tên (Naming Conventions) Chi tiết](#3-quy-tắc-đặt-tên-naming-conventions-chi-tiết)
4. [4. Các Nguyên tắc Bất biến (Core Rules & Architecture Constraints)](#4-các-nguyên-tắc-bất-biến-core-rules--architecture-constraints)
5. [5. Luồng chạy Yêu cầu Đồng bộ (Synchronous Request Lifecycle)](#5-luồng-chạy-yêu-cầu-đồng-bộ-synchronous-request-lifecycle)
6. [6. Luồng Sự kiện Bất đồng bộ (Event-Driven via RabbitMQ)](#6-luồng-sự-kiện-bất-đồng-bộ-event-driven-via-rabbitmq)
7. [7. Quy ước Chuẩn hoá Response & Decorators (`libs/common`)](#7-quy-ước-chuẩn-hoá-response--decorators-libscommon)
8. [8. Developer Playbook: Hướng dẫn tạo 1 Feature mới từ A-Z](#8-developer-playbook-hướng-dẫn-tạo-1-feature-mới-từ-a-z)
9. [9. Hướng dẫn Cài đặt, Chạy Local & Debug](#9-hướng-dẫn-cài-đặt-chạy-local--debug)
10. [10. Checklist trước khi tạo Pull Request (PR)](#10-checklist-trước-khi-tạo-pull-request-pr)

---

## 1. Tổng quan Kiến trúc & Bản đồ Hệ thống (Big Picture)

LingoSphere Backend được xây dựng theo mô hình **Microservices Monorepo** sử dụng **NestJS 10**, **MongoDB**, **Redis**, và **RabbitMQ**.

### 1.1. Sơ đồ Kiến trúc Tổng thể

```mermaid
flowchart TD
    Client(["🌐 Client (Web / Mobile / Postman)"])

    subgraph EdgeLayer ["1. Edge & Routing Layer"]
        Gateway["🚪 API Gateway\n(Port: 8080)\n- JWT Auth Guard\n- Rate Limit\n- Request Forwarding"]
        Discovery["📡 Discovery Server\n(Port: 8500)\n- Service Registry\n- Health Monitoring"]
    end

    subgraph BusinessLayer ["2. Microservices Business Layer (Mỗi Service có DB riêng)"]
        AuthSvc["🔐 auth-service (3000)\nDB: auth_db"]
        UserSvc["👤 user-service (3001)\nDB: user_db"]
        CourseSvc["📚 course-service (3002)\nDB: course_db"]
        PracticeSvc["✍️ practice-service (3003)\nDB: practice_db"]
        ExamSvc["📝 exam-service (3004)\nDB: exam_db"]
        ProgressSvc["📊 progress-service (3005)\nDB: progress_db"]
        NotiSvc["🔔 notification-service (3006)\nDB: notification_db"]
        AISvc["🤖 ai-service (3007)\nDB: ai_db (Ollama)"]
        VocabSvc["📖 vocabulary-service (3008)\nDB: vocabulary_db"]
        MediaSvc["🖼️ media-service (3009)\nDB: media_db (Cloudflare R2)"]
        CommunitySvc["💬 community-service (3010)\nDB: community_db"]
    end

    subgraph InfraLayer ["3. Hạ tầng Chia sẻ (Shared Infrastructure)"]
        Redis[("⚡ Redis\n- Session/Cache\n- Heartbeat Discovery\n- Rate Limiting")]
        RabbitMQ[("🐇 RabbitMQ\n- Event Bus\n- Async Task Queues\n- Exchange / Topic")]
        BetterStack[("☁️ Better Stack\nDistributed Logging & Tracing")]
    end

    Client -->|HTTP Request / JWT Bearer| Gateway
    Gateway <-->|Service Lookup| Discovery
    BusinessLayer <-->|Heartbeat Register| Discovery

    Gateway -->|HTTP Forward + x-correlation-id| BusinessLayer

    BusinessLayer <-->|Cache & TTL| Redis
    BusinessLayer -->|Publish Event / Task| RabbitMQ
    RabbitMQ -->|Consume Event| BusinessLayer
    
    Gateway -.->|Log Tracing| BetterStack
    BusinessLayer -.->|Log Tracing| BetterStack
```

### 1.2. Danh sách Services & Bounded Contexts

| # | Service | Cổng (Port) | Database MongoDB | Trách nhiệm chính (Bounded Context) |
|---|---|---|---|---|
| 1 | `discovery-server` | `8500` | *Redis backed* | Service Registry, định danh trạng thái UP/DOWN của toàn bộ service |
| 2 | `api-gateway` | `8080` | — | Single Entry Point: Validate Token, Rate Limiting, Logging Trace, Chuyển tiếp Request |
| 3 | `auth-service` | `3000` | `auth_db` | Đăng ký, đăng nhập, cấp phát và refresh JWT (RS256 / HS256), Quản lý mật khẩu |
| 4 | `user-service` | `3001` | `user_db` | Hồ sơ người dùng, Level, Điểm XP, Streak học tập, Hạn mức AI Quota |
| 5 | `course-service` | `3002` | `course_db` | Quản lý khóa học TOEIC, Modules, Lộ trình học, Nội dung các bài học |
| 6 | `practice-service` | `3003` | `practice_db` | Luyện tập từ vựng, ngữ pháp, các câu hỏi tương tác theo chủ đề |
| 7 | `exam-service` | `3004` | `exam_db` | Ngân hàng đề thi TOEIC chuẩn (Listening & Reading), Chấm điểm & phân tích đáp án |
| 8 | `progress-service` | `3005` | `progress_db` | Theo dõi mốc năng lực (Baseline), Tiến độ hoàn thành bài học, Growth Chart |
| 9 | `notification-service` | `3006` | `notification_db` | Gửi Email xác thực / reset mật khẩu, thông báo đẩy, thông báo hệ thống |
| 10 | `ai-service` | `3007` | `ai_db` | Trợ lý ảo AI Chatbot (Ollama / Gemma2:2b), giải thích ngữ pháp, dịch thuật |
| 11 | `vocabulary-service` | `3008` | `vocabulary_db` | Sổ từ vựng cá nhân, Flashcards, thuật toán lặp lại ngắt quãng (Spaced Repetition) |
| 12 | `media-service` | `3009` | `media_db` | Tải lên hình ảnh, audio phát âm lên Cloudflare R2 Bucket |
| 13 | `community-service` | `3010` | `community_db` | Diễn đàn học tập, bài viết thảo luận, bình luận & tương tác |

---

## 2. Cấu trúc Thư mục Monorepo & Thư viện dùng chung (`libs/`)

```
lingo-sphere/backend/
├── apps/                          # Chứa 13 Microservices độc lập
│   ├── api-gateway/               # Cổng đón request từ Client
│   │   └── src/
│   │       ├── controllers/       # Controller cho từng nghiệp vụ (auth, course, progress,...)
│   │       ├── api-gateway.service.ts
│   │       └── main.ts
│   ├── progress-service/          # Ví dụ: Service theo dõi tiến độ
│   │   └── src/
│   │       ├── dto/               # Data Transfer Objects (Validation class-validator)
│   │       ├── schemas/           # Mongoose Schemas (Database Models)
│   │       ├── progress-service.controller.ts
│   │       ├── progress-service.service.ts
│   │       └── progress-service.module.ts
│   └── ... (các service khác)
│
├── libs/                          # Thư viện dùng chung
│   ├── common/                    # Core decorators, filters, guards, interceptors, queues
│   │   ├── src/
│   │   │   ├── decorators/        # @User(), @Public(), @Roles(), @ResponseMessage()
│   │   │   ├── guards/            # JwtAuthGuard, RolesGuard
│   │   │   ├── interceptors/      # TransformInterceptor (Bọc response {statusCode, message, data})
│   │   │   ├── filters/           # HttpExceptionFilter (Bắt và format lỗi)
│   │   │   ├── rabbitmq/          # RabbitMQService (Pub/Sub wrapper)
│   │   │   ├── redis/             # RedisService (Get/Set/Cache/Ping)
│   │   │   └── logger/            # BetterStackService (Cloud Distributed Logging)
│   └── config/                    # Config tập trung, ports.config.ts, DiscoveryClientService
│
├── docker-compose.yml             # Chạy Redis, RabbitMQ, Ollama AI
├── package.json                   # Scripts và Dependencies
├── tsconfig.json                  # Path aliases (@libs/*, @apps/*)
└── .env.example                   # Khung biến môi trường mẫu
```

---

## 3. Quy tắc Đặt tên (Naming Conventions) Chi tiết

Để toàn bộ codebase đồng nhất và dễ đọc, toàn bộ team tuân thủ nghiêm ngặt các quy ước sau:

### 3.1. Quy ước Đặt tên File và Thư mục

| Đối tượng | Quy chuẩn (Case) | Ví dụ chuẩn | Ví dụ KHÔNG ĐÚNG ❌ |
|---|---|---|---|
| **Thư mục (Directory)** | `kebab-case` | `src/dto`, `api-gateway`, `progress-service` | `src/DTO`, `apiGateway` |
| **File DTO** | `kebab-case.dto.ts` | `progress.dto.ts`, `create-course.dto.ts` | `progressDto.ts`, `CreateCourse.dto.ts` |
| **File Schema** | `kebab-case.schema.ts` | `user-course-progress.schema.ts` | `userCourseProgress.schema.ts` |
| **File Controller** | `kebab-case.controller.ts` | `progress-service.controller.ts`, `progress-gateway.controller.ts` | `ProgressController.ts` |
| **File Service** | `kebab-case.service.ts` | `progress-service.service.ts`, `api-gateway.service.ts` | `progressService.ts` |
| **File Module** | `kebab-case.module.ts` | `progress-service.module.ts` | `progress.Module.ts` |

---

### 3.2. Quy ước Đặt tên Mã nguồn (Code Symbols)

```typescript
// 1. CLASS: PascalCase + Hậu tố loại đối tượng (Dto, Schema, Controller, Service, Guard, Pipe)
export class CompleteLessonDto {}
export class UserCourseProgress {}
export class ProgressServiceController {}
export class ProgressServiceService {}

// 2. INTERFACE / TYPE: PascalCase (Interface bắt đầu bằng tiền tố 'I')
export interface IUser {
  user_id: string;
  email: string;
  role: string;
}
export type MicroserviceName = 'auth' | 'user' | 'course' | 'progress';

// 3. ENUM: PascalCase, các giá trị bên trong dùng UPPER_SNAKE_CASE
export enum ProgressStatus {
  NOT_STARTED = 'NOT_STARTED',
  IN_PROGRESS = 'IN_PROGRESS',
  COMPLETED = 'COMPLETED',
}

// 4. BIẾN, HÀM, METHOD: camelCase (Rõ nghĩa, bắt đầu bằng động từ cho hàm)
const isBaselineEstablished = true;
async function calculateAverageScore(userId: string): Promise<number> {}
async enrollCourse(userId: string, dto: EnrollCourseDto) {}

// 5. CONSTANT / GLOBAL CONFIG: UPPER_SNAKE_CASE
export const ALL_MICROSERVICES = ['auth-service', 'user-service', ...];
export const DEFAULT_PAGE_LIMIT = 20;
```

---

### 3.3. Quy ước Database & API DTO (Payload Field Names)

> ⚠️ **ĐẶC BIỆT LƯU Ý:** Trong Database (MongoDB) và Body truyền nhận qua API (DTO), toàn bộ trường (fields) đều dùng **`snake_case`**.

```typescript
// DTO Field Names: Dùng snake_case
export class CompleteLessonDto {
  @IsString()
  @IsNotEmpty()
  course_id: string; // ✅ Đúng: course_id (KHÔNG dùng courseId ❌)

  @IsString()
  @IsOptional()
  module_id?: string; // ✅ Đúng: module_id

  @IsInt()
  @Min(0)
  total_lessons_count: number; // ✅ Đúng: total_lessons_count
}

// Mongoose Schema Field Names: Dùng snake_case, Collection dùng snake_case số nhiều
@Schema({
  collection: 'user_course_progress', // ✅ Đúng
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }, // ✅ Đúng
})
export class UserCourseProgress {
  @Prop({ required: true, index: true })
  user_id: string; // ✅ Đúng

  @Prop({ required: true, index: true })
  course_id: string; // ✅ Đúng

  @Prop({ default: 0 })
  completed_lessons_count: number; // ✅ Đúng

  @Prop({ default: false })
  is_completed: boolean; // ✅ Đúng (biến boolean bắt đầu bằng is_, has_, can_)
}
```

---

### 3.4. Quy ước Đặt tên Route Endpoint & RabbitMQ Events

| Đối tượng | Quy chuẩn | Ví dụ chuẩn |
|---|---|---|
| **API Path (Gateway & Service)** | `kebab-case`, danh từ số nhiều, param dùng `camelCase` | `/courses/:courseId/growth-chart/:userId`<br>`/lessons/complete/:userId`<br>`/post-mini` |
| **RabbitMQ Queue Name** | `snake_case` | `user_queue`, `notification_queue`, `user_profile_queue` |
| **RabbitMQ Exchange Name** | `snake_case` | `lingosphere_exchange` |
| **Event Name trong Payload** | `UPPER_SNAKE_CASE` hoặc `dot.notation` | `LESSON_COMPLETED`, `USER_REGISTERED`, `course.lesson.completed` |

---

## 4. Các Nguyên tắc Bất biến (Core Rules & Architecture Constraints)

Để giữ cho kiến trúc Microservices hoạt động ổn định và có khả năng mở rộng (scalable), mỗi thành viên cần tuân thủ **9 Nguyên tắc Bất biến** sau:

### 🚫 Rule 1: Database-per-Service (Single Responsibility Database)
* **CẤM TUYỆT ĐỐI** service A kết nối trực tiếp hoặc query vào database của service B.
* Mỗi service chỉ sở hữu và quản lý database riêng của mình (`auth_db`, `course_db`, `progress_db`,...).
* Nếu service A cần dữ liệu từ service B:
  1. *Đồng bộ:* Gọi qua API Gateway / Internal HTTP call.
  2. *Bất đồng bộ:* Bắn Event qua RabbitMQ để service B tự cập nhật dữ liệu cục bộ.

### 🚪 Rule 2: Thin Gateway, Thin Controller, Rich Service
* **API Gateway:** Chỉ làm nhiệm vụ kiểm tra Auth, Rate Limit, Logging, và chuyển tiếp Request (`forwardRequest`). **Không viết business logic phức tạp ở Gateway**.
* **Controller:** Chỉ làm nhiệm vụ parse tham số HTTP (`@Body()`, `@Param()`, `@Query()`), gắn `@ResponseMessage()`, và chuyển tiếp cho Service.
* **Service:** Nơi tập trung toàn bộ Business Logic, Database Transaction, tính toán và bắn Event.

### 🛡️ Rule 3: Luôn Validate Input chặt chẽ qua DTO với Thông báo Tiếng Việt
* Mọi request payload gửi lên bắt buộc phải có DTO tương ứng.
* Dùng `class-validator` với message tiếng Việt rõ ràng, dễ hiểu cho người dùng:
  ```typescript
  @IsNotEmpty({ message: 'ID bài học không được để trống' })
  @IsString({ message: 'ID bài học phải là chuỗi ký tự' })
  lesson_id: string;
  ```

### 📦 Rule 4: Tuyệt đối Không đóng gói Response thủ công trong Service / Controller
* Không tự trả về `{ statusCode: 200, message: "...", data: result }` trong Controller.
* Dự án đã có `TransformInterceptor` tự động bọc dữ liệu. Bạn chỉ cần:
  ```typescript
  @ResponseMessage('Lấy chi tiết khóa học thành công') // ✅ Đúng
  @Get(':courseId')
  async getDetail(@Param('courseId') courseId: string) {
    return this.courseService.findById(courseId); // Trả thẳng data/object
  }
  ```

### ⚠️ Rule 5: Luôn Sử dụng Built-in NestJS Exceptions
* Khi gặp lỗi nghiệp vụ, hãy ném đúng Exception của NestJS kèm message rõ ràng:
  - Dữ liệu không hợp lệ: `throw new BadRequestException('Điểm số không được nhỏ hơn 0')`
  - Không tìm thấy dữ liệu: `throw new NotFoundException('Không tìm thấy khóa học này')`
  - Không có quyền: `throw new ForbiddenException('Bạn không có quyền thực hiện thao tác này')`
  - Chưa đăng nhập / hết hạn: `throw new UnauthorizedException('Phiên đăng nhập đã hết hạn')`

### 🐇 Rule 6: An toàn khi Xử lý Event RabbitMQ (Consumer Safety)
* Khi viết Consumer lắng nghe RabbitMQ, **luôn bọc toàn bộ logic trong khối `try / catch`** và log lỗi.
* Không bao giờ để lỗi trong consumer làm crash tiến trình Node.js của microservice.

### 🔍 Rule 7: Luôn Giữ Nguyên Correlation ID khi Forward Request
* Khi gọi `forwardRequest()` từ Gateway, **luôn truyền tham số `headers`** để bảo toàn header `x-correlation-id`. Điều này giúp bộ phận kỹ thuật có thể tra cứu toàn bộ log của 1 lượt click trên BetterStack Cloud.

### 🗑️ Rule 8: Quy ước Xóa mềm (Soft Delete)
* Với các thực thể dữ liệu quan trọng (User, Course, Module, Exam,...), sử dụng `softDeletePlugin` (`soft-delete-plugin-mongoose`).
* Sử dụng `.softDelete({ _id: id })` thay vì `.findByIdAndDelete()`, trừ khi có yêu cầu dọn dẹp dữ liệu vĩnh viễn từ Lead.

### 🔗 Rule 9: Dùng Path Aliases (@libs, @apps) Thay vì Relative Path Quá Sâu
* Luôn sử dụng alias đã cấu hình trong `tsconfig.json`:
  ```typescript
  import { ResponseMessage, User, IUser } from '@libs/common/src'; // ✅ Chuẩn
  import { ProgressServiceService } from '@apps/progress-service/src/...'; // ✅ Chuẩn
  // TRÁNH: import { ResponseMessage } from '../../../../libs/common/src'; ❌
  ```

---

## 5. Luồng chạy Yêu cầu Đồng bộ (Synchronous Request Lifecycle)

Để dễ hình dung, chúng ta cùng đi qua ví dụ thực tế: **Học viên bấm Hoàn thành bài học** trên ứng dụng (`POST /api/progress/lessons/complete`).

### 🗺️ Tóm tắt Đường đi của Request (Pipeline Overview):

```
┌─────────────────────────────────────────────────────────────────────────────┐
│ 1. [CLIENT] Gửi POST /api/progress/lessons/complete (Kèm Bearer JWT)        │
└──────────────────────────────────────┬──────────────────────────────────────┘
                                       │
                                       ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│ 2. [API GATEWAY :8080]                                                      │
│    • JwtAuthGuard: Xác thực Token, giải mã ra object @User() (user_id)      │
│    • Sinh / giữ x-correlation-id để theo dõi log xuyên suốt                │
│    • Gọi forwardRequest('progress', 'POST', '/progress/lessons/complete/..')│
└──────────────────────────────────────┬──────────────────────────────────────┘
                                       │ (Chuyển tiếp HTTP qua mạng nội bộ)
                                       ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│ 3. [PROGRESS SERVICE :3005]                                                 │
│    • Controller: Hứng request, validate body với CompleteLessonDto          │
│    • Service: Xử lý logic, tính điểm & % tiến độ                            │
│    • Database: Cập nhật bản ghi trong MongoDB (progress_db)                 │
│    • RabbitMQ: Bắn event ngầm 'LESSON_COMPLETED' vào queue 'user_queue'     │
└──────────────────────────────────────┬──────────────────────────────────────┘
                                       │ (Trả kết quả thô về Gateway)
                                       ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│ 4. [API GATEWAY :8080]                                                      │
│    • TransformInterceptor: Tự động đóng gói kết quả cùng @ResponseMessage() │
└──────────────────────────────────────┬──────────────────────────────────────┘
                                       │ (Phản hồi JSON chuẩn hóa)
                                       ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│ 5. [CLIENT] Nhận Response 200 OK: { statusCode: 200, message, data }        │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

### 🔍 Chi tiết Từng Trạm Dừng (Step-by-Step Walkthrough):

#### 🔹 Trạm 1: Client gửi Request
* **Endpoint:** `POST http://localhost:8080/api/progress/lessons/complete`
* **Header:** `Authorization: Bearer <jwt_access_token>`
* **Body (JSON):**
  ```json
  {
    "course_id": "course_toeic_650",
    "module_id": "mod_listening_part1",
    "lesson_id": "les_01",
    "score": 100
  }
  ```

#### 🔹 Trạm 2: API Gateway tiếp nhận & Chuyển tiếp (Port 8080)
* **File:** `apps/api-gateway/src/controllers/progress-gateway.controller.ts`
* **Nhiệm vụ:**
  1. `JwtAuthGuard` tự động chặn lại, kiểm tra chữ ký JWT Token và decode payload gắn vào `@User() user: IUser`.
  2. Gateway lấy `user.user_id` và chuyển tiếp sang `progress-service`:
  ```typescript
  @ResponseMessage('Hoàn thành bài học thành công')
  @Post('lessons/complete')
  async completeLesson(
    @User() user: IUser,
    @Body() body: any,
    @Headers() headers: any,
  ) {
    // Forward sang port 3005 của progress-service kèm header để giữ x-correlation-id
    return this.apiGatewayService.forwardRequest(
      'progress',
      'POST',
      `/progress/lessons/complete/${user.user_id}`,
      body,
      headers,
    );
  }
  ```

#### 🔹 Trạm 3: Microservice Controller đón nhận (Port 3005)
* **File:** `apps/progress-service/src/progress-service.controller.ts`
* **Nhiệm vụ:** Tiếp nhận request từ Gateway, tự động kích hoạt `ValidationPipe` kiểm tra `CompleteLessonDto`.
  ```typescript
  @ResponseMessage('Hoàn thành bài học thành công')
  @Post('lessons/complete/:userId')
  async completeLesson(
    @Param('userId') userId: string,
    @Body() dto: CompleteLessonDto,
  ) {
    return this.progressServiceService.completeLesson(userId, dto);
  }
  ```

#### 🔹 Trạm 4: Microservice Service xử lý Logic & Lưu Database
* **File:** `apps/progress-service/src/progress-service.service.ts`
* **Nhiệm vụ:**
  1. Kiểm tra bài học đã từng hoàn thành chưa trong MongoDB (`progress_db`).
  2. Cập nhật tiến độ `UserCourseProgress` và `UserModuleProgress`.
  3. Bắn event bất đồng bộ sang RabbitMQ (để `user-service` cộng điểm XP):
     ```typescript
     await this.rabbitMQService.publish('user_queue', {
       event: 'LESSON_COMPLETED',
       userId,
       courseId: dto.course_id,
       lessonId: dto.lesson_id,
       earnedXp: 20,
       timestamp: new Date().toISOString(),
     });
     ```
  4. Trả về kết quả tiến độ (object dữ liệu thô).

#### 🔹 Trạm 5: API Gateway đóng gói & Trả về cho Client
* **File:** `libs/common/src/interceptors/transform.interceptor.ts`
* **Nhiệm vụ:** Tự động lấy message từ `@ResponseMessage()` và đóng gói data thành cấu trúc chuẩn:
  ```json
  {
    "statusCode": 200,
    "message": "Hoàn thành bài học thành công",
    "data": {
      "course_id": "course_toeic_650",
      "completed_lessons_count": 1,
      "total_lessons_count": 20,
      "progress_percentage": 5.0,
      "is_completed": false
    },
    "author": "LingoSphere Team"
  }
  ```

---

## 6. Luồng Sự kiện Bất đồng bộ (Event-Driven via RabbitMQ)

### ❓ Vì sao chúng ta dùng RabbitMQ?
Khi một sự kiện quan trọng xảy ra (ví dụ: Học viên hoàn thành bài thi TOEIC hay bài học), có nhiều service cần cập nhật:
* `user-service`: Cộng điểm XP, tăng streak, kiểm tra lên cấp (Level up).
* `notification-service`: Bắn email / thông báo chúc mừng.
* `vocabulary-service`: Mở khóa danh sách từ vựng tiếp theo.

👉 **Nếu gọi HTTP tuần tự từng service:** Request sẽ bị chậm (chờ 3-4 service phản hồi), và nếu 1 service bị chết thì cả request bị lỗi.  
👉 **Giải pháp với RabbitMQ:** Service chỉ cần quăng một tin nhắn (event) lên Queue rồi trả về ngay cho Client. Các service khác sẽ tự động nhận và xử lý ngầm (Background Worker).

---

### 🗺️ Sơ đồ Phân phối Sự kiện (Event Flow):

```
┌─────────────────────────────────────────────────────────────┐
│  1. [PRODUCER] progress-service                             │
│     Phát hiện hoàn thành bài học                            │
│     => publish('user_queue', { event: 'LESSON_COMPLETED' }) │
└──────────────────────────────┬──────────────────────────────┘
                               │
                               ▼
┌─────────────────────────────────────────────────────────────┐
│  2. [MESSAGE BROKER] RabbitMQ                               │
│     Lưu trữ tin nhắn an toàn tại Queue: "user_queue"        │
└──────────────┬───────────────────────────────┬──────────────┘
               │                               │
 (Lắng nghe & lấy message)       (Lắng nghe & lấy message)
               ▼                               ▼
┌──────────────────────────────┐ ┌─────────────────────────────┐
│ 3. [CONSUMER] user-service   │ │ 4. [CONSUMER] noti-service  │
│    • Cộng điểm kinh nghiệm   │ │    • Gửi email thông báo    │
│    • Cập nhật Daily Streak   │ │    • Đẩy chuông thông báo   │
│    • Kiểm tra lên cấp        │ │      trên ứng dụng          │
└──────────────────────────────┘ └─────────────────────────────┘
```

---

### 🔍 Code Mẫu Thực Tế của Producer & Consumer:

#### 🔹 1. Bên Gửi Sự Kiện (Producer - trong `progress-service.service.ts`):
```typescript
// Bắn event kèm thông tin cần thiết vào queue 'user_queue'
await this.rabbitMQService.publish('user_queue', {
  event: 'LESSON_COMPLETED',
  userId: userId,
  courseId: dto.course_id,
  lessonId: dto.lesson_id,
  earnedXp: 20,
  timestamp: new Date().toISOString(),
});
```

#### 🔹 2. Bên Lắng Nghe & Xử Lý (Consumer - trong `user-service.service.ts`):
```typescript
async onModuleInit() {
  // Lắng nghe liên tục hàng đợi 'user_queue' khi service khởi động
  await this.rabbitMQService.consume('user_queue', async (data) => {
    try {
      this.logger.log(`📥 Nhận event từ RabbitMQ: ${data.event} cho User ${data.userId}`);

      switch (data.event) {
        case 'LESSON_COMPLETED':
          await this.addExperiencePoints(data.userId, data.earnedXp);
          await this.updateDailyStreak(data.userId);
          break;

        case 'EXAM_COMPLETED':
          await this.addExperiencePoints(data.userId, 50);
          break;
      }
    } catch (error) {
      // ⚠️ BẮT BUỘC: Luôn bọc try-catch để lỗi không làm dừng tiến trình Consumer
      this.logger.error('Lỗi khi xử lý message từ user_queue:', error);
    }
  });
}
```

---

## 7. Quy ước Chuẩn hoá Response & Decorators (`libs/common`)

### 7.1. Cấu trúc Response chuẩn của API
```json
{
  "statusCode": 200,
  "message": "Thông điệp mô tả kết quả (được set bằng @ResponseMessage)",
  "data": {
    // Dữ liệu trả về ở đây
  },
  "author": "LingoSphere Team"
}
```

### 7.2. Các Decorators thông dụng trong `libs/common`

| Decorator | Vị trí sử dụng | Tác dụng |
|---|---|---|
| `@ResponseMessage('Nội dung')` | Controller method | Gán thông điệp thành công thân thiện cho Response |
| `@User()` | Controller param | Lấy thông tin user đã decode từ JWT (`user_id`, `email`, `role`,...) |
| `@Public()` | Controller method / class | Đánh dấu endpoint công khai (không bắt buộc Login) |
| `@Roles(Role.ADMIN)` | Controller method | Phân quyền truy cập theo vai trò |

---

## 8. Developer Playbook: Hướng dẫn tạo 1 Feature mới từ A-Z

Giả sử bạn cần tạo tính năng: **"Học viên gửi đánh giá cho khóa học"** thuộc `course-service`. Hãy làm theo đúng 5 bước sau:

### Bước 1: Tạo DTO Validation tại Service đích
Tạo file `apps/course-service/src/dto/review-course.dto.ts`:
```typescript
import { IsInt, IsNotEmpty, IsString, Max, Min } from 'class-validator';

export class ReviewCourseDto {
  @IsInt({ message: 'Số sao đánh giá phải là số nguyên' })
  @Min(1, { message: 'Đánh giá tối thiểu là 1 sao' })
  @Max(5, { message: 'Đánh giá tối đa là 5 sao' })
  rating: number;

  @IsString({ message: 'Nội dung nhận xét phải là chuỗi' })
  @IsNotEmpty({ message: 'Nội dung nhận xét không được để trống' })
  comment: string;
}
```

### Bước 2: Tạo hoặc cập nhật Mongoose Schema
Tạo file `apps/course-service/src/schemas/course-review.schema.ts`:
```typescript
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type CourseReviewDocument = HydratedDocument<CourseReview>;

@Schema({
  collection: 'course_reviews',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class CourseReview {
  @Prop({ required: true, index: true })
  course_id: string;

  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ required: true, min: 1, max: 5 })
  rating: number;

  @Prop({ required: true })
  comment: string;
}

export const CourseReviewSchema = SchemaFactory.createForClass(CourseReview);
```
*(Đừng quên đăng ký schema vào `MongooseModule.forFeature()` trong `course-service.module.ts`)*.

### Bước 3: Viết Business Logic trong Service
Trong `apps/course-service/src/course-service.service.ts`:
```typescript
async createReview(userId: string, courseId: string, dto: ReviewCourseDto) {
  const review = await this.reviewModel.create({
    user_id: userId,
    course_id: courseId,
    rating: dto.rating,
    comment: dto.comment,
  });

  // Bắn event qua RabbitMQ để notification-service gửi thông báo cho giảng viên
  await this.rabbitMQService.publish('notification_queue', {
    event: 'COURSE_REVIEWED',
    courseId,
    rating: dto.rating,
    timestamp: new Date().toISOString(),
  });

  return review;
}
```

### Bước 4: Khai báo Endpoint tại Microservice Controller
Trong `apps/course-service/src/course-service.controller.ts`:
```typescript
@ResponseMessage('Gửi đánh giá khóa học thành công')
@Post(':courseId/reviews/:userId')
async createReview(
  @Param('courseId') courseId: string,
  @Param('userId') userId: string,
  @Body() dto: ReviewCourseDto,
) {
  return this.courseService.createReview(userId, courseId, dto);
}
```

### Bước 5: Expose Endpoint ra ngoài qua API Gateway
Mở `apps/api-gateway/src/controllers/course-gateway.controller.ts` và thêm route:
```typescript
@ResponseMessage('Gửi đánh giá khóa học thành công')
@Post(':courseId/reviews')
async createReview(
  @Param('courseId') courseId: string,
  @User() user: IUser,
  @Body() body: any,
  @Headers() headers: any,
) {
  return this.apiGatewayService.forwardRequest(
    'course',
    'POST',
    `/courses/${courseId}/reviews/${user.user_id}`,
    body,
    headers,
  );
}
```

🎉 **Xong!** Bây giờ Client có thể gọi `POST http://localhost:8080/api/courses/{courseId}/reviews` kèm Bearer Token là chạy thông suốt từ Gateway $\rightarrow$ Service $\rightarrow$ Database $\rightarrow$ RabbitMQ.

---

## 9. Hướng dẫn Cài đặt, Chạy Local & Debug

### 9.1. Cài đặt Môi trường ban đầu
1. **Cài đặt Node.js & Docker**: Đảm bảo máy đã có Node.js 20 LTS và Docker Desktop.
2. **Cài đặt dependencies**:
   ```bash
   npm install
   ```
3. **Tạo file `.env`**:
   Sao chép `.env.example` thành `.env` và cấu hình mật khẩu theo ý bạn:
   ```bash
   cp .env.example .env
   ```

### 9.2. Khởi động Hệ thống

#### Bước 1: Bật các Container Hạ tầng (Redis, RabbitMQ, Ollama AI)
```bash
docker-compose up -d
```
*Kiểm tra Web Dashboard:*
- **RabbitMQ UI:** [http://localhost:15672](http://localhost:15672) (User: `admin` / Password: `lingosphere_rabbitmq_secret`)
- **Redis:** Port `6379`

#### Bước 2: Khởi chạy toàn bộ Microservices
```bash
npm run dev
```
*(Lệnh này sử dụng `concurrently` để chạy song song `discovery-server`, `api-gateway` và tất cả 11 microservices con với cơ chế Hot Reload `--watch`)*.

### 9.3. Health Check & Kiểm tra Trạng thái
- **Kiểm tra Discovery Registry:** [http://localhost:8500/services](http://localhost:8500/services) (Xem các instance đã đăng ký thành công chưa).
- **Kiểm tra Tổng thể Gateway:** [http://localhost:8080/health](http://localhost:8080/health) (Xem kết nối Redis, RabbitMQ và các microservice).

---

## 10. Checklist trước khi tạo Pull Request (PR)

Trước khi commit code và tạo PR lên nhánh chung, hãy đảm bảo bạn đã hoàn thành checklist sau:

- [ ] **Linting & Code Format:** Chạy lệnh `npm run lint` và `npm run format` để đảm bảo không có lỗi cú pháp hoặc sai chuẩn format.
- [ ] **Naming Conventions:** Biến/hàm là `camelCase`, class là `PascalCase`, trường trong DB và DTO là `snake_case`.
- [ ] **Validation DTO:** Mọi body request đều phải được định nghĩa bằng DTO và có decorator của `class-validator` với message tiếng Việt.
- [ ] **Error Handling:** Ném đúng Built-in Exceptions (`BadRequestException`, `NotFoundException`,...) với message thân thiện, không để unhandled error.
- [ ] **Gắn ResponseMessage:** Đã thêm decorator `@ResponseMessage('...')` vào controller.
- [ ] **Forwarding Header:** Khi forward request từ Gateway, luôn truyền kèm `headers` để giữ nguyên `x-correlation-id`.
- [ ] **Test thực tế:** Đã dùng Postman hoặc Swagger để test API đi qua Gateway `http://localhost:8080` thành công.

---

> 💡 **Cần hỗ trợ?** Nếu gặp bất kỳ vấn đề gì về cấu hình kết nối, event bị nghẽn hoặc thắc mắc luồng nghiệp vụ, hãy trao đổi trực tiếp với Tech Lead của bạn nhé! Chúc bạn có trải nghiệm lập trình tuyệt vời tại LingoSphere! 🚀
