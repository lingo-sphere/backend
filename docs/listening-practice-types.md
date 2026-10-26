# 📚 BÁO CÁO CHI TIẾT: CÁC LOẠI BÀI LISTENING PRACTICE

> Tài liệu này mô tả chi tiết tất cả các loại bài luyện nghe trong hệ thống LingoSphere. Dùng để tạo kho bài tập tự động.

---

## MỤC LỤC

1. [Tổng Quan](#1-tổng-quan)
2. [Part 1: Picture Description](#2-part-1-picture-description-mô-tả-tranh)
3. [Part 2: Question-Response](#3-part-2-question-response-hỏi-đáp)
4. [Part 3: Short Conversations](#4-part-3-short-conversations-hội-thoại-ngắn)
5. [Part 4: Short Talks](#5-part-4-short-talks-bài-nói-ngắn)
6. [Dictation: Luyện Nghe Audio Dài](#6-dictation-luyện-nghe-audio-dài)
7. [Cấu Trúc Common](#7-cấu-trúc-common)
8. [Hướng Dẫn Tạo Bài Tập](#8-hướng-dẫn-tạo-bài-tập)

---

## 1. TỔNG QUAN

Hệ thống có **5 loại bài Listening Practice**:

| STT | Loại bài | Mã | Mô tả | Câu hỏi/Bài |
|-----|----------|-----|--------|--------------|
| 1 | Part 1 | `PICTURE_DESCRIPTION` | Mô tả tranh | 1 ảnh, 4 đáp án |
| 2 | Part 2 | `QUESTION_RESPONSE` | Hỏi đáp | 1 câu hỏi, 3 đáp án |
| 3 | Part 3 | `SHORT_CONVERSATION` | Hội thoại ngắn | 1 đoạn hội thoại, 3 câu hỏi |
| 4 | Part 4 | `SHORT_TALK` | Bài nói ngắn | 1 bài nói, 3 câu hỏi |
| 5 | Dictation | `DICTATION` | Nghe điền từ | Audio dài, chia đoạn, 3 mức khó |

---

## 2. PART 1: PICTURE DESCRIPTION (Mô Tả Tranh)

### 2.1 Mô Tả

```
┌─────────────────────────────┐
│     📷 HÌNH ẢNH            │
│  [Mô tả một cảnh/người]    │
│                             │
│  A. The man is walking     │
│  B. The man is running     │  ← Đáp án đúng
│  C. The man is sitting     │
│  D. The man is sleeping    │
└─────────────────────────────┘
```

### 2.2 Schema

```typescript
// Collection: listening_exercises
{
  _id: ObjectId,
  title: string,                    // "Picture Description #1"
  domain: "LISTENING",
  exercise_type: "PICTURE_DESCRIPTION",
  toeic_part: 1,

  // Audio
  media_id: string,                 // ID audio trên media service
  audio_url: string,                // URL audio
  duration_seconds: number,         // Thời lượng audio
  transcript: string,               // Script audio: "The man is walking on the street"

  // Image (bắt buộc cho Part 1)
  image_media_id: string,
  image_url: string,
  picture_type: enum,               // Xem 2.3

  // Options (4 đáp án)
  options: [
    { key: "A", text: "The man is walking", is_correct: false },
    { key: "B", text: "The man is running", is_correct: true },
    { key: "C", text: "The man is sitting", is_correct: false },
    { key: "D", text: "The man is sleeping", is_correct: false }
  ],
  correct_answer: "B",

  // Metadata
  explanation: string,
  explanation_vi: string,
  cefr_level: "A1" | "A2" | "B1" | "B2" | "C1" | "C2",
  difficulty_level: "EASY" | "MEDIUM" | "HARD",
  context_id: string,
  context_path: ["TOEIC", "Part 1", "Daily Activities"],

  status: "PUBLISHED",
  creator_id: string
}
```

### 2.3 Picture Types (Enum)

```typescript
enum Part1PictureType {
  // Người đang làm gì
  PERSON_ACTION = "PERSON_ACTION",           // Người đang làm hành động
  PERSON_POSE = "PERSON_POSE",              // Tư thế người
  PEOPLE_INTERACTION = "PEOPLE_INTERACTION", // Tương tác giữa người

  // Vật/Đồ vật
  OBJECT_LOCATION = "OBJECT_LOCATION",       // Vị trí vật
  OBJECT_STATE = "OBJECT_STATE",            // Trạng thái vật

  // Cảnh/Sự kiện
  SCENE_DESCRIPTION = "SCENE_DESCRIPTION",    // Mô tả cảnh
  WORKPLACE = "WORKPLACE",                  // Nơi làm việc
  OUTDOOR_SCENE = "OUTDOOR_SCENE",          // Cảnh ngoài trời
  INDOOR_SCENE = "INDOOR_SCENE",            // Cảnh trong nhà

  // Biển báo/Thông tin
  SIGN_BOARD = "SIGN_BOARD",                // Biển báo
  SCHEDULE_BOARD = "SCHEDULE_BOARD",        // Bảng thời khóa biểu
}
```

### 2.4 API Endpoints

```
POST   /practice/listening/part1/sessions       - Tạo session luyện tập
GET    /practice/listening/part1/sessions/:id   - Lấy session
POST   /practice/listening/part1/sessions/answer - Trả lời
POST   /practice/listening/part1/sessions/submit - Nộp bài
```

### 2.5 Ví Dụ Hoàn Chỉnh

```json
{
  "title": "Part 1 - Office Scene",
  "domain": "LISTENING",
  "exercise_type": "PICTURE_DESCRIPTION",
  "toeic_part": 1,
  "picture_type": "WORKPLACE",
  "media_id": "media_abc123",
  "audio_url": "https://cdn.example.com/audio/part1_001.mp3",
  "duration_seconds": 5,
  "transcript": "In the picture, a woman is sitting at her desk and typing on the computer while looking at a document.",
  "image_media_id": "media_xyz789",
  "image_url": "https://cdn.example.com/images/part1_001.jpg",
  "options": [
    { "key": "A", "text": "The woman is reading a book", "is_correct": false },
    { "key": "B", "text": "The woman is typing on the computer", "is_correct": true },
    { "key": "C", "text": "The woman is sleeping at her desk", "is_correct": false },
    { "key": "D", "text": "The woman is standing near the window", "is_correct": false }
  ],
  "correct_answer": "B",
  "explanation": "The transcript clearly states 'a woman is sitting at her desk and typing on the computer'",
  "explanation_vi": "Bản ghi rõ ràng nói 'một phụ nữ đang ngồi tại bàn và đánh máy trên máy tính'",
  "cefr_level": "A2",
  "difficulty_level": "MEDIUM",
  "context_path": ["TOEIC", "Part 1", "Office Scenes"]
}
```

---

## 3. PART 2: QUESTION-RESPONSE (Hỏi Đáp)

### 3.1 Mô Tả

```
┌─────────────────────────────────────────────┐
│  🎧 AUDIO PLAYER                            │
│  ─────────────────                          │
│  "Where is the meeting room?"               │
│                                             │
│  A. It's on the second floor               │
│  B. It's at 3 o'clock                      │  ← Đáp án đúng
│  C. It's John from Sales                    │
│  D. Yes, I'll attend                        │
└─────────────────────────────────────────────┘
```

### 3.2 Schema

```typescript
// Collection: listening_question_responses
{
  _id: ObjectId,
  title: string,

  // Audio
  audio_url: string,
  duration_seconds: number,
  transcript: string,                 // Script: "Where is the meeting room?"

  // Question Type
  question_type: enum,               // Xem 3.3
  audio_mode: enum,                 // SINGLE | CONVERSATION

  // 3 Response Options
  options: [
    { key: "A", text: "It's on the second floor", text_vi: "Nó ở tầng hai" },
    { key: "B", text: "It's at 3 o'clock", text_vi: "Là 3 giờ" },
    { key: "C", text: "It's John from Sales", text_vi: "Là John từ phòng Sales" }
  ],
  correct_answer: "B",

  // Context (optional conversation for AUDIO_MODE = CONVERSATION)
  conversation_context?: {
    speaker_1: "MANAGER",
    speaker_2: "EMPLOYEE",
    transcript: "Manager: Where is the meeting room?...",
    audio_url?: string
  },

  // Distractors (cách thiết kế đáp án gây nhiễu)
  distractors: [
    { type: "SAME_TOPIC", description: "Cùng chủ đề nhưng sai ngữ cảnh" },
    { type: "SYNTAX_MATCH", description: "Đúng ngữ pháp nhưng sai nghĩa" }
  ],

  cefr_level: string,
  difficulty_level: string,
  toeic_part: 2,
  status: "PUBLISHED"
}
```

### 3.3 Question Types (Enum)

```typescript
enum Part2QuestionType {
  WHERE = "WHERE",                 // Hỏi nơi chốn
  WHEN = "WHEN",                   // Hỏi thời gian
  WHAT = "WHAT",                   // Hỏi sự vật
  WHO = "WHO",                     // Hỏi người
  WHY = "WHY",                     // Hỏi lý do
  HOW = "HOW",                     // Hỏi cách thức
  YES_NO = "YES_NO",               // Câu hỏi Yes/No
  SUGGESTION = "SUGGESTION",       // Lời đề nghị
  REQUEST = "REQUEST",             // Yêu cầu
  OPINION = "OPINION",            // Ý kiến
  PURPOSE = "PURPOSE",             // Mục đích
  COMPARISON = "COMPARISON"        // So sánh
}

enum Part2AudioMode {
  SINGLE = "SINGLE",               // 1 người nói
  CONVERSATION = "CONVERSATION"    // 2 người hỏi đáp
}

enum DistractorType {
  SAME_TOPIC = "SAME_TOPIC",       // Đúng chủ đề, sai nội dung
  RHYME_ORIGIN = "RHYME_ORIGIN",  // Gây nhầm với từ gốc
  SIMILAR_SOUND = "SIMILAR_SOUND", // Âm thanh tương tự
  SYNTAX_MATCH = "SYNTAX_MATCH"   // Đúng ngữ pháp, sai nghĩa
}
```

### 3.4 API Endpoints

```
POST   /practice/listening/part2/sessions       - Tạo session
GET    /practice/listening/part2/sessions/:id   - Lấy session
POST   /practice/listening/part2/sessions/answer - Trả lời
POST   /practice/listening/part2/sessions/submit - Nộp bài
```

### 3.5 Ví Dụ Hoàn Chỉnh

```json
{
  "title": "Part 2 - Question about Time",
  "audio_url": "https://cdn.example.com/audio/part2_045.mp3",
  "duration_seconds": 3,
  "transcript": "When should I submit the report?",
  "question_type": "WHEN",
  "audio_mode": "SINGLE",
  "options": [
    { "key": "A", "text": "By Friday", "text_vi": "Trước thứ Sáu" },
    { "key": "B", "text": "The report is on the desk", "text_vi": "Báo cáo ở trên bàn" },
    { "key": "C", "text": "Yes, I will", "text_vi": "Vâng, tôi sẽ" }
  ],
  "correct_answer": "A",
  "distractors": [
    { "type": "SYNTAX_MATCH", "description": "Câu trả lời đúng ngữ pháp nhưng không trả lời câu hỏi" }
  ],
  "cefr_level": "A2",
  "difficulty_level": "EASY"
}
```

---

## 4. PART 3: SHORT CONVERSATIONS (Hội Thoại Ngắn)

### 4.1 Mô Tả

```
┌─────────────────────────────────────────────────────────────┐
│  🎧 CONVERSATION                                           │
│  ─────────────────────────────────────────────────────     │
│  Man: Did you finish reviewing the quarterly report?       │
│  Woman: Yes, I sent it to all department heads this       │
│         morning. I also included some recommendations       │
│         for the next quarter.                               │
│  ─────────────────────────────────────────────────────     │
│                                                             │
│  1. What did the woman do this morning?                    │
│     A. She wrote a new report                              │
│     B. She sent the report to department heads            │
│     C. She called the department heads                     │
│     D. She finished reading the report                     │
│                                                             │
│  2. What does the woman mention about the report?          │
│     A. It needs more data                                  │
│     B. It has recommendations for next quarter            │
│     C. It is very long                                     │
│     D. It was sent yesterday                               │
│                                                             │
│  3. What will probably happen next?                        │
│     A. The man will revise the report                     │
│     B. The woman will take a vacation                     │
│     C. The department heads will review it                │
│     D. A new meeting will be scheduled                    │
└─────────────────────────────────────────────────────────────┘
```

### 4.2 Schema

```typescript
// Collection: listening_conversations
{
  _id: ObjectId,
  title: string,                    // "Conversation #15 - Quarterly Report"
  domain: "LISTENING",
  exercise_type: "SHORT_CONVERSATION",
  toeic_part: 3,

  // Audio
  audio_url: string,
  duration_seconds: number,         // Thường 45-60 giây
  transcript: string,
  transcript_vi: string,
  segments?: [{                    // Optional: chia đoạn theo thời gian
    start_time: number,
    end_time: number,
    text: string,
    speaker: "MAN" | "WOMAN"
  }],

  // Speakers
  speaker_1: "MAN" | "WOMAN",
  speaker_2: "MAN" | "WOMAN",
  speaker_1_name?: string,          // "John" (optional)
  speaker_2_name?: string,         // "Sarah" (optional)

  // Conversation Type
  conversation_type: enum,          // Xem 4.3

  // 3 Questions (bắt buộc)
  questions: [
    {
      question_index: 0,
      question_text: "What did the woman do this morning?",
      question_text_vi: "Người phụ nữ đã làm gì sáng nay?",
      question_type: "FACTUAL",
      options: [
        { key: "A", text: "She wrote a new report", is_correct: false },
        { key: "B", text: "She sent the report to department heads", is_correct: true },
        { key: "C", text: "She called the department heads", is_correct: false },
        { key: "D", text: "She finished reading the report", is_correct: false }
      ],
      correct_answer: "B",
      explanation: "The woman says she 'sent it to all department heads this morning'",
      explanation_vi: "Người phụ nữ nói cô ấy 'đã gửi nó cho tất cả trưởng phòng sáng nay'"
    },
    // ... 2 câu hỏi nữa
  ],

  // Image (optional - cho loại có hình)
  image_url?: string,
  image_media_id?: string,

  cefr_level: string,
  difficulty_level: string,
  context_id: string,
  context_path: ["TOEIC", "Part 3", "Business"],
  status: "PUBLISHED"
}
```

### 4.3 Conversation Types (Enum)

```typescript
enum ConversationType {
  // Workplace
  WORKPLACE_MEETING = "WORKPLACE_MEETING",       // Cuộc họp
  WORKPLACE_PROJECT = "WORKPLACE_PROJECT",         // Dự án
  WORKPLACE_SCHEDULE = "WORKPLACE_SCHEDULE",       // Lịch trình
  WORKPLACE_EMAIL = "WORKPLACE_EMAIL",             // Email
  WORKPLACE_PHONECALL = "WORKPLACE_PHONECALL",     // Gọi điện

  // Social
  SOCIAL_GREETING = "SOCIAL_GREETING",             // Chào hỏi
  SOCIAL_PLANNING = "SOCIAL_PLANNING",              // Lên kế hoạch
  SOCIAL_TRAVEL = "SOCIAL_TRAVEL",                 // Du lịch
  SOCIAL_SHOPPING = "SOCIAL_SHOPPING",              // Mua sắm
  SOCIAL_DINING = "SOCIAL_DINING",                 // Ăn uống

  // Services
  SERVICE_RESTAURANT = "SERVICE_RESTAURANT",       // Nhà hàng
  SERVICE_HOTEL = "SERVICE_HOTEL",                 // Khách sạn
  SERVICE_AIRLINE = "SERVICE_AIRLINE",             // Hàng không
  SERVICE_BANK = "SERVICE_BANK",                    // Ngân hàng
  SERVICE_REPAIR = "SERVICE_REPAIR"                 // Sửa chữa
}

enum Part3QuestionType {
  MAIN_IDEA = "MAIN_IDEA",           // Ý chính
  DETAIL = "DETAIL",                 // Chi tiết cụ thể
  INFERENCE = "INFERENCE",           // Suy luận
  TONE = "TONE",                    // Giọng điệu
  PURPOSE = "PURPOSE",               // Mục đích
  REFERENCE = "REFERENCE",           // Đại từ thay thế
  VOCABULARY = "VOCABULARY"         // Từ vựng
}
```

### 4.4 API Endpoints

```
POST   /practice/listening/part3/sessions        - Tạo session
GET    /practice/listening/part3/sessions/:id    - Lấy session
POST   /practice/listening/part3/sessions/answer  - Trả lời
POST   /practice/listening/part3/sessions/replay - Phát lại audio
POST   /practice/listening/part3/sessions/submit  - Nộp bài
```

### 4.5 Ví Dụ Hoàn Chỉnh

```json
{
  "title": "Part 3 - Project Discussion",
  "domain": "LISTENING",
  "exercise_type": "SHORT_CONVERSATION",
  "toeic_part": 3,
  "conversation_type": "WORKPLACE_PROJECT",
  "audio_url": "https://cdn.example.com/audio/part3_012.mp3",
  "duration_seconds": 48,
  "transcript": "Man: How's the marketing campaign coming along?\nWoman: We've finished the initial research phase. Now we're working on the creative concepts.\nMan: That's great. When do you need my approval?\nWoman: By Thursday if possible. We're presenting to the CEO on Friday.",
  "speaker_1": "MAN",
  "speaker_2": "WOMAN",
  "speaker_1_name": "Manager",
  "speaker_2_name": "Marketing Lead",
  "questions": [
    {
      "question_index": 0,
      "question_text": "What phase has the woman completed?",
      "question_text_vi": "Giai đoạn nào đã được người phụ nữ hoàn thành?",
      "question_type": "DETAIL",
      "options": [
        { "key": "A", "text": "The creative phase", "is_correct": false },
        { "key": "B", "text": "The research phase", "is_correct": true },
        { "key": "C", "text": "The approval phase", "is_correct": false },
        { "key": "D", "text": "The presentation phase", "is_correct": false }
      ],
      "correct_answer": "B",
      "explanation": "The woman states 'We've finished the initial research phase'"
    },
    {
      "question_index": 1,
      "question_text": "What does the man need to do by Thursday?",
      "question_text_vi": "Người đàn ông cần làm gì trước thứ Năm?",
      "question_type": "DETAIL",
      "options": [
        { "key": "A", "text": "Approve the campaign", "is_correct": true },
        { "key": "B", "text": "Meet the CEO", "is_correct": false },
        { "key": "C", "text": "Finish the research", "is_correct": false },
        { "key": "D", "text": "Call the woman", "is_correct": false }
      ],
      "correct_answer": "A"
    },
    {
      "question_index": 2,
      "question_text": "What will happen on Friday?",
      "question_text_vi": "Điều gì sẽ xảy ra vào thứ Sáu?",
      "question_type": "INFERENCE",
      "options": [
        { "key": "A", "text": "The campaign will launch", "is_correct": false },
        { "key": "B", "text": "A presentation will be made", "is_correct": true },
        { "key": "C", "text": "The woman will take a day off", "is_correct": false },
        { "key": "D", "text": "New research will begin", "is_correct": false }
      ],
      "correct_answer": "B"
    }
  ],
  "cefr_level": "B1",
  "difficulty_level": "MEDIUM",
  "context_path": ["TOEIC", "Part 3", "Business"]
}
```

---

## 5. PART 4: SHORT TALKS (Bài Nói Ngắn)

### 5.1 Mô Tả

```
┌─────────────────────────────────────────────────────────────┐
│  🎧 ANNOUNCEMENT / TALK                                     │
│  ─────────────────────────────────────────────────────     │
│  [Audio: 45-60 seconds, single speaker]                    │
│                                                             │
│  "Good morning, everyone. This is an announcement from     │
│   the Human Resources department. Starting next month,      │
│   our company will implement a new flexible work           │
│   policy. Employees will be able to work from home        │
│   up to two days per week..."                              │
│  ─────────────────────────────────────────────────────     │
│                                                             │
│  1. What is this announcement about?                      │
│     A. A new product launch                                │
│     B. A change in work policy                            │
│     C. A salary increase                                   │
│     D. A new hiring process                                │
│                                                             │
│  2. How many days can employees work from home?            │
│     A. One day per week                                   │
│     B. Two days per week                                  │
│     C. Three days per week                                │
│     D. Five days per week                                 │
│                                                             │
│  3. When will the new policy take effect?                 │
│     A. This week                                          │
│     B. Next week                                          │
│     C. Next month                                         │
│     D. Next year                                          │
└─────────────────────────────────────────────────────────────┘
```

### 5.2 Schema

```typescript
// Collection: listening_talks
{
  _id: ObjectId,
  title: string,                    // "Announcement - New Work Policy"
  domain: "LISTENING",
  exercise_type: "SHORT_TALK",
  toeic_part: 4,

  // Audio
  audio_url: string,
  duration_seconds: number,         // Thường 45-90 giây
  transcript: string,
  transcript_vi: string,

  // Speaker
  speaker_gender: "MALE" | "FEMALE",
  speaker_name?: string,            // "HR Manager"
  speaker_role?: string,           // "HR Manager"

  // Talk Type
  talk_type: enum,                // Xem 5.3

  // 3 Questions (bắt buộc)
  questions: [
    {
      question_index: 0,
      question_text: "What is this announcement about?",
      question_text_vi: "Thông báo này nói về điều gì?",
      question_type: "MAIN_IDEA",
      options: [
        { key: "A", text: "A new product launch", is_correct: false },
        { key: "B", text: "A change in work policy", is_correct: true },
        { key: "C", text: "A salary increase", is_correct: false },
        { key: "D", text: "A new hiring process", is_correct: false }
      ],
      correct_answer: "B",
      explanation: "The talk explicitly discusses 'a new flexible work policy'",
      explanation_vi: "Bài nói nói rõ về 'chính sách làm việc linh hoạt mới'"
    }
    // ... 2 câu hỏi nữa
  ],

  // Image (optional)
  image_url?: string,
  image_media_id?: string,

  cefr_level: string,
  difficulty_level: string,
  context_id: string,
  context_path: ["TOEIC", "Part 4", "Announcements"],
  status: "PUBLISHED"
}
```

### 5.3 Talk Types (Enum)

```typescript
enum TalkType {
  // Announcements
  ANNOUNCEMENT_GENERAL = "ANNOUNCEMENT_GENERAL",       // Thông báo chung
  ANNOUNCEMENT_POLICY = "ANNOUNCEMENT_POLICY",         // Thông báo chính sách
  ANNOUNCEMENT_EVENT = "ANNOUNCEMENT_EVENT",           // Thông báo sự kiện
  ANNOUNCEMENT_SYSTEM = "ANNOUNCEMENT_SYSTEM",         // Thông báo hệ thống

  // Business
  BUSINESS_PRESENTATION = "BUSINESS_PRESENTATION",     // Thuyết trình
  BUSINESS_MEETING = "BUSINESS_MEETING",               // Họp
  BUSINESS_REPORT = "BUSINESS_REPORT",                 // Báo cáo
  BUSINESS_TRAINING = "BUSINESS_TRAINING",             // Đào tạo

  // Services
  SERVICE_FLIGHT = "SERVICE_FLIGHT",                   // Thông báo chuyến bay
  SERVICE_WEATHER = "SERVICE_WEATHER",                 // Thời tiết
  SERVICE_DIRECTION = "SERVICE_DIRECTION",            // Chỉ đường
  SERVICE_RESERVATION = "SERVICE_RESERVATION",         // Đặt chỗ

  // Media
  NEWS_BRIEFING = "NEWS_BRIEFING",                    // Tin tức
  RADIO_SHOW = "RADIO_SHOW",                          // Chương trình radio
  INTERVIEW = "INTERVIEW"                            // Phỏng vấn
}

enum Part4QuestionType {
  MAIN_IDEA = "MAIN_IDEA",           // Ý chính
  DETAIL = "DETAIL",                 // Chi tiết
  INFERENCE = "INFERENCE",           // Suy luận
  TONE = "TONE",                    // Giọng điệu
  PURPOSE = "PURPOSE",               // Mục đích
  VOCABULARY = "VOCABULARY",         // Từ vựng
  ATTITUDE = "ATTITUDE"             // Thái độ
}
```

### 5.4 API Endpoints

```
POST   /practice/listening/part4/sessions        - Tạo session
GET    /practice/listening/part4/sessions/:id    - Lấy session
POST   /practice/listening/part4/sessions/answer - Trả lời
POST   /practice/listening/part4/sessions/replay - Phát lại audio
POST   /practice/listening/part4/sessions/submit  - Nộp bài
```

### 5.5 Ví Dụ Hoàn Chỉnh

```json
{
  "title": "Part 4 - Company Policy Announcement",
  "domain": "LISTENING",
  "exercise_type": "SHORT_TALK",
  "toeic_part": 4,
  "talk_type": "ANNOUNCEMENT_POLICY",
  "audio_url": "https://cdn.example.com/audio/part4_008.mp3",
  "duration_seconds": 55,
  "transcript": "Good morning, everyone. This is an announcement from the Human Resources department. Starting next month, our company will implement a new flexible work policy. Employees will be able to work from home up to two days per week. This policy applies to all full-time employees who have completed their probation period. For more information, please visit the HR portal or contact your department manager.",
  "speaker_gender": "FEMALE",
  "speaker_name": "Sarah",
  "speaker_role": "HR Manager",
  "questions": [
    {
      "question_index": 0,
      "question_text": "What is this announcement about?",
      "question_text_vi": "Thông báo này nói về điều gì?",
      "question_type": "MAIN_IDEA",
      "options": [
        { "key": "A", "text": "A new product launch", "is_correct": false },
        { "key": "B", "text": "A change in work policy", "is_correct": true },
        { "key": "C", "text": "A salary increase", "is_correct": false },
        { "key": "D", "text": "A new hiring process", "is_correct": false }
      ],
      "correct_answer": "B"
    },
    {
      "question_index": 1,
      "question_text": "How many days can employees work from home?",
      "question_text_vi": "Nhân viên có thể làm việc từ nhà bao nhiêu ngày?",
      "question_type": "DETAIL",
      "options": [
        { "key": "A", "text": "One day per week", "is_correct": false },
        { "key": "B", "text": "Two days per week", "is_correct": true },
        { "key": "C", "text": "Three days per week", "is_correct": false },
        { "key": "D", "text": "Five days per week", "is_correct": false }
      ],
      "correct_answer": "B"
    },
    {
      "question_index": 2,
      "question_text": "Who can apply for this policy?",
      "question_text_vi": "Ai có thể áp dụng chính sách này?",
      "question_type": "DETAIL",
      "options": [
        { "key": "A", "text": "All employees", "is_correct": false },
        { "key": "B", "text": "Full-time employees after probation", "is_correct": true },
        { "key": "C", "text": "Managers only", "is_correct": false },
        { "key": "D", "text": "New employees", "is_correct": false }
      ],
      "correct_answer": "B"
    }
  ],
  "cefr_level": "B1",
  "difficulty_level": "MEDIUM",
  "context_path": ["TOEIC", "Part 4", "Announcements"]
}
```

---

## 6. DICTATION: Luyện Nghe Audio Dài

### 6.1 Mô Tả

Đây là loại bài **khác biệt nhất** - audio dài được chia thành nhiều đoạn (segments), mỗi đoạn có chỗ trống để điền.

```
┌─────────────────────────────────────────────────────────────────┐
│  🎧 DICTATION EXERCISE                                          │
│  Title: Business Meeting Transcription                          │
│  Audio Duration: 3 phút 30 giây                                │
│  Segments: 5 đoạn                                              │
│  Difficulty: [EASY] [MEDIUM] [HARD]                            │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  SEGMENT 1/5                                    [🔄 Replay: 2] │
│  ────────────────────────────────────────────────────────       │
│  Audio: Phát đoạn 1 (30 giây)                                  │
│                                                                 │
│  Preview Text:                                                  │
│  "Good morning, everyone. Thank you for attending [______]      │
│   meeting today. Before we begin, please [______] your        │
│   phones."                                                      │
│                                                                 │
│  Your Answer:                                                   │
│  Blank 1: [____________]                                        │
│  Blank 2: [____________]                                        │
│                                                                 │
│  Time: 60s                    [Next Segment →]                  │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

### 6.2 Schema - Dictation Exercise

```typescript
// Collection: listening_dictations
{
  _id: ObjectId,
  title: string,                    // "Business Meeting Transcription"
  title_vi: string,
  domain: "LISTENING",
  exercise_type: "DICTATION",

  // Audio
  audio_media_id: string,
  audio_url: string,
  duration_seconds: number,         // Tổng thời lượng audio
  transcript: string,               // Toàn bộ transcript
  transcript_vi: string,

  // Segments
  total_segments: number,
  total_words: number,

  // Difficulty Settings (3 mức)
  difficulty_settings: {
    easy: {
      hide_ratio: 0.2,            // Ẩn 20%, hiện 80%
      blank_types: ["WORD"],       // Chỉ từ đơn
      show_first_letter: false,
      show_length: false,
      time_per_segment: 60,
      allow_replay: true,
      replay_limit: 3
    },
    medium: {
      hide_ratio: 0.5,            // Ẩn 50%, hiện 50%
      blank_types: ["WORD", "PHRASE"],
      show_first_letter: true,
      show_length: true,
      time_per_segment: 90,
      allow_replay: true,
      replay_limit: 2
    },
    hard: {
      hide_ratio: 0.9,            // Ẩn 90%, hiện 10%
      blank_types: ["WORD", "PHRASE", "SENTENCE"],
      show_first_letter: false,
      show_length: false,
      time_per_segment: 120,
      allow_replay: true,
      replay_limit: 1
    }
  },

  // Practice Settings
  settings: {
    show_transcript_after: true,
    show_answers_immediately: true,
    enable_hints: true,
    max_hints_per_segment: 3,
    playback_speeds: [0.5, 0.75, 1.0, 1.25, 1.5],
    default_playback_speed: 1.0
  },

  cefr_level: string,
  difficulty_level: string,
  context_id: string,
  context_path: ["Dictation", "Business English"],
  status: "PUBLISHED"
}
```

### 6.3 Schema - Dictation Segment

```typescript
// Collection: dictation_segments
{
  _id: ObjectId,
  dictation_id: ObjectId,          // Liên kết với ListeningDictation

  segment_index: number,           // 0, 1, 2, 3, 4...
  start_time: number,              // Thời điểm bắt đầu (giây)
  end_time: number,               // Thời điểm kết thúc (giây)
  duration_seconds: number,        // Thời lượng segment

  // Text
  text: string,                   // "Good morning, everyone. Thank you for attending..."
  text_vi: string,
  word_count: number,

  // Blanks
  blanks: [
    {
      blank_index: number,        // 0, 1, 2...
      global_index: number,       // Toàn cục (0, 1, 2, 3, 4, 5...)
      blank_type: "WORD" | "PHRASE" | "SENTENCE",
      correct_answer: string,      // "the"
      alternative_answers: string[], // ["this", "today's"]
      start_char: number,         // Vị trí bắt đầu trong text
      end_char: number,           // Vị trí kết thúc
      start_word: number,
      end_word: number,
      is_key_word: boolean,      // Từ quan trọng
      difficulty_weight: number,  // 1, 2, 3
      hints: {
        easy: ["Bắt đầu bằng 't'", "Có 3 ký tự"],
        medium: ["Động từ", "Dùng để chỉ sự vật"],
        hard: ["Từ 'the'"]
      }
    }
  ],
  total_blanks: number,

  // Preview cho từng độ khó
  difficulty_preview: {
    easy: {
      blanks_to_hide: [0, 2],
      show_first_letter: false,
      show_length: false,
      preview_text: "Good morning, everyone. Thank you for attending [___] meeting today..."
    },
    medium: {
      blanks_to_hide: [0, 1, 2, 3],
      show_first_letter: true,
      show_length: true,
      preview_text: "[T___] [____] morning, everyone. [T___] you [___] attending [___] meeting..."
    },
    hard: {
      blanks_to_hide: [0, 1, 2, 3, 4],
      show_first_letter: false,
      show_length: false,
      preview_text: "[____________________] [____________________] [____________________]"
    }
  },

  status: "PUBLISHED"
}
```

### 6.4 Schema - Dictation Attempt

```typescript
// Collection: dictation_attempts
{
  _id: ObjectId,
  dictation_id: ObjectId,
  user_id: string,
  session_id: string,

  difficulty: "EASY" | "MEDIUM" | "HARD",

  // Stats
  total_segments: number,
  completed_segments: number,
  total_blanks: number,
  correct_blanks: number,
  incorrect_blanks: number,
  skipped_blanks: number,
  score_percent: number,
  weighted_score: number,          // Điểm có trọng số (HARD = 1.5x)

  // Segment Attempts
  segment_attempts: [
    {
      segment_index: number,
      total_blanks: number,
      correct_blanks: number,
      incorrect_blanks: number,
      skipped_blanks: number,
      score_percent: number,
      time_spent_seconds: number,
      replay_count: number,
      answers: [
        {
          blank_index: number,
          segment_index: number,
          user_answer: string,
          correct_answer: string,
          is_correct: boolean,
          is_skipped: boolean,
          edit_distance: number,   // Khoảng cách Levenshtein
          partial_score: number    // Điểm từng phần
        }
      ],
      started_at: Date,
      completed_at: Date
    }
  ],

  // Hints
  hint_usage: [
    { segment_index: number, blank_index: number, hint_level: number, used_at: Date }
  ],
  total_hints_used: number,

  // Time
  total_time_seconds: number,
  started_at: Date,
  completed_at: Date,

  status: "IN_PROGRESS" | "COMPLETED" | "ABANDONED"
}
```

### 6.5 Blank Types

```typescript
enum DictationBlankType {
  WORD = "WORD",           // Từ đơn: "the", "meeting", "today"
  PHRASE = "PHRASE",       // Cụm từ: "the meeting", "thank you"
  SENTENCE = "SENTENCE"    // Câu: "Good morning, everyone"
}
```

### 6.6 API Endpoints

```
# Quản lý bài Dictation
POST   /practice/dictation/exercises              - Tạo bài
POST   /practice/dictation/parse-audio           - Parse audio (AI transcription)
GET    /practice/dictation/exercises             - Danh sách bài
GET    /practice/dictation/exercises/:id          - Chi tiết bài

# Luyện tập
POST   /practice/dictation/sessions               - Tạo session
GET    /practice/dictation/sessions/:id          - Lấy session
POST   /practice/dictation/sessions/:id/segment   - Trả lời segment
POST   /practice/dictation/sessions/:id/replay   - Phát lại audio
POST   /practice/dictation/sessions/:id/hint     - Dùng gợi ý
POST   /practice/dictation/sessions/:id/submit   - Nộp bài
```

### 6.7 Ví Dụ Hoàn Chỉnh

```json
{
  "title": "Business Meeting - Q4 Review",
  "title_vi": "Họp kinh doanh - Đánh giá Q4",
  "domain": "LISTENING",
  "exercise_type": "DICTATION",
  "audio_url": "https://cdn.example.com/audio/dictation_001.mp3",
  "duration_seconds": 210,
  "transcript": "Good morning, everyone. Thank you for attending today's meeting. Before we begin, please turn off your mobile phones. Today we'll be reviewing our Q4 performance and discussing targets for next quarter.",
  "total_segments": 2,
  "total_words": 52,
  "difficulty_settings": {
    "easy": { "hide_ratio": 0.2, "blank_types": ["WORD"] },
    "medium": { "hide_ratio": 0.5, "blank_types": ["WORD", "PHRASE"] },
    "hard": { "hide_ratio": 0.9, "blank_types": ["WORD", "PHRASE", "SENTENCE"] }
  }
}
```

**Segment 1:**
```json
{
  "segment_index": 0,
  "start_time": 0,
  "end_time": 45,
  "text": "Good morning, everyone. Thank you for attending today's meeting.",
  "word_count": 10,
  "blanks": [
    {
      "blank_index": 0,
      "global_index": 0,
      "blank_type": "WORD",
      "correct_answer": "Good",
      "start_char": 0,
      "end_char": 3,
      "is_key_word": true,
      "difficulty_weight": 1
    },
    {
      "blank_index": 1,
      "global_index": 1,
      "blank_type": "PHRASE",
      "correct_answer": "for attending",
      "alternative_answers": ["attending", "being at"],
      "start_char": 26,
      "end_char": 41,
      "is_key_word": true,
      "difficulty_weight": 2
    }
  ],
  "total_blanks": 2,
  "difficulty_preview": {
    "easy": {
      "blanks_to_hide": [1],
      "preview_text": "Good morning, everyone. Thank you [______________] today's meeting."
    },
    "medium": {
      "blanks_to_hide": [0, 1],
      "show_first_letter": true,
      "preview_text": "[G___] morning, everyone. Thank you [______________] today's meeting."
    },
    "hard": {
      "blanks_to_hide": [0, 1],
      "preview_text": "[____________________] [______________] [____________________]"
    }
  }
}
```

### 6.8 So Sánh 3 Mức Độ

| Thuộc tính | EASY | MEDIUM | HARD |
|------------|------|--------|------|
| **Hide Ratio** | 20% | 50% | 90% |
| **Hiện** | 80% | 50% | 10% |
| **Blank Types** | WORD | WORD, PHRASE | WORD, PHRASE, SENTENCE |
| **Show First Letter** | ❌ | ✅ | ❌ |
| **Show Length** | ❌ | ✅ | ❌ |
| **Time/Segment** | 60s | 90s | 120s |
| **Replay Limit** | 3 | 2 | 1 |
| **Weighted Score** | 1.0x | 1.2x | 1.5x |

---

## 7. CẤU TRÚC COMMON

### 7.1 Common Enums

```typescript
// Trong enums/listening.enums.ts

enum SpeakerGender {
  MALE = "MALE",
  FEMALE = "FEMALE"
}

enum SpeakerRole {
  // Part 3
  MAN = "MAN",
  WOMAN = "WOMAN",
  MANAGER = "MANAGER",
  EMPLOYEE = "EMPLOYEE",
  CUSTOMER = "CUSTOMER",
  RECEPTIONIST = "RECEPTIONIST",
  // ...
}

enum CefrLevel {
  A1 = "A1",
  A2 = "A2",
  B1 = "B1",
  B2 = "B2",
  C1 = "C1",
  C2 = "C2"
}

enum DifficultyLevel {
  EASY = "EASY",
  MEDIUM = "MEDIUM",
  HARD = "HARD"
}
```

### 7.2 Practice Session Schema (Chung)

```typescript
// Collection: practice_sessions
{
  _id: ObjectId,
  user_id: string,
  domain: "LISTENING",
  exercise_type: string,            // "PICTURE_DESCRIPTION", "SHORT_CONVERSATION", etc.
  practice_mode: "RANDOM" | "CONTEXT" | "WEAKNESS",
  context_id?: string,
  cefr_level?: string,

  // Exercise IDs
  exercise_ids: string[],         // Danh sách bài tập
  question_ids: string[],         // Danh sách câu hỏi

  // Stats
  total_questions: number,
  answered_questions: number,
  correct_answers: number,
  score_percent: number,

  // Time
  time_spent_seconds: number,
  started_at: Date,
  completed_at?: Date,

  // Status
  status: "IN_PROGRESS" | "COMPLETED" | "ABANDONED",
  metadata: object
}
```

### 7.3 Context Taxonomy

```typescript
// Mẫu context_path cho các loại bài
const CONTEXTS = {
  toeic_part1: ["TOEIC", "Part 1", "Daily Activities"],
  toeic_part1_office: ["TOEIC", "Part 1", "Office Scenes"],
  toeic_part1_outdoor: ["TOEIC", "Part 1", "Outdoor Scenes"],

  toeic_part2: ["TOEIC", "Part 2", "Questions"],
  toeic_part2_when: ["TOEIC", "Part 2", "When Questions"],
  toeic_part2_where: ["TOEIC", "Part 2", "Where Questions"],
  // ...

  toeic_part3: ["TOEIC", "Part 3", "Conversations"],
  toeic_part3_business: ["TOEIC", "Part 3", "Business"],
  toeic_part3_service: ["TOEIC", "Part 3", "Services"],

  toeic_part4: ["TOEIC", "Part 4", "Talks"],
  toeic_part4_announcement: ["TOEIC", "Part 4", "Announcements"],
  toeic_part4_business: ["TOEIC", "Part 4", "Business Talks"],

  dictation: ["Dictation", "Business English"],
  dictation_beginner: ["Dictation", "Beginner"],
  dictation_intermediate: ["Dictation", "Intermediate"],
  dictation_advanced: ["Dictation", "Advanced"]
};
```

---

## 8. HƯỚNG DẪN TẠO BÀI TẬP

### 8.1 Checklist Chung

- [ ] **Audio chất lượng tốt** (rõ ràng, tốc độ phù hợp)
- [ ] **Transcript chính xác** (kiểm tra kỹ)
- [ ] **Đáp án đúng duy nhất** (không có 2 đáp án đều đúng)
- [ ] **Đáp án gây nhiễu hợp lý** (gần đúng nhưng sai)
- [ ] **CEFR level phù hợp** (độ khó từ vựng/ngữ pháp)
- [ ] **Context path rõ ràng** (để phân loại)
- [ ] **Explanation đầy đủ** (giải thích tại sao đúng/sai)

### 8.2 Checklist Part 1 (Picture Description)

1. **Chọn hình ảnh:**
   - [ ] Rõ ràng, dễ nhìn
   - [ ] Không có chi tiết gây nhầm lẫn
   - [ ] Phù hợp với đối tượng TOEIC

2. **Viết transcript:**
   - [ ] Mô tả CHÍNH XÁC những gì xảy ra trong ảnh
   - [ ] Dùng thì hiện tại đơn (Present Simple)
   - [ ] Độ dài 5-10 giây audio

3. **Tạo options:**
   - [ ] A đúng, B, C, D sai nhưng có vẻ hợp lý
   - [ ] Không có "obviously wrong" (rõ ràng sai)
   - [ ] Đáp án sai không quá dài hoặc quá ngắn

### 8.3 Checklist Part 2 (Question-Response)

1. **Viết câu hỏi:**
   - [ ] Ngữ pháp đúng
   - [ ] Rõ ràng loại câu hỏi (Where/When/What/Who/Why/How)
   - [ ] Phù hợp với level CEFR

2. **Tạo responses:**
   - [ ] 1 đúng, 2 sai
   - [ ] Đáp án sai không quá vô lý
   - [ ] Tránh "Yes/No" answer cho "Where/When" question

3. **Distractors:**
   - [ ] Cùng chủ đề nhưng sai ngữ cảnh
   - [ ] Đúng ngữ pháp nhưng sai nghĩa

### 8.4 Checklist Part 3 (Short Conversations)

1. **Viết dialogue:**
   - [ ] 2 người nói, 4-8 turns
   - [ ] Độ dài 45-60 giây audio
   - [ ] Nội dung tự nhiên, thực tế

2. **Viết 3 câu hỏi:**
   - [ ] Câu 1: Chi tiết cụ thể
   - [ ] Câu 2: Chi tiết cụ thể khác
   - [ ] Câu 3: Suy luận hoặc mục đích

3. **Cân bằng question types:**
   - [ ] MAIN_IDEA (ít nhất 1)
   - [ ] DETAIL (ít nhất 1)
   - [ ] INFERENCE (ít nhất 1)

### 8.5 Checklist Part 4 (Short Talks)

1. **Viết talk:**
   - [ ] 1 người nói, 45-90 giây
   - [ ] Có mở đầu và kết thúc
   - [ ] Nội dung thông tin rõ ràng

2. **Viết 3 câu hỏi:**
   - [ ] MAIN_IDEA hoặc PURPOSE
   - [ ] DETAIL
   - [ ] INFERENCE

3. **Đảm bảo:**
   - [ ] Thông tin trong câu hỏi không có trong audio
   - [ ] Không yêu cầu nhớ quá nhiều chi tiết

### 8.6 Checklist Dictation

1. **Chuẩn bị audio:**
   - [ ] Audio chất lượng cao, rõ ràng
   - [ ] Độ dài 1-5 phút
   - [ ] Chia thành segments (mỗi segment 30-60 giây)

2. **Transcription:**
   - [ ] Viết transcript chính xác
   - [ ] Xác định vị trí từng từ (start_char, end_char)
   - [ ] Đánh dấu từ quan trọng (is_key_word)

3. **Tạo blanks:**
   - [ ] Xác định từ/cụm từ để ẩn
   - [ ] Gán difficulty_weight (1=khó, 3=dễ)
   - [ ] Viết hints cho từng mức độ

4. **Preview:**
   - [ ] Kiểm tra preview ở cả 3 mức độ
   - [ ] Đảm bảo hide_ratio chính xác
   - [ ] Test với người dùng thực

---

## 9. MẪU DỮ LIỆU MẪU

### 9.1 Mẫu Part 1

```json
{
  "title": "Part 1 Sample - Person at Desk",
  "exercise_type": "PICTURE_DESCRIPTION",
  "toeic_part": 1,
  "picture_type": "WORKPLACE",
  "audio_url": "/audio/part1_sample.mp3",
  "duration_seconds": 5,
  "transcript": "In the picture, a man is sitting at his desk and working on a laptop computer.",
  "image_url": "/images/part1_sample.jpg",
  "options": [
    { "key": "A", "text": "The man is sleeping", "is_correct": false },
    { "key": "B", "text": "The man is working on a laptop", "is_correct": true },
    { "key": "C", "text": "The man is standing near a window", "is_correct": false },
    { "key": "D", "text": "The man is reading a book", "is_correct": false }
  ],
  "correct_answer": "B",
  "cefr_level": "A2",
  "difficulty_level": "EASY",
  "context_path": ["TOEIC", "Part 1", "Workplace"]
}
```

### 9.2 Mẫu Part 2

```json
{
  "title": "Part 2 Sample - When Question",
  "question_type": "WHEN",
  "audio_mode": "SINGLE",
  "audio_url": "/audio/part2_sample.mp3",
  "duration_seconds": 3,
  "transcript": "When will the new system be launched?",
  "options": [
    { "key": "A", "text": "Next month", "is_correct": true },
    { "key": "B", "text": "The IT department", "is_correct": false },
    { "key": "C", "text": "To improve efficiency", "is_correct": false }
  ],
  "correct_answer": "A",
  "cefr_level": "B1",
  "difficulty_level": "MEDIUM"
}
```

### 9.3 Mẫu Part 3

```json
{
  "title": "Part 3 Sample - Project Update",
  "conversation_type": "WORKPLACE_PROJECT",
  "audio_url": "/audio/part3_sample.mp3",
  "duration_seconds": 48,
  "transcript": "Man: How's the project coming along?\nWoman: We're on track. The development team finished the first phase last week.\nMan: Great! What's the next step?\nWoman: We'll start user testing on Monday.",
  "speaker_1": "MAN",
  "speaker_2": "WOMAN",
  "questions": [
    {
      "question_index": 0,
      "question_type": "DETAIL",
      "question_text": "What did the team finish last week?",
      "options": [
        { "key": "A", "text": "User testing", "is_correct": false },
        { "key": "B", "text": "The first phase", "is_correct": true },
        { "key": "C", "text": "A new project", "is_correct": false },
        { "key": "D", "text": "The presentation", "is_correct": false }
      ],
      "correct_answer": "B"
    }
  ],
  "cefr_level": "B1",
  "difficulty_level": "MEDIUM"
}
```

### 9.4 Mẫu Dictation

```json
{
  "title": "Dictation Sample - Introduction",
  "exercise_type": "DICTATION",
  "audio_url": "/audio/dictation_sample.mp3",
  "duration_seconds": 30,
  "total_segments": 1,
  "difficulty_settings": {
    "easy": { "hide_ratio": 0.2 },
    "medium": { "hide_ratio": 0.5 },
    "hard": { "hide_ratio": 0.9 }
  },
  "segments": [
    {
      "segment_index": 0,
      "start_time": 0,
      "end_time": 30,
      "text": "Welcome to today's lesson on business communication.",
      "blanks": [
        {
          "blank_index": 0,
          "global_index": 0,
          "blank_type": "WORD",
          "correct_answer": "Welcome",
          "difficulty_weight": 1
        },
        {
          "blank_index": 1,
          "global_index": 1,
          "blank_type": "WORD",
          "correct_answer": "business",
          "alternative_answers": ["corporate"],
          "difficulty_weight": 1
        }
      ]
    }
  ]
}
```

---

## 10. LIÊN HỆ & HỖ TRỢ

- **GitHub Issues**: Báo cáo lỗi hoặc yêu cầu tính năng mới
- **API Documentation**: `/docs/api/practice-service.md`
- **Database Schema**: Xem trong `apps/practice-service/src/modules/core/schemas/`

---

> **Document Version**: 1.0
> **Last Updated**: 2024
> **Author**: LingoSphere Team
