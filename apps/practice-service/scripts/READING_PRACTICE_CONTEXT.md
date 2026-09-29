# TÀI LIỆU CONTEXT VÀ HƯỚNG DẪN MỞ RỘNG: HỆ THỐNG READING PRACTICE

> **Tài liệu lưu trữ kỹ thuật dành cho Developer**: Toàn bộ kiến trúc, luồng dữ liệu, schema cơ sở dữ liệu, 4 dạng bài tập Reading cốt lõi, quy tắc xử lý ngữ cảnh (`context_id`), tích hợp Sổ tay lỗi sai (SRS), và hướng dẫn bảo trì/cập nhật hệ thống Luyện tập Đọc hiểu (Reading Practice) trong nền tảng **Lingo-sphere**.

---

## 1. TỔNG QUAN KIẾN TRÚC & NGUYÊN TẮC THIẾT KẾ

### 1.1. Phân định ranh giới Microservices
- **`practice-service`** (Chịu trách nhiệm nghiệp vụ & dữ liệu cốt lõi):
  - Quản lý cơ sở dữ liệu MongoDB `practice_db`.
  - Quản lý các bài đọc (`reading_passages`) và câu hỏi luyện đọc (`practice_items` với `domain = 'READING'`).
  - Xử lý nộp bài làm (`reading_attempts`), tự động ghi nhận câu sai vào Sổ tay lỗi sai (`user_mistakes` + `spaced_repetition_schedules`) và cập nhật hồ sơ năng lực đọc hiểu (`user_practice_profiles`).
- **`api-gateway`** (Đầu mối tiếp nhận request từ Frontend):
  - Định tuyến các API HTTP `/practice/reading/*` tới microservice `practice-service` (cổng 3003).
  - Kiểm tra JWT Auth Guard, truyền `x-user-id` và không gọi chéo trực tiếp giữa các database của service khác.
- **`vocabulary-service`**:
  - Cung cấp từ điển tra cứu nhanh. Trên giao diện Reading, tính năng **Interactive Dictionary Popover** cho phép người học click vào bất kỳ từ vựng nào để tra phiên âm IPA, nghĩa tiếng Việt và âm thanh phát âm US.

### 1.2. Triết lý Thiết kế Giao diện UI (Split-Screen Dual Column)
Tất cả các bài đọc trong hệ thống đều tuân theo giao diện **chia dọc 2 cột (50/50 Split View)** đồng bộ:
- **Cột trái (Passage & Document Viewer)**: Hiển thị bài đọc / tài liệu / kịch bản nhiệm vụ / các đoạn thông tin. Cho phép cuộn độc lập và hỗ trợ tra từ vựng tương tác.
- **Cột phải (Questions & Choices Panel)**: Danh sách câu hỏi multiple-choice, bộ đếm thời gian Timer 3 mốc (Quick/Standard/Intensive), thanh tiến trình và nút Nộp bài.

---

## 2. 4 DẠNG BÀI TẬP READING CỐT LÕI (READING TYPES)

Hệ thống Reading hỗ trợ 4 dạng bài riêng biệt, được xác định qua trường `reading_type` trong `reading_passages`:

| Mã `reading_type` | Tên dạng bài | Đặc trưng & Logic hiển thị UI | Quy tắc Context |
|---|---|---|---|
| **`PART_6`** | TOEIC Part 6 (Text Completion) | Bài đọc có các vị trí đục lỗ `[1]`, `[2]`, `[3]`, `[4]`. Khi chọn đáp án bên phải, từ/câu được **preview trực tiếp** vào vị trí `[N]` trong đoạn văn bên trái. | **Ẩn** bộ lọc Context (bài đọc hỗn hợp TOEIC). |
| **`PART_7`** | TOEIC Part 7 (Document Reading) | Đọc hiểu tài liệu thực tế (Email, Notice, Article, Press Release, Contract...). Định dạng UI giả lập thật. | **Ẩn** bộ lọc Context (bài đọc hỗn hợp TOEIC). |
| **`REAL_WORLD_TASK`** | Real-World Task-Based | Đặt user vào **kịch bản nhiệm vụ thực tế** (Tìm khách sạn, Đặt vé máy bay, Thuê văn phòng...). Có bảng **Mission Brief**, **Requirements Checklist** và **Data Cards**. | **Hiển thị** bộ lọc Context (`OFFICE`, `HOTEL_LODGING`, `AIRPORT_TERMINAL`...). |
| **`INFO_MATCHING`** | Information Matching | Đọc 4–5 đoạn thông tin ngắn **[A], [B], [C], [D]** (Nội quy thư viện, Chính sách bảo hành...) và ghép với mệnh đề phù hợp. | **Hiển thị** bộ lọc Context (`EDUCATION`, `SHOPPING_RETAIL`, `BUSINESS_CORPORATE`...). |

---

## 3. CƠ SỞ DỮ LIỆU & SCHEMA MONGODB (`practice_db`)

### 3.1. Collection `reading_passages` (Lưu thông tin Bài đọc & Metadata)
```typescript
{
  _id: ObjectId,
  title: string,                  // Tiêu đề tiếng Anh (VD: 'MEMORANDUM: Remote Work Policy')
  title_vi?: string,               // Tiêu đề tiếng Việt
  content: string,                // Nội dung văn bản đọc (chứa [1], [2] đối với Part 6)
  content_summary?: string,       // Tóm tắt nội dung ngắn
  source?: string,                // Nguồn trích dẫn (VD: 'BBC News', 'Corporate HR')
  word_count: number,             // Số từ trong bài đọc
  estimated_reading_time_minutes: number, // Thời gian đọc dự kiến (phút)
  reading_type: 'PART_6' | 'PART_7' | 'REAL_WORLD_TASK' | 'INFO_MATCHING',
  context_id?: string,            // Mã chủ đề ngữ cảnh (VD: 'OFFICE', 'HOTEL_LODGING',...)
  cefr_level: 'A1' | 'A2' | 'B1' | 'B2' | 'C1',
  difficulty_level: 'EASY' | 'MEDIUM' | 'HARD',
  tags: string[],                 // ['office', 'policy', 'remote_work']
  passage_metadata?: {            // Dữ liệu nâng cao cho Task-based & Matching
    scenario_title?: string,      // Tiêu đề kịch bản nhiệm vụ
    scenario_description?: string, // Mô tả chi tiết nhiệm vụ
    requirements?: Array<{ id: string, label: string }>, // Danh sách tiêu chí lọc
    data_cards?: Array<{          // Danh sách các thẻ dữ liệu lựa chọn
      id: string,
      title: string,
      subtitle?: string,
      details: Record<string, string>
    }>,
    info_paragraphs?: Array<{     // Danh sách các đoạn văn ghép thông tin
      key: 'A' | 'B' | 'C' | 'D',
      title: string,
      text: string
    }>
  },
  status: 'PUBLISHED' | 'DRAFT' | 'ARCHIVED',
  total_attempts: number,
  created_at: Date,
  updated_at: Date
}
```

### 3.2. Collection `practice_items` (Ngân hàng câu hỏi Reading)
Tất cả câu hỏi đọc được lưu trong `practice_items` với `domain = 'READING'`:
```typescript
{
  _id: ObjectId,
  domain: 'READING',
  passage_id: string,             // Liên kết đến reading_passages._id
  context_id?: string,            // Mã chủ đề ngữ cảnh (VD: 'OFFICE', 'AIRPORT_TERMINAL')
  question_number: number,        // Số thứ tự câu hỏi (1, 2, 3, 4...)
  question_type: 'MULTIPLE_CHOICE',
  exercise_type: string,          // Phân loại kỹ năng câu hỏi:
                                  // - Part 6: 'VERB_TENSE', 'PARTS_OF_SPEECH', 'VOCABULARY', 'SENTENCE_INSERTION'
                                  // - Part 7: 'MAIN_IDEA', 'SPECIFIC_DETAIL', 'INFERENCE', 'VOCABULARY_IN_CONTEXT'
                                  // - Task: 'TASK_CONSTRAINTS'
                                  // - Matching: 'PARAGRAPH_MATCHING'
  question_text_en: string,       // Nội dung câu hỏi tiếng Anh
  question_text_vi?: string,      // Dịch câu hỏi tiếng Việt
  question_data: {
    options: Array<{
      key: 'A' | 'B' | 'C' | 'D',
      text: string,
      is_correct: boolean
    }>,
    correct_answer: string,       // 'A', 'B', 'C' hoặc 'D'
    explanation?: string,         // Giải thích đáp án bằng tiếng Anh
    explanation_vi?: string       // Giải thích đáp án chi tiết bằng tiếng Việt
  },
  status: 'PUBLISHED',
  created_at: Date
}
```

### 3.3. Collection `reading_attempts` (Lịch sử & Kết quả làm bài)
```typescript
{
  _id: ObjectId,
  user_id: string,                // ID người học
  passage_id: string,             // ID bài đọc
  domain: 'READING',
  answers: Array<{
    question_id: string,
    user_answer: string,
    correct_answer: string,
    is_correct: boolean,
    time_spent_seconds: number
  }>,
  skill_scores: Record<string, { correct: number, total: number }>,
  total_questions: number,
  correct_count: number,
  score_percent: number,          // Điểm % (0 - 100)
  time_spent_seconds: number,     // Tổng thời gian làm bài
  classification_snapshot: {
    context_id?: string,
    cefr_level?: string,
    passage_difficulty?: string
  },
  status: 'COMPLETED',
  completed_at: Date
}
```

---

## 4. QUY TRÌNH XỬ LÝ LỖI SAI (MISTAKE VAULT & SRS) & PROFILE ANALYTICS

Khi người học nhấn **Nộp bài (`POST /practice/reading/attempts`)**:
1. `ReadingPracticeService.submitAttempt` chấm điểm từng câu hỏi.
2. Với **mỗi câu hỏi trả lời SAI**:
   - Hệ thống gọi `MistakeService.createMistake(...)` để ghi nhận vào collection `user_mistakes`.
   - Lưu trữ `classification_snapshot` bao gồm `context_id`, `domain: 'READING'`, `exercise_type` (kỹ năng đọc) và `cefr_level`.
   - Tự động tạo/cập nhật lịch trình ôn tập **Spaced Repetition Schedule (SRS SM-2)**.
3. Tự động gọi `UserPracticeProfileService.updateProfileFromAttempt`:
   - Cập nhật tỷ lệ làm đúng theo cấp độ CEFR (A1 -> C1).
   - Thống kê tốc độ đọc trung bình **WPM (Words Per Minute)**.
   - Phân tích điểm yếu (Weakness Indicators) theo từng dạng câu hỏi (*Main Idea, Vocab in context, Part 6 Grammar...*).

---

## 5. DỰ TOÁN THỜI GIAN & TIMER PRESETS

Dành cho Part 6 và Part 7 (nhằm rèn luyện áp lực thời gian chuẩn thi TOEIC):
- ⚡ **QUICK (Luyện nhanh)**: 30 giây / câu (rèn phản xạ Skimming/Scanning).
- 🎯 **STANDARD (Chuẩn TOEIC)**: 60 giây / câu (áp lực thời gian bài thi chuẩn).
- 🔍 **INTENSIVE (Luyện kỹ)**: 120 giây / câu (đọc hiểu phân tích sâu).

---

## 6. DANH SÁCH ENDPOINTS HTTP (API GATEWAY & PRACTICE SERVICE)

| Method | Gateway Endpoint | Internal Service Endpoint | Quyền hạn | Mô tả |
|---|---|---|---|---|
| `GET` | `/practice/reading/passages` | `/practice/reading/passages` | Public | Lấy danh sách bài đọc (Lọc theo `reading_type`, `context_id`, `cefr_level`). |
| `GET` | `/practice/reading/passages/:id` | `/practice/reading/passages/:id` | Public | Lấy chi tiết 1 bài đọc kèm danh sách câu hỏi. |
| `POST` | `/practice/reading/attempts` | `/practice/reading/attempts/:userId` | User | Nộp bài làm đọc hiểu, nhận điểm số & tự động ghi SRS mistakes. |
| `GET` | `/practice/reading/attempts` | `/practice/reading/attempts/:userId` | User | Lấy lịch sử làm bài đọc của user. |
| `POST` | `/practice/reading/passages` | `/practice/reading/passages` | Admin/Instructor | Tạo bài đọc mới. |
| `POST` | `/practice/reading/questions` | `/practice/reading/questions` | Admin/Instructor | Tạo câu hỏi mới cho bài đọc. |

---

## 7. HƯỚNG DẪN NẠP VÀ CẬP NHẬT DỮ LIỆU SEED (DEVELOPER GUIDE)

Để bổ sung thêm bài đọc mẫu mới vào cơ sở dữ liệu:
1. Mở file script [seed-reading-extended.ts](file:///d:/IUH/KLTN/Lingo-sphere/backend/apps/practice-service/scripts/seed-reading-extended.ts).
2. Định nghĩa bài đọc mới trong `reading_passages` (chú ý điền đầy đủ `reading_type`, `context_id`, `cefr_level` và `passage_metadata`).
3. Định nghĩa các câu hỏi trong `practice_items` với `domain: 'READING'`, `passage_id`, `context_id`, và `exercise_type` tương ứng.
4. Chạy lệnh nạp dữ liệu:
   ```bash
   npx tsx apps/practice-service/scripts/seed-reading-extended.ts
   ```
