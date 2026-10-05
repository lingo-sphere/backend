# Reading Integration Checklist - Practice Dashboard

## ✅ ĐÃ TÍCH HỢP

### 1. Profile Updates (Cập nhật hồ sơ)
| Component | Status | Notes |
|-----------|--------|-------|
| `updateReadingStats()` | ✅ | Cập nhật `user_skill_daily` + `user_practice_profile` |
| `updateReadingSkillSummary()` | ✅ | Weighted average cho reading stats |
| Mistake Service (`createMistake`) | ✅ | Đã fix - thêm `source_type`, `exercise_type` |

### 2. Dashboard Components

#### A. Rolling Performance (Sparkline - 20 câu gần nhất)
| Component | Status | Notes |
|-----------|--------|-------|
| Query `practice_attempts` | ✅ | Grammar, Listening, Vocabulary |
| Query `reading_attempts` | ✅ | Expand thành từng câu hỏi |
| Merge & sort by time | ✅ | 20 items gần nhất |
| Display reading correctly | ✅ | Hiển thị `Câu X - Đọc hiểu` |

#### B. Activity Chart (7 cột tuần)
| Component | Status | Notes |
|-----------|--------|-------|
| Query `user_skill_daily` | ✅ | Reading stats đã có trong `dailyStatsData` |
| Passages completed | ✅ | `passages_completed` |
| Questions attempted | ✅ | `questions_attempted` |
| Accuracy calculation | ✅ | Từ `questions_correct / questions_attempted` |

#### C. Skills Recent (6 kỹ năng)
| Component | Status | Notes |
|-----------|--------|-------|
| Reading accuracy | ✅ | `profile.skills.reading.accuracy_rate` |
| Reading total | ✅ | `profile.skills.reading.total_attempts` |
| Reading has_data | ✅ | Check `total_attempts > 0` |

#### D. Recent Practice History
| Component | Status | Notes |
|-----------|--------|-------|
| Grammar/Listening attempts | ✅ | Từ `practice_attempts` |
| Writing submissions | ✅ | Từ `writing_submissions` |
| Speaking attempts | ✅ | Từ `speaking_attempts` |
| **Reading attempts** | ✅ | **VỪA THÊM** - Từ `reading_attempts` |

#### E. Top Weaknesses
| Component | Status | Notes |
|-----------|--------|-------|
| Grammar weaknesses | ✅ | Từ `user_weaknesses` |
| Context weaknesses | ✅ | Từ `user_weaknesses` |
| Reading mistakes | ✅ | Từ `user_mistakes` với `domain=READING` |

#### F. Weekly Comparison
| Component | Status | Notes |
|-----------|--------|-------|
| Reading comparison | ✅ | `thisWeekAttempts`, `thisWeekCorrect`, `thisWeekAccuracy` |

### 3. Daily Stats (`user_skill_daily`)
| Field | Status | Notes |
|-------|--------|-------|
| `passages_completed` | ✅ | +1 khi submit reading |
| `questions_attempted` | ✅ | Tổng số câu hỏi |
| `questions_correct` | ✅ | Số câu đúng |
| `avg_score_percent` | ✅ | Điểm % trung bình |

---

## ⚠️ CẦN LƯU Ý

### 1. Backfill data cũ
- Reading attempts **trước khi fix** sẽ **KHÔNG** có `question_number`
- Cần chạy script migration để backfill

### 2. User Skill Daily cho Reading
- `updateReadingStats()` gọi `dailyService.upsert()` ✅
- Nhưng `updateProfileFromAttempt()` **KHÔNG** gọi cho Reading
- Lý do: Reading dùng `ReadingAttempt` schema riêng, không qua `PracticeAttempt`

### 3. Data Flow Diagram
```
Reading Practice → submitAttempt()
  ├── 1. Create ReadingAttempt (answers với question_number) ✅
  ├── 2. mistakeService.createMistake() (nếu sai) ✅
  ├── 3. profileService.updateReadingStats()
  │     ├── dailyService.upsert() → user_skill_daily ✅
  │     └── updateReadingSkillSummary() → user_practice_profile ✅
  └── 4. outboxService.createEvent() ✅
```

---

## 📋 CÁC BẢNG LIÊN QUAN

| Collection | Purpose | Reading Data |
|-----------|---------|--------------|
| `reading_attempts` | Chi tiết từng bài reading | ✅ Primary |
| `practice_attempts` | Grammar, Listening, Vocabulary | ❌ Không có Reading |
| `user_skill_daily` | Stats theo ngày | ✅ Reading stats |
| `user_practice_profiles` | Lifetime skills summary | ✅ Reading summary |
| `user_mistakes` | Lỗi sai cần ôn | ✅ Reading mistakes |
| `user_weaknesses` | Điểm yếu theo topic | ✅ Context weaknesses |

---

## 🔧 MIGRATION SCRIPT

```bash
# Chạy để backfill question_number cho reading_attempts cũ
cd backend/apps/practice-service
npx ts-node scripts/migrate-reading-attempts.ts
```
