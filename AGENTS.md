# ⚙️ LingoSphere Backend - Microservices Architecture & Coding Standards

> **Tài liệu chuẩn kỹ thuật Backend:** Hướng dẫn toàn diện về kiến trúc NestJS Microservices, API Gateway, quy chuẩn đặt tên biến, phong cách viết code, xử lý cơ sở dữ liệu MongoDB, Redis Caching, RabbitMQ Event-Driven, Cloudflare R2 Storage và AI Engine.

---

## 📂 1. Cấu Trúc Toàn Bộ Backend Repository

```
backend/
├── apps/
│   ├── api-gateway/         # Cổng giao tiếp tập trung (Port 8080)
│   │   ├── src/controllers/ # 13 Gateway Controllers định tuyến tới microservices:
│   │   │   ├── auth-gateway.controller.ts
│   │   │   ├── user-gateway.controller.ts
│   │   │   ├── role-gateway.controller.ts
│   │   │   ├── permission-gateway.controller.ts
│   │   │   ├── course-gateway.controller.ts
│   │   │   ├── vocabulary-gateway.controller.ts
│   │   │   ├── practice-gateway.controller.ts
│   │   │   ├── exam-gateway.controller.ts
│   │   │   ├── ai-gateway.controller.ts
│   │   │   ├── media-gateway.controller.ts
│   │   │   ├── notification-gateway.controller.ts
│   │   │   ├── progress-gateway.controller.ts
│   │   │   └── gateway-root.controller.ts
│   │   ├── src/api-gateway.service.ts   # HTTP Request Forwarding & URL Normalizer
│   │   ├── src/api-gateway.module.ts
│   │   └── src/main.ts                  # Port 8080, Swagger (/api/docs), CookieParser, Filters
│   ├── auth-service/        # Port 3001 (Internal TCP/HTTP) - JWT, Bcrypt, Refresh Token, OTP
│   ├── user-service/        # Port 3002 (Internal TCP/HTTP) - User Profile, XP, Streak, Badges
│   ├── course-service/      # Port 3003 (Internal TCP/HTTP) - Khóa học, Chương, Bài giảng Video
│   ├── vocabulary-service/  # Port 3004 (Internal TCP/HTTP) - Từ vựng, IPA 44 âm, Flashcards SRS
│   ├── practice-service/    # Port 3005 (Internal TCP/HTTP) - Luyện Nghe/Nói/Đọc/Viết, Whisper
│   ├── exam-service/        # Port 3006 (Internal TCP/HTTP) - Đề thi TOEIC & Chấm điểm ETS 2024
│   ├── media-service/       # Port 3007 (Internal TCP/HTTP) - Cloudflare R2 Upload, TTS
│   ├── notification-service/# Port 3008 (Internal TCP/HTTP) - In-app, Push, Email, Cron
│   ├── progress-service/    # Port 3009 (Internal TCP/HTTP) - Báo cáo tiến độ & Thống kê hệ thống
│   └── ai-service/          # Port 3010 (Internal TCP/HTTP) - Gia sư AI Gemini Flash Lite + Ollama
├── libs/
│   ├── common/              # Shared Filters, Interceptors, Guards, Decorators, Schemas
│   │   ├── src/decorators/  # @Public(), @Roles(), @User(), @ResponseMessage()
│   │   ├── src/filters/     # AllExceptionsFilter (Ghi log lỗi, trace ID, HTTP status)
│   │   ├── src/interceptors/# TransformInterceptor (Chuẩn hóa { statusCode, message, data })
│   │   ├── src/guards/      # JwtAuthGuard, RolesGuard, PermissionsGuard
│   │   └── src/interfaces/  # IUser, IApiResponse, ITag, ITokenPayload
│   └── config/              # Dynamic Discovery client, Port mapping, Env validators
├── .env                     # Biến môi trường hệ thống
└── LingoSphere_API_Collection.postman_collection.json # 213 Endpoints Postman Collection
```

---

## 🏷️ 2. Quy Chuẩn Đặt Tên & Cấu Trúc Code Backend (NestJS Standards)

### 2.1. Quy chuẩn Đặt Tên Tệp Tin & Lớp (Class & File Naming)
* **Controllers:** `*.controller.ts` -> `AiGatewayController`, `CourseController`.
* **Services:** `*.service.ts` -> `AiEngineService`, `AuthService`, `UserService`.
* **Modules:** `*.module.ts` -> `AuthModule`, `ApiGatewayModule`.
* **DTOs (Data Transfer Objects):** `*.dto.ts` -> `CreateCourseDto`, `LoginUserDto`, `SubmitExamDto`.
* **Mongoose Schemas:** `*.schema.ts` -> `UserSchema`, `CourseSchema`, `ToeicExamSchema`.
* **Decorators & Guards:** `*.guard.ts`, `*.decorator.ts` -> `JwtAuthGuard`, `RolesGuard`, `User()`.

### 2.2. Quy Chuẩn DTO & Validation (class-validator)
Mọi dữ liệu đầu vào từ Request Body phải được validate chặt chẽ thông qua DTO:
```typescript
import { IsEmail, IsNotEmpty, IsString, MinLength, MaxLength, IsOptional } from 'class-validator'
import { ApiProperty } from '@nestjs/swagger'

export class RegisterUserDto {
  @ApiProperty({ example: 'student@lingosphere.com' })
  @IsEmail({}, { message: 'Email không đúng định dạng' })
  @IsNotEmpty({ message: 'Email không được để trống' })
  readonly email: string

  @ApiProperty({ example: 'Password123!' })
  @IsString()
  @MinLength(8, { message: 'Mật khẩu phải chứa ít nhất 8 ký tự' })
  @MaxLength(32, { message: 'Mật khẩu tối đa 32 ký tự' })
  readonly password: string

  @ApiProperty({ example: 'Nguyễn Văn Học' })
  @IsString()
  @IsNotEmpty({ message: 'Họ tên không được để trống' })
  readonly full_name: string

  @ApiProperty({ example: '0901234567', required: false })
  @IsOptional()
  @IsString()
  readonly phone_number?: string
}
```

### 2.3. Quy Chuẩn Gateway Controller & Request Forwarding
Gateway Controller không chứa business logic nặng mà đóng vai trò:
1. Áp dụng Decorators bảo mật: `@Public()`, `@Roles(...)`, `@ResponseMessage(...)`.
2. Trích xuất thông tin người dùng từ `@User() user: IUser`.
3. Chuyển tiếp payload sang microservice qua `apiGatewayService.forwardRequest(...)`.

```typescript
import { Body, Controller, Headers, Post } from '@nestjs/common'
import { IncomingHttpHeaders } from 'http'
import { ApiGatewayService } from '@apps/api-gateway/src/api-gateway.service'
import { ResponseMessage, Public } from '@libs/common/src'

@Controller('ai')
export class AiGatewayController {
  constructor(private readonly apiGatewayService: ApiGatewayService) {}

  @Public()
  @ResponseMessage('Trò chuyện với Gia sư AI thành công')
  @Post('chat')
  async chatWithAi(
    @Body() body: { message: string; history?: { role: string; text: string }[] },
    @Headers() headers: IncomingHttpHeaders
  ) {
    return this.apiGatewayService.forwardRequest('ai', 'POST', '/ai/chat', body, headers)
  }
}
```

---

## 🌐 3. Danh Sách 13 Gateway Controllers & Routing Matrix

| Controller | Prefix | Chức năng chính | Microservice Đích |
| :--- | :--- | :--- | :--- |
| `auth-gateway.controller.ts` | `/auth` | Đăng ký, Đăng nhập, Refresh Token, OTP đổi mật khẩu | `auth-service` (Port 3001) |
| `user-gateway.controller.ts` | `/users` | Profile cá nhân, XP, Streak, Badges, Bảng xếp hạng | `user-service` (Port 3002) |
| `role-gateway.controller.ts` | `/roles` | CRUD Vai trò & Gán vai trò cho người dùng | `auth-service` (Port 3001) |
| `permission-gateway.controller.ts` | `/permissions` | Quản lý danh mục quyền hạn động (Dynamic Permissions) | `auth-service` (Port 3001) |
| `course-gateway.controller.ts` | `/courses` | CRUD Khóa học, Chương, Bài giảng Video, Ghi danh | `course-service` (Port 3003) |
| `vocabulary-gateway.controller.ts` | `/vocabulary` | Tra từ điển, Bảng IPA 44 âm, Bộ thẻ Flashcard SRS | `vocabulary-service` (Port 3004) |
| `practice-gateway.controller.ts` | `/practice` | Luyện Nghe Dictation, Luyện Nói Whisper, Luyện Viết | `practice-service` (Port 3005) |
| `exam-gateway.controller.ts` | `/exams` | Đề thi TOEIC ETS 2024 Part 1-7, Chấm điểm thang 990 | `exam-service` (Port 3006) |
| `ai-gateway.controller.ts` | `/ai` | **Gia sư AI Gemini Flash**, Sửa bài viết, Giải thích câu sai | `ai-service` (Port 3010) |
| `media-gateway.controller.ts` | `/media` | Upload file/audio lên Cloudflare R2, Thống kê Storage | `media-service` (Port 3007) |
| `notification-gateway.controller.ts` | `/notifications` | Thông báo của tôi, Đánh dấu đọc, Push Campaigns | `notification-service` (Port 3008) |
| `progress-gateway.controller.ts` | `/progress` | Tiến độ học tập, Thống kê thời gian học, Streak | `progress-service` (Port 3009) |
| `gateway-root.controller.ts` | `/` | Health Check tổng quát API Gateway | `api-gateway` (Port 8080) |

---

## 🧠 4. Cấu Trúc AI Engine Sư Phạm (`AiEngineService`)

File nguồn: [`apps/ai-service/src/services/ai-engine.service.ts`](file:///d:/lingo-sphere/backend/apps/ai-service/src/services/ai-engine.service.ts)

* **Ưu tiên 1 (Primary Cloud):** **Google Gemini 3.1 Flash Lite** (`gemini-3.1-flash-lite`), tốc độ phản hồi từ **1.5s đến 2.1s**.
* **Ưu tiên 2 (Local Fallback):** **Ollama Local** (`gemma2:2b` trên cổng `http://localhost:11434`).
* **Kỹ thuật Tối ưu Token & Trọng Tâm:**
  - Tự động cắt tỉa chỉ giữ lại **2 lượt hội thoại gần nhất** của người học để tránh tràn Context Window và giảm độ trễ mạng.
  - Áp dụng System Prompt định hướng sư phạm song ngữ Việt - Anh.

---

## 🔑 5. Quy Chuẩn Đặt Key Redis Cache

Mọi key lưu trong Redis Cache tuân thủ tiền tố cấu trúc phân cấp:
* `auth:token:blacklist:<token_hash>`: Danh sách đen token đã bị hủy (TTL: 15 phút).
* `auth:otp:<email>`: Mã OTP đặt lại mật khẩu (TTL: 5 phút).
* `user:profile:<userId>`: Cache thông tin người dùng (TTL: 1 giờ).
* `vocabulary:item:<word>`: Cache kết quả tra cứu từ điển (TTL: 24 giờ).
* `exam:attempt:<attemptId>`: Lưu phiên làm bài thi đang diễn ra (TTL: 2 giờ).

---

## 🧪 6. Bộ Postman Collection Kiểm Thử Hoàn Chỉnh (213 Endpoints)

File nguồn: [`LingoSphere_API_Collection.postman_collection.json`](file:///d:/lingo-sphere/backend/LingoSphere_API_Collection.postman_collection.json)
* Biến `base_url` mặc định: `http://localhost:8080` (trỏ thẳng vào API Gateway).
* Gửi `POST /auth/login` sẽ tự động lưu `access_token`, `refresh_token`, `user_id` vào Collection Variables để thực thi các request phía sau.
