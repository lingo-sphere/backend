# TÀI LIỆU CONTEXT VÀ HƯỚNG DẪN MỞ RỘNG: HỆ THỐNG GRAMMAR & PHRASE PRACTICE

> **Tài liệu lưu trữ kỹ thuật dành cho Developer**: Toàn bộ kiến trúc, luồng dữ liệu, schema cơ sở dữ liệu, danh mục 44 chủ điểm (12 thì), quy tắc nghiệp vụ và hướng dẫn bảo trì/cập nhật hệ thống Luyện tập Ngữ pháp & Cụm từ (Grammar Practice) trong nền tảng **Lingo-sphere**.

---

## 1. TỔNG QUAN KIẾN TRÚC & NGUYÊN TẮC THIẾT KẾ

### 1.1. Phân định ranh giới Microservices
- **`practice-service`** (Chịu trách nhiệm chính):
  - Quản lý cơ sở dữ liệu `practice_db`.
  - Quản lý danh mục lý thuyết ngữ pháp (`grammar_knowledge`).
  - Quản lý ngân hàng câu hỏi ngữ pháp (`practice_items`).
  - Xử lý tạo phiên làm bài (`grammar_practice_sessions`), chấm điểm tức thì, cập nhật hồ sơ năng lực (`user_practice_profiles`) và tự động ghi nhận câu sai vào Sổ tay lỗi sai (`mistakes`).
- **`api-gateway`** (Đầu mối tiếp nhận yêu cầu từ Frontend):
  - Định tuyến các request `/practice/grammar/...` tới `practice-service`.
  - Kiểm tra xác thực (JWT Auth Guard) và tự động gắn `x-user-id` vào header chuyển tiếp.
- **`vocabulary-service`**:
  - Quản lý kho từ vựng toàn cục. Khi người học cần lưu các từ/cụm từ trong phần ngữ pháp về sổ tay, Frontend sẽ tương tác với `vocabulary-service` thông qua ID hoặc payload từ `target_vocabularies`.
- **`discovery-service` / NATS / Eureka**:
  - Không gọi chéo trực tiếp giữa các microservice bằng hardcoded URL mà luôn định tuyến qua Gateway hoặc discovery/message broker.

---

## 2. CƠ SỞ DỮ LIỆU & SCHEMA MONGODB (`practice_db`)

### 2.1. Collection `grammar_knowledge` (Chủ điểm lý thuyết)
Lưu trữ danh mục cây phân cấp lý thuyết và các chủ điểm ngữ pháp:
```typescript
{
  _id: ObjectId,
  code: string,               // Mã định danh duy nhất (VD: 'TENSES_PRESENT_SIMPLE')
  name_en: string,            // Tên tiếng Anh (VD: 'Present Simple Tense')
  name_vi: string,            // Tên tiếng Việt (VD: 'Thì Hiện tại đơn')
  category: string,           // Phân loại (TENSES, PREPOSITIONS, CONNECTORS, ADVANCED_SYNTAX,...)
  cefr_level: 'A1' | 'A2' | 'B1' | 'B2' | 'C1', // Cấp độ CEFR
  structure_pattern?: string, // Công thức cốt lõi (VD: 'S + V(s/es) + O')
  description_vi?: string,    // Giải thích ngắn gọn cách dùng và mẹo nhận biết
  path: string[],             // Cây phân cấp ['Grammar', category, name_en]
  path_string: string,        // 'Grammar > TENSES > Present Simple Tense'
  status: 'ACTIVE' | 'ARCHIVED',
  usage_count: number,
  created_at: Date,
  updated_at: Date
}
```

### 2.2. Collection `practice_items` (Ngân hàng câu hỏi luyện tập)
Mỗi câu hỏi liên kết chặt chẽ với một chủ điểm ngữ pháp và nhúng trực tiếp nghĩa từ vựng ngữ cảnh:
```typescript
{
  _id: ObjectId,
  domain: 'GRAMMAR',
  exercise_type: string,      // Mã chủ điểm (VD: 'TENSES', 'PHRASAL_VERBS',...)
  question_type: 'MULTIPLE_CHOICE' | 'FILL_BLANK' | 'ORDERING',
  cefr_level: 'A1' | 'A2' | 'B1' | 'B2' | 'C1',
  difficulty_level: 'EASY' | 'MEDIUM' | 'HARD',
  grammar_knowledge_id: string, // ID tham chiếu tới grammar_knowledge._id
  question_text_en: string,   // Nội dung câu hỏi tiếng Anh
  question_text_vi?: string,  // Dịch nghĩa câu hỏi tiếng Việt
  instruction_en?: string,    // Hướng dẫn làm bài
  instruction_vi?: string,
  
  // DỮ LIỆU CÂU HỎI THEO TỪNG DẠNG
  question_data: {
    options?: [               // Dành cho MULTIPLE_CHOICE
      { key: 'A', text: string, is_correct: boolean },
      { key: 'B', text: string, is_correct: boolean },
      ...
    ],
    correct_answer?: string,  // Dành cho FILL_BLANK & ORDERING
    alternative_answers?: string[], // Các đáp án chấp nhận khác (chữ hoa/thường)
    ordering_items?: string[],      // Các thẻ từ/cụm từ cần sắp xếp
    explanation?: string,
    explanation_vi?: string   // Giải thích chi tiết ngữ pháp bằng tiếng Việt
  },

  // TÍCH HỢP TỪ VỰNG & CỤM TỪ NGỮ CẢNH (Quick Popover)
  target_vocabularies: [
    {
      vocabulary_id?: string, // Tham chiếu sang vocabulary_db (nếu có)
      word: string,           // Cụm từ hoặc từ vựng trọng tâm (VD: 'under no circumstances')
      meaning_order?: number, // Thứ tự nét nghĩa chuẩn xác theo ngữ cảnh
      meaning_vi: string,     // Nghĩa tiếng Việt chuẩn ngữ cảnh
      pos?: string,           // Từ loại (verb, noun, phrase, idiom, adj)
      ipa?: string            // Phiên âm chuẩn quốc tế IPA
    }
  ],
  vocabulary_ids: string[],
  total_attempts: number,
  correct_count: number,
  created_at: Date,
  updated_at: Date
}
```

### 2.3. Collection `user_practice_profiles` (Hồ sơ năng lực & Mở khóa cấp độ)
Theo dõi tiến độ học tập của người dùng, tích hợp cơ chế mở khóa cấp độ theo điều kiện:
- **Điều kiện mở khóa cấp độ tiếp theo**:
  - Người dùng hoàn thành ít nhất **80% số chủ điểm** của cấp độ hiện tại.
  - Tỷ lệ làm đúng trung bình đạt ít nhất **80%**.
- **Cấu trúc lưu trữ**:
```typescript
{
  user_id: string,
  grammar_stats: {
    total_attempts: number,
    total_correct: number,
    accuracy_rate: number,    // Tính lũy kế chính xác (total_correct / total_attempts * 100)
    level_progress: {
      'A1': { completed_topics: string[], accuracy_rate: number, is_unlocked: true },
      'A2': { completed_topics: string[], accuracy_rate: number, is_unlocked: boolean },
      'B1': { completed_topics: string[], accuracy_rate: number, is_unlocked: boolean },
      'B2': { completed_topics: string[], accuracy_rate: number, is_unlocked: boolean },
      'C1': { completed_topics: string[], accuracy_rate: number, is_unlocked: boolean }
    },
    by_type: { ... }
  },
  updated_at: Date
}
```

### 2.4. Collection `mistakes` (Sổ tay lỗi sai - Mistake Vault)
Khi người dùng làm sai bất kỳ câu hỏi nào trong phiên luyện tập, hệ thống tự động gọi `MistakeService.createMistake()`:
- `source_type`: `'PRACTICE_SESSION'`
- `source_id`: `session_id`
- `item_id`: `practice_item._id`
- `context.domain`: `'GRAMMAR'`
- `context.user_answer`: Câu trả lời sai của người dùng
- `context.correct_answer`: Đáp án chính xác
- `context.explanation`: Lời giải thích ngữ pháp tiếng Việt

---

## 3. DANH MỤC 44 CHỦ ĐIỂM NGỮ PHÁP & 12 THÌ TIẾNG ANH (A1 -> C1)

Hệ thống hiện tại gồm **44 chủ điểm** và **264 câu hỏi chuẩn** (mỗi chủ điểm chính xác 6 câu).

### Cấp độ A1 - Beginner (8 chủ điểm, 48 câu hỏi)
1. `VERB_TO_BE`: Động từ To Be (*am/is/are*)
2. `TENSES_PRESENT_SIMPLE`: **Thì Hiện tại đơn** (*S + V(s/es)*)
3. `TENSES_PRESENT_CONTINUOUS`: **Thì Hiện tại tiếp diễn** (*S + am/is/are + V-ing*)
4. `QUANTIFIERS_SOME_ANY`: Lượng từ (*Some, Any, Much, Many*) & Cấu trúc *There is / There are*
5. `NOUN_PHRASES_BASIC`: Cấu trúc Cụm danh từ cơ bản
6. `ARTICLES_A_AN_THE`: Mạo từ xác định & bất định (*a, an, the*)
7. `PRONOUNS_AND_POSSESSIVES`: Đại từ nhân xưng và Tính từ sở hữu
8. `PREPOSITIONS_PLACE_TIME_BASIC`: Giới từ nơi chốn và thời gian cơ bản (*in, on, at*)

### Cấp độ A2 - Elementary (8 chủ điểm, 48 câu hỏi)
1. `TENSES_PAST_SIMPLE`: **Thì Quá khứ đơn** (*S + V2/ed*)
2. `TENSES_PAST_CONTINUOUS`: **Thì Quá khứ tiếp diễn** (*was/were + V-ing* phối hợp *When / While*)
3. `FUTURE_WILL_GOING_TO`: **Thì Tương lai đơn & Tương lai gần** (*will* vs *be going to*)
4. `COMPARATIVES_SUPERLATIVES`: So sánh hơn và So sánh nhất của tính từ/trạng từ
5. `GERUND_INFINITIVE_BASIC`: Danh động từ (*V-ing*) & Động từ nguyên mẫu (*to-V*) cơ bản
6. `DEPENDENT_PREPOSITIONS_ADJ`: Cụm Tính từ đi kèm Giới từ (*interested in, good at, proud of*)
7. `MODALS_ADVICE_OBLIGATION`: Động từ khiếm khuyết (*should, must, have to*)
8. `CONDITIONALS_ZERO_FIRST`: Câu điều kiện loại 0 và loại 1

### Cấp độ B1 - Intermediate (10 chủ điểm, 60 câu hỏi)
1. `TENSES_PRESENT_PERFECT`: **Thì Hiện tại hoàn thành** (*S + have/has + V3/ed*)
2. `TENSES_PRESENT_PERFECT_CONTINUOUS`: **Thì Hiện tại hoàn thành tiếp diễn** (*have/has been + V-ing*)
3. `TENSES_PAST_PERFECT`: **Thì Quá khứ hoàn thành** (*had + V3/ed*)
4. `REPORTED_SPEECH`: Câu Gián tiếp / Tường thuật (Lùi thì, đổi ngôi, trạng từ)
5. `MODAL_VERBS_DEDUCTION`: Động từ khuyết thiếu suy đoán ở hiện tại (*must be, can't be, might be*)
6. `PASSIVE_VOICE_BASIC`: Câu bị động cơ bản (*be + V3/ed*)
7. `CONDITIONALS_SECOND`: Câu điều kiện loại 2 (*If + Past Simple, would + V*)
8. `RELATIVE_CLAUSES_DEFINING`: Mệnh đề quan hệ xác định (*who, whom, which, that, whose*)
9. `DEPENDENT_PREPOSITIONS_VERB`: Cụm Động từ đi kèm Giới từ (*rely on, succeed in, apologize for*)
10. `DEPENDENT_PREPOSITIONS_NOUN`: Cụm Danh từ đi kèm Giới từ (*reason for, solution to, impact on*)

### Cấp độ B2 - Upper-Intermediate (13 chủ điểm, 78 câu hỏi)
1. `TENSES_PAST_PERFECT_CONTINUOUS`: **Thì Quá khứ hoàn thành tiếp diễn** (*had been + V-ing*)
2. `TENSES_FUTURE_CONTINUOUS`: **Thì Tương lai tiếp diễn** (*will be + V-ing*)
3. `TENSES_FUTURE_PERFECT`: **Thì Tương lai hoàn thành** (*will have + V3/ed*)
4. `TENSES_FUTURE_PERFECT_CONTINUOUS`: **Thì Tương lai hoàn thành tiếp diễn** (*will have been + V-ing*)
5. `WISH_AND_IF_ONLY`: Cấu trúc Câu ước (*Wish / If only* hiện tại, quá khứ, tương lai)
6. `CAUSATIVE_AND_ADVANCED_PASSIVE`: Thể Sai khiến (*Have/Get sth done*) & Bị động khách quan
7. `MODAL_PERFECT_PAST`: Modals trong quá khứ (*must have V3, should have V3, couldn't have V3*)
8. `CORRELATIVE_CONJUNCTIONS`: Cụm Liên từ tương quan sóng đôi (*Both...and, Either...or, Neither...nor*)
9. `CONDITIONALS_THIRD_MIXED`: Câu điều kiện loại 3 và Điều kiện hỗn hợp (*Mixed Conditionals*)
10. `PHRASAL_VERBS_STRUCTURE`: Cụm động từ nâng cao và quy tắc tách tân ngữ
11. `CONNECTORS_PHRASAL`: Cụm Liên từ chỉ nhượng bộ và nhân quả (*Although, In spite of, Due to*)
12. `FIXED_PREPOSITIONAL_PHRASES`: Cụm Giới từ cố định chức năng (*in terms of, on behalf of, in accordance with*)
13. `REDUCED_RELATIVE_CLAUSES`: Rút gọn mệnh đề quan hệ thành Cụm phân từ (*V-ing / V3-ed*)

### Cấp độ C1 - Advanced (5 chủ điểm, 30 câu hỏi)
1. `INVERSION_NEGATIVE_ADVERBIALS`: Đảo ngữ với Trạng từ Phủ định và Giới hạn (*Hardly, Seldom, Under no circumstances*)
2. `INVERSION_CONDITIONALS`: Đảo ngữ câu Điều kiện lược bỏ If (*Should / Were / Had*)
3. `CLEFT_SENTENCES_EMPHASIS`: Câu chẻ nhấn mạnh (*It-cleft* & *Wh-cleft*)
4. `PARTICIPIAL_CLAUSES_ADVANCED`: Mệnh đề phân từ rút gọn nâng cao (*Having + V3/ed*)
5. `SUBJUNCTIVE_MOOD_FORMAL`: Thể Giả định Trang trọng (*It is imperative that + S + V-bare*)

---

## 4. LUỒNG NGHIỆP VỤ & API CONTRACTS

Tất cả các endpoint dưới đây đều được định tuyến qua API Gateway: `http://localhost:3000/practice/grammar/...`

| Method | Endpoint Gateway | Mục đích | Payload / Params |
| :--- | :--- | :--- | :--- |
| `GET` | `/practice/grammar/levels` | Lấy danh sách 5 cấp độ A1->C1 kèm thống kê hoàn thành và trạng thái mở khóa | Gắn kèm `Bearer token` |
| `GET` | `/practice/grammar/topics?level=B1` | Lấy danh sách chủ điểm ngữ pháp theo cấp độ | Query: `level` (A1, A2, B1, B2, C1) |
| `POST` | `/practice/grammar/sessions` | Khởi tạo phiên làm bài luyện tập ngữ pháp | Body: `{ topic_code: string, question_count?: number }` (Mặc định lấy 6 câu) |
| `POST` | `/practice/grammar/sessions/:sessionId/submit-item` | Nộp từng câu hỏi, chấm điểm tức thì, ghi Mistake nếu sai | Body: `{ item_id: string, user_answer: any, time_spent_ms?: number }` |
| `POST` | `/practice/grammar/sessions/:sessionId/finish` | Nộp toàn bộ phiên làm bài, tính điểm, cập nhật `user_practice_profiles` | URL param: `sessionId` |

---

## 5. CẤU TRÚC MÃ NGUỒN (CODEBASE LAYOUT)

```
Lingo-sphere/
├── backend/
│   ├── apps/
│   │   ├── api-gateway/
│   │   │   └── src/controllers/practice-gateway.controller.ts  # Đăng ký 5 router grammar
│   │   └── practice-service/
│   │       ├── src/
│   │       │   ├── controllers/practice-service.controller.ts  # Controller xử lý nghiệp vụ
│   │       │   ├── dtos/grammar-practice.dto.ts                # DTOs & Validation
│   │       │   ├── services/grammar-practice.service.ts        # Logic bài tập, tính điểm, mở khóa
│   │       │   └── schemas/
│   │       │       ├── practice-item.schema.ts                 # Schema PracticeItem & TargetVocab
│   │       │       ├── grammar-knowledge.schema.ts             # Schema GrammarKnowledge
│   │       │       └── user-practice-profile.schema.ts         # Schema Profile & Level Progress
│   │       └── scripts/
│   │           ├── GRAMMAR_PRACTICE_CONTEXT.md                 # FILE TÀI LIỆU NÀY
│   │           ├── seed-all-grammar.ts                         # MASTER RUNNER SEED DATA
│   │           └── seed-data/                                  # DỮ LIỆU SEED CHIA THEO CẤP ĐỘ
│   │               ├── types.ts                                # Kiểu TypeScript SeedTopic, SeedQuestion
│   │               ├── a1-topics.ts                            # 8 chủ điểm A1 (48 câu)
│   │               ├── a2-topics.ts                            # 8 chủ điểm A2 (48 câu)
│   │               ├── b1-topics.ts                            # 10 chủ điểm B1 (60 câu)
│   │               ├── b2-topics.ts                            # 13 chủ điểm B2 (78 câu)
│   │               └── c1-topics.ts                            # 5 chủ điểm C1 (30 câu)
└── frontend-web/
    └── src/
        ├── app/(study)/grammar/
        │   └── page.tsx                                        # Trang chính: Luyện tập theo cấp độ & Tra cứu lý thuyết
        └── features/practice/
            ├── components/
            │   ├── grammar.workspace.tsx                       # Không gian làm bài (MCQ, Điền từ, Sắp xếp từ)
            │   └── vocab.quick.popover.tsx                     # Quick Popover 1 chạm tra IPA, từ loại, nghĩa tiếng Việt
            ├── services/grammar-practice.service.ts            # Client API Service
            └── types/grammar-practice.ts                       # TypeScript interfaces phía Client
```

---

## 6. HƯỚNG DẪN MỞ RỘNG & BỔ SUNG DỮ LIỆU TRONG TƯƠNG LAI

### 6.1. Bổ sung thêm câu hỏi vào chủ điểm đã có
1. Mở file tương ứng trong `backend/apps/practice-service/scripts/seed-data/`:
   - Cấp độ A1: `a1-topics.ts`
   - Cấp độ A2: `a2-topics.ts`
   - Cấp độ B1: `b1-topics.ts`
   - Cấp độ B2: `b2-topics.ts`
   - Cấp độ C1: `c1-topics.ts`
2. Tìm đến chủ điểm cần thêm (theo `code`).
3. Thêm phần tử mới vào mảng `items`:
   - Đảm bảo tuân thủ định dạng `MULTIPLE_CHOICE`, `FILL_BLANK`, hoặc `ORDERING`.
   - Nếu câu hỏi liên quan đến từ vựng, cụm từ, phrasal verbs, nhớ gắn mảng `target_vocabularies` với đầy đủ `word`, `meaning_vi`, `pos`, `ipa`.

### 6.2. Tạo thêm chủ điểm ngữ pháp hoàn toàn mới
1. Mở file cấp độ tương ứng.
2. Thêm một đối tượng `SeedTopic` mới:
   ```typescript
   {
     code: 'TÊN_MÃ_IN_HOA',
     name_en: 'Tên tiếng Anh',
     name_vi: 'Tên tiếng Việt',
     category: 'DANH_MỤC',
     cefr_level: 'B1', // hoặc A1, A2, B2, C1
     structure_pattern: 'Công thức tóm tắt',
     description_vi: 'Giải thích tóm lược',
     items: [
       // Tối thiểu 6 câu hỏi chuẩn
     ]
   }
   ```

### 6.3. Thực thi script nạp dữ liệu cập nhật
Chạy lệnh sau tại thư mục `backend/`:
```bash
npx ts-node apps/practice-service/scripts/seed-all-grammar.ts
```
> **Cơ chế Upsert an toàn**: Script được thiết kế theo cơ chế **Upsert** (nếu chủ điểm hoặc câu hỏi đã có sẽ chỉ cập nhật thuộc tính mới, nếu chưa có sẽ tự động tạo mới). Bạn có thể chạy script này nhiều lần mà không lo bị trùng lặp dữ liệu trong database.
