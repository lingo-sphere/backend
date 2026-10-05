# 📊 BÁO CÁO DASHBOARD PRACTICE - LINGO SPHERE

## Tổng quan

Dashboard Practice là module theo dõi và phân tích tiến độ học tập của người dùng trên nền tảng Lingo Sphere. Hệ thống thu thập dữ liệu từ **6 kỹ năng chính**: Ngữ pháp (Grammar), Từ vựng (Vocabulary), Đọc hiểu (Reading), Nghe hiểu (Listening), Viết (Writing), và Nói (Speaking).

---

## 🏗️ KIẾN TRÚC HỆ THỐNG

### Data Flow

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                           PRACTICE MODULES                                   │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐  │
│  │   GRAMMAR    │  │  VOCABULARY  │  │   READING    │  │  LISTENING   │  │
│  │  Practice    │  │   Practice    │  │  Practice    │  │   Practice    │  │
│  └──────┬───────┘  └──────┬───────┘  └──────┬───────┘  └──────┬───────┘  │
│         │                 │                 │                 │            │
│         ▼                 ▼                 ▼                 ▼            │
│  ┌─────────────────────────────────────────────────────────────┐          │
│  │                   PRACTICE_ATTEMPTS                          │          │
│  │           (Grammar, Listening, Vocabulary)                   │          │
│  └─────────────────────────────────────────────────────────────┘          │
│                                  │                                          │
│                                  ▼                                          │
│  ┌─────────────────────────────────────────────────────────────┐          │
│  │                   READING_ATTEMPTS                          │          │
│  │            (Reading - Separate Collection)                  │          │
│  └─────────────────────────────────────────────────────────────┘          │
│                                  │                                          │
│                                  ▼                                          │
│  ┌─────────────────────────────────────────────────────────────┐          │
│  │                USER_PRACTICE_PROFILES                        │          │
│  │            (Lifetime Skills Summary)                        │          │
│  └─────────────────────────────────────────────────────────────┘          │
│                                  │                                          │
│                                  ▼                                          │
│  ┌─────────────────────────────────────────────────────────────┐          │
│  │                 USER_SKILL_DAILY                             │          │
│  │               (Daily Stats Collection)                       │          │
│  └─────────────────────────────────────────────────────────────┘          │
│                                  │                                          │
│                                  ▼                                          │
│  ┌─────────────────────────────────────────────────────────────┐          │
│  │                   DASHBOARD API                             │          │
│  │              getDashboard(userId, period)                    │          │
│  └─────────────────────────────────────────────────────────────┘          │
│                                  │                                          │
│                                  ▼                                          │
│  ┌─────────────────────────────────────────────────────────────┐          │
│  │                    FRONTEND DASHBOARD                        │          │
│  │         ProgressSkillsTab Component                         │          │
│  └─────────────────────────────────────────────────────────────┘          │
└─────────────────────────────────────────────────────────────────────────────┘
```

### Collections & Data Sources

| Collection | Mục đích | Modules |
|------------|-----------|---------|
| `practice_attempts` | Chi tiết từng câu trả lời Grammar/Vocabulary/Listening | Grammar, Vocabulary, Listening |
| `reading_attempts` | Chi tiết bài đọc với answers[] | Reading |
| `writing_submissions` | Bài viết với AI rubric scores | Writing |
| `speaking_attempts` | Bài nói với AI rubric scores | Speaking |
| `user_practice_profiles` | Tổng hợp skills (lifetime stats) | Tất cả |
| `user_skill_daily` | Stats theo ngày | Tất cả |
| `user_mistakes` | Lỗi sai cần ôn (SRS) | Grammar, Reading, Listening, Vocabulary |
| `user_weaknesses` | Điểm yếu theo topic/context | Tất cả |

---

## 📈 CÁC THÀNH PHẦN DASHBOARD

### 1. PHONG ĐỘ & NHỊP ĐIỀU CHỈNH (Rolling Performance)

#### 1.1. Sparkline - Chuỗi câu trả lời gần nhất

**Mục đích:** Hiển thị 20 câu trả lời gần nhất dưới dạng thanh màu xanh (đúng) / đỏ (sai).

**Data source:**
```javascript
// Backend query
practice_attempts.find({ user_id })
  .sort({ created_at: -1 })
  .limit(20)

reading_attempts.find({ user_id, status: 'COMPLETED' })
  .sort({ completed_at: -1 })
  .limit(10)
  // Expand: Mỗi passage → N câu hỏi riêng
```

**Hiển thị:**
- **Thanh xanh (emerald)**: Câu trả lời đúng (100%)
- **Thanh đỏ (rose)**: Câu trả lời sai (0%)

**Khi hover:** Hiển thị tooltip với:
- Câu số mấy
- Đúng/Sai
- Thời gian làm
- Kỹ năng (Grammar/Reading/Vocabulary/...)
- Chủ đề/Bài tập
- CEFR Level (A1, A2, B1, B2, C1, C2)

**Chỉ số:**
| Chỉ số | Công thức | Ý nghĩa |
|--------|-----------|---------|
| `recent_accuracy` | Đúng / Tổng × 100 | Độ chính xác 20 câu gần nhất |
| `lifetime_accuracy` | Đúng / Tổng × 100 (toàn bộ) | Độ chính xác toàn thời gian |

#### 1.2. Momentum Indicator

**Momentum** = `recent_accuracy - lifetime_accuracy`

| Giá trị | Trạng thái | Màu |
|---------|-------------|-----|
| `+5%` trở lên | **Bứt phá** ⚡ | Xanh emerald |
| `-5%` trở xuống | **Chững lại** ↘ | Đỏ rose |
| Trong khoảng | **Ổn định** → | Xám |

**Công thức:**
```javascript
momentum_delta = recent_accuracy - lifetime_accuracy

if (momentum_delta >= 5) {
  momentum_status = 'ACCELERATING';
  status_label = 'Đang bứt phá';
} else if (momentum_delta <= -5) {
  momentum_status = 'DECLINING';
  status_label = 'Cần phục hồi';
}
```

---

### 2. TỐC ĐỘ TĂNG TRƯỞNG & NHỊP HỌC (Time-Based Metrics)

#### 2.1. Biểu đồ 7 ngày

**Cấu trúc dữ liệu:**
```typescript
dailyBreakdown7d = [
  {
    date: "2024-09-30",
    day_name: "T2",
    attempts: 10,           // Grammar attempts
    correct: 8,             // Correct
    accuracy: 80%,          // correct/attempts
    passages: 1,            // Reading/Listening
    subs: 0,                // Writing/Speaking
    questions_att: 15,       // Total questions
    skill_breakdown: {
      reading: { exercises: 1, questions: 0 },
      grammar: { exercises: 0, questions: 10 },
      vocabulary: { exercises: 0, questions: 5 },
      // ...
    }
  },
  // ... 7 ngày
]
```

**Chiều cao cột:** Tỷ lệ với `questions_attempted` của ngày đó.

**Màu cột:**
| Accuracy | Màu |
|---------|-----|
| `>= 70%` | Xanh (emerald) |
| `< 70%` | Tím (primary) |
| Không hoạt động | Xám (border) |

#### 2.2. Các chỉ số tuần

| Chỉ số | Công thức | Ý nghĩa |
|---------|-----------|---------|
| **Luyện 7 ngày qua** | `Σ (passages + subs + attempts)` | Tổng lượt luyện tập |
| **Nhịp độ học tập** | `Luyện / 7 ngày` | Trung bình lượt/ngày |
| **Δ Độ chính xác** | `Tuần này - Tuần trước` | Thay đổi accuracy |

#### 2.3. Growth Comparison

**So sánh tuần này vs tuần trước:**

| Chỉ số | Tuần này | Tuần trước | Thay đổi |
|--------|----------|------------|----------|
| Lượt luyện | 50 | 40 | `+25%` |
| Thời gian | 3h 20m | 2h 45m | `+20%` |
| Accuracy | 78% | 75% | `+3%` |

**Trend direction:**
```javascript
if (delta_accuracy > 2 || activity_growth > 15) {
  trend = 'UP';        // Tăng trưởng tích cực
} else if (delta_accuracy < -5 || activity_growth < -20) {
  trend = 'DOWN';      // Nhịp học chững lại
} else {
  trend = 'STEADY';    // Nhịp độ đều đặn
}
```

---

### 3. HOẠT ĐỘNG HỌC TẬP (Activity Overview)

**Vị trí:** Card nhỏ bên dưới biểu đồ 7 ngày

| Chỉ số | Nguồn | Giải thích |
|--------|-------|------------|
| ⏱️ **Thời gian học** | `this_week_time_formatted` | Tổng thời gian tuần này (giờ/phút) |
| 📝 **Bài tập hoàn thành** | `this_week_exercises` | Số lượt luyện tập |
| 🎯 **Số câu hỏi** | `this_week_questions` | Tổng câu trả lời |
| 📊 **Độ chính xác** | `this_week_accuracy` | % đúng tuần này |

---

### 4. CHI TIẾT NGÀY ĐƯỢC CHỌN (Selected Day Detail)

**Khi click vào cột ngày trong biểu đồ 7 ngày:**

#### 4.1. Tổng quan ngày

| Chỉ số | Giải thích |
|--------|------------|
| ⏱️ Thời gian học | Tổng thời gian ngày đó |
| 📝 Bài hoàn thành | Số passage + submission |
| 🎯 Câu trả lời | Tổng câu hỏi đã làm |
| 📊 Độ chính xác | % đúng ngày đó |

#### 4.2. Chi tiết theo kỹ năng (Skill Breakdown)

**Hiển thị badge màu cho từng kỹ năng:**

| Kỹ năng | Badge | Số liệu |
|---------|-------|---------|
| 📖 Đọc hiểu | Blue | X bài |
| 🎧 Nghe hiểu | Purple | X bài |
| 📚 Ngữ pháp | Green | X câu |
| 📝 Từ vựng | Amber | X câu |
| ✍️ Viết | Pink | X bài |
| 🎤 Nói | Rose | X bài |

**Giải thích:**
- **Bài (bài hoàn thành)**: Áp dụng cho Reading, Listening, Writing, Speaking
  - 1 passage đọc = 1 bài
  - 1 submission viết = 1 bài
- **Câu (câu hỏi)**: Áp dụng cho Grammar, Vocabulary
  - Mỗi câu hỏi = 1 attempt riêng

---

### 5. KỸ NĂNG ĐÃ LUYỆN TRONG NGÀY (Skills Practiced)

**Danh sách kỹ năng đã làm hôm đó:**

#### 5.1. Reading Details

| Chỉ số | Giải thích |
|--------|------------|
| Bài đọc hoàn thành | Số passage đã làm |
| Độ chính xác | % đúng / tổng câu |
| Tốc độ trung bình | Giây/câu |

#### 5.2. Writing Details (AI Rubric)

| Rubric | Giải thích |
|--------|------------|
| Đáp ứng đề (Task Achievement) | Đúng yêu cầu đề bài |
| Mạch lạc (Coherence) | Liên kết ý, logic |
| Vốn từ vựng (Lexical Resource) | Đa dạng từ vựng |
| Chuẩn ngữ pháp (Grammatical Accuracy) | Đúng ngữ pháp |
| Tính tự nhiên (Naturalness) | Nghe tự nhiên như người bản ngữ |
| Văn phong (Register) | Phù hợp ngữ cảnh formal/informal |

#### 5.3. Speaking Details (AI Rubric)

| Rubric | Giải thích |
|--------|------------|
| Phát âm (Pronunciation) | Rõ ràng, chuẩn âm |
| Lưu loát (Fluency) | Trôi chảy, không ngắt quãng |
| Ngữ pháp (Grammar) | Đúng ngữ pháp |
| Từ vựng (Vocabulary) | Đa dạng, phù hợp |
| Mạch lạc (Coherence) | Liên kết ý |
| Nội dung (Content) | Đầy đủ ý, phù hợp |

---

### 6. RADAR CHART (Writing & Speaking)

**Biểu đồ radar hiển thị 6 rubric scores cho Writing và Speaking.**

**Vị trí:** Tabs bên dưới khi chọn skill Writing/Speaking

**Cách đọc:**
- Mỗi trục = 1 rubric (0-100 điểm)
- Vùng màu = Profile của user
- Vùng xám = Mục tiêu tối thiểu (60 điểm)

---

### 7. ĐIỂM YẾU (Weaknesses)

**Nguồn data:** `user_mistakes` + `user_weaknesses`

#### 7.1. Các loại weakness

| Loại | Nguồn | Ví dụ |
|------|-------|-------|
| **Grammar** | `grammar_knowledge_id` | "Thì hiện tại hoàn thành" |
| **Context/Topic** | `context_id` | "Du lịch & Nghỉ dưỡng" |
| **CEFR Level** | `cefr_level` | B1, B2 |

#### 7.2. Severity Levels

| Level | Màu | Ý nghĩa |
|-------|-----|---------|
| **CRITICAL** | Đỏ | Blind spot - Sai khi tự tin đúng |
| **MODERATE** | Vàng | Cần ôn tập thêm |
| **LEARNING** | Xanh | Đang trong quá trình cải thiện |

#### 7.3. AI Recommendations

Hệ thống đề xuất kế hoạch học tập dựa trên:
- Blind spots (điểm yếu nghiêm trọng)
- Overdue mistakes (lỗi chưa ôn lâu)
- CEFR target level

---

### 8. LỊCH SỬ LUYỆN TẬP (Recent Practice History)

**Hiển thị:** 10 hoạt động gần nhất từ tất cả modules

| Module | Collection | Hiển thị |
|--------|------------|----------|
| Grammar/Vocabulary | `practice_attempts` | "Đúng/Sai • Topic • Thời gian" |
| Reading | `reading_attempts` | "Score% • Passage • Thời gian" |
| Writing | `writing_submissions` | "Score/100 • Task • Thời gian" |
| Speaking | `speaking_attempts` | "Score/100 • Task • Thời gian" |

---

## 📊 BẢNG TỔNG HỢP CÁC CHỈ SỐ

### Rolling Performance

| Chỉ số | Công thức | Ý nghĩa |
|--------|-----------|---------|
| `recent_accuracy` | `Đúng 20 câu / 20 × 100` | Độ chính xác gần đây |
| `lifetime_accuracy` | `Đúng toàn bộ / Tổng × 100` | Độ chính xác lịch sử |
| `momentum_delta` | `recent - lifetime` | Chỉ số momentum |
| `status_label` | Dựa trên momentum | Bứt phá / Ổn định / Chững lại |

### Time-Based

| Chỉ số | Công thức | Ý nghĩa |
|--------|-----------|---------|
| `this_week_exercises` | `Σ (passages + subs + attempts)` | Tổng lượt tuần này |
| `this_week_questions` | `Σ questions_attempted` | Tổng câu tuần này |
| `this_week_accuracy` | `Correct / Questions × 100` | Accuracy tuần này |
| `study_velocity` | `exercises / 7` | Trung bình lượt/ngày |
| `activity_growth_pct` | `(Tuần này - Tuần trước) / Tuần trước × 100` | % thay đổi |
| `overall_delta_accuracy` | `Tuần này acc - Tuần trước acc` | Thay đổi accuracy |

### Skill-Specific

| Skill | Chỉ số chính | Metric |
|-------|--------------|--------|
| Grammar | Accuracy | % đúng |
| Vocabulary | Mastered rate | % đã thuộc |
| Reading | Passage accuracy | % passage đúng |
| Listening | Exercise accuracy | % bài nghe đúng |
| Writing | AI Overall Score | 0-100 rubric |
| Speaking | AI Overall Score | 0-100 rubric |

---

## 🔧 CÔNG THỨC TÍNH TOÁN

### 1. Accuracy

```javascript
accuracy = (correct / total) × 100

// Ví dụ: 8 đúng / 10 câu = 80%
```

### 2. Weighted Average (cho Writing/Speaking)

```javascript
// Khi cập nhật avg score mới
new_avg = (old_avg × old_count + new_score) / new_count

// Ví dụ: 
// Avg cũ = 75, đã 5 lần
// Lần mới = 80
// Avg mới = (75×5 + 80) / 6 = 75.83
```

### 3. Study Velocity

```javascript
study_velocity = this_week_exercises / 7

// Ví dụ: 35 lượt / 7 ngày = 5 lượt/ngày
```

### 4. Growth Percentage

```javascript
growth_pct = ((this_week - last_week) / last_week) × 100

// Ví dụ: Tuần này 50, Tuần trước 40
// growth = (50-40)/40 × 100 = 25%
```

### 5. CEFR Level Distribution

```javascript
by_level = {
  A1: { total: 10, correct: 9, accuracy: 90 },
  A2: { total: 20, correct: 16, accuracy: 80 },
  B1: { total: 15, correct: 10, accuracy: 67 },
  B2: { total: 5, correct: 2, accuracy: 40 }
}
```

---

## 📱 RESPONSIVE BREAKPOINTS

| Breakpoint | Columns | Font sizes |
|------------|---------|------------|
| Mobile (<640px) | 1-2 cols | text-[10px]-text-[11px] |
| Tablet (640-1024px) | 2-3 cols | text-[11px]-text-[12px] |
| Desktop (>1024px) | 3-4 cols | text-[12px]-text-sm |

---

## ⚠️ LƯU Ý QUAN TRỌNG

### 1. Định nghĩa "Bài" vs "Câu"

| Loại | Định nghĩa | Ví dụ |
|------|------------|-------|
| **Bài hoàn thành** | 1 passage/submission = 1 bài | 1 bài đọc = 1 passage |
| **Câu hỏi** | Mỗi câu = 1 attempt | 1 bài đọc có 6 câu = 6 attempts |

### 2. AI Rubric Scoring (Writing/Speaking)

- **Điểm 0-100** cho mỗi rubric
- **Overall score** = Trung bình có trọng số của 6 rubric
- **Pass threshold**: 60 điểm

### 3. Data Freshness

| Data | Update frequency | Latency |
|------|------------------|---------|
| `practice_attempts` | Real-time | < 1 giây |
| `reading_attempts` | Real-time | < 1 giây |
| `user_skill_daily` | After each session | < 1 phút |
| `user_practice_profiles` | After each session | < 1 phút |

---

## 🔄 DATA FLOW MỖI KHI HOÀN THÀNH BÀI

```
1. User hoàn thành bài tập
       │
       ▼
2. Service tạo Attempt record
       │
       ▼
3. ProfileService cập nhật:
   ├── user_practice_profiles (lifetime)
   ├── user_skill_daily (theo ngày)
   └── user_mistakes (nếu sai)
       │
       ▼
4. Dashboard query data:
   ├── getDashboard() → Tổng hợp
   ├── getDayDetail() → Chi tiết ngày
   └── getRecentHistory() → Lịch sử
```

---

## 📋 CHECKLIST DASHBOARD

| Component | Status | Notes |
|-----------|--------|-------|
| Rolling Performance Sparkline | ✅ | 20 câu gần nhất |
| Momentum Indicator | ✅ | Bứt phá/Ổn định/Chững lại |
| 7-Day Activity Chart | ✅ | Với skill breakdown |
| Activity Overview | ✅ | Thời gian, Bài, Câu, Accuracy |
| Selected Day Details | ✅ | Với chi tiết từng skill |
| Skill Breakdown | ✅ | Đã fix hiển thị đúng |
| Reading Radar | ✅ | 6 rubric scores |
| Writing Radar | ✅ | 6 rubric scores |
| Speaking Radar | ✅ | 6 rubric scores |
| Weaknesses List | ✅ | Với AI recommendations |
| Recent History | ✅ | Tất cả modules |
| CEFR Progress | ✅ | Theo level |
| Mistake Tracking | ✅ | SRS integration |

---

*Document created: 2024*
*Version: 1.0*
*Author: Lingo Sphere Development Team*
