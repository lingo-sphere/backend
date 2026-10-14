# PRACTICE SERVICE V2 - IMPLEMENTATION SUMMARY

## Completed Phases

### ✅ Phase 1: Critical Fixes

|  Task                                             | Status  | Files                                                                   |
| ------------------------------------------------ | ------- | ----------------------------------------------------------------------- |
| Remove duplicate SpacedRepetitionSchedule schema | ✅ Done | Deleted `modules/mistakes/schemas/spaced-repetition-schedule.schema.ts` |
| Remove duplicate UserMistake schema              | ✅ Done | Deleted `modules/core/schemas/user-mistake.schema.ts`                   |
| Add server-side grading `submitMistakeReview()`  | ✅ Done | `modules/mistakes/services/mistake.service.ts`                          |
| Add `@Post /mistakes/:id/submit-review/:userId`  | ✅ Done | `practice-service.controller.ts`                                        |
| Deprecate insecure `reviewMistake()`             | ✅ Done | Marked as `@deprecated`                                                 |

### ✅ Phase 2: Schema Enhancement

| Task                                                         | Status  | Files                                             |
| ------------------------------------------------------------ | ------- | ------------------------------------------------- |
| Add metadata field to PracticeSession                        | ✅ Done | `modules/core/schemas/practice-session.schema.ts` |
| Add `listening_exercise_id` to MistakeClassificationSnapshot | ✅ Done | `modules/mistakes/schemas/user-mistake.schema.ts` |
| Add `source_mistake_id` to PracticeAttempt                   | ✅ Done | `modules/core/schemas/practice-attempt.schema.ts` |

### ✅ Phase 3: Remedial Practice Module

| Task                                  | Status  | Files                                           |
| ------------------------------------- | ------- | ----------------------------------------------- |
| Create RemedialModule                 | ✅ Done | `modules/remedial/remedial.module.ts`           |
| Create RemedialService                | ✅ Done | `modules/remedial/services/remedial.service.ts` |
| Create RemedialController             | ✅ Done | `modules/remedial/remedial.controller.ts`       |
| Create DTOs                           | ✅ Done | `modules/remedial/dto/*.ts`                     |
| Implement priority question selection | ✅ Done | In RemedialService                              |
| Implement server-side grading         | ✅ Done | In RemedialService                              |
| Import RemedialModule                 | ✅ Done | `practice-service.module.ts`                    |

### ✅ Phase 4: Topic Resolution

| Task                                               | Status  | Files                                          |
| -------------------------------------------------- | ------- | ---------------------------------------------- |
| Import GrammarKnowledge in MistakeService          | ✅ Done | `modules/mistakes/services/mistake.service.ts` |
| Add GrammarKnowledge to MistakesModule             | ✅ Done | `modules/mistakes/mistakes.module.ts`          |
| Add `resolveTopicName()` method                    | ✅ Done | `modules/mistakes/services/mistake.service.ts` |
| Update recordBatchMistakes to use topic resolution | ✅ Done | `modules/mistakes/services/mistake.service.ts` |
| Add taxonomy fields to mistake input               | ✅ Done | `modules/mistakes/services/mistake.service.ts` |

### ✅ Phase 5: Attempt → Mistake Integration

| Task                                            | Status  | Files                                             |
| ----------------------------------------------- | ------- | ------------------------------------------------- |
| Add `source_mistake_id` to PracticeAttempt      | ✅ Done | `modules/core/schemas/practice-attempt.schema.ts` |
| Update RemedialService to set source_mistake_id | ✅ Done | `modules/remedial/services/remedial.service.ts`   |

---

## New API Endpoints

### Remedial Practice

| Method | Endpoint                             | Purpose                             |
| ------ | ------------------------------------ | ----------------------------------- |
| POST   | `/practice/remedial/start`           | Start remedial from mistakes        |
| POST   | `/practice/remedial/start-by-target` | Start remedial from target          |
| POST   | `/practice/remedial/submit`          | Submit answer (server-side grading) |
| GET    | `/practice/remedial/session/:id`     | Get session details                 |

### Mistake Review

| Method | Endpoint                                       | Purpose                | Security               |
| ------ | ---------------------------------------------- | ---------------------- | ---------------------- |
| POST   | `/practice/mistakes/:id/submit-review/:userId` | Submit review (secure) | ✅ Server-side grading |
| POST   | `/practice/mistakes/:id/review/:userId`        | Review mistake         | ⚠️ Deprecated          |

---

## Schema Changes

### PracticeSession.metadata

```typescript
{
  source_type?: string;      // COURSE_LESSON_QUIZ, etc.
  source_id?: string;
  source_title?: string;
  mistake_ids?: string[];    // Mistakes for this session
  targets?: Array<{...}>;   // Target summary
}
```

### PracticeAttempt.source_mistake_id

```typescript
// Link to UserMistake for remedial tracking
source_mistake_id?: string;
```

### MistakeClassificationSnapshot.listening_exercise_id

```typescript
// Added for LISTENING domain tracking
listening_exercise_id?: string;
```

---

## Security Improvements

1. **Server-side Grading**: `submitMistakeReview()` và `RemedialService.submitAnswer()` tự chấm điểm từ `PracticeItem.question_data.correct_answer`
2. **No correct_answer in client response**: Questions formatted với `formatQuestionForClient()` KHÔNG bao gồm `correct_answer`
3. **Session ownership validation**: Kiểm tra `user_id` trước khi xử lý

---

## Question Selection Strategy

```typescript
// Priority 1: exact match
{
  domain, exercise_type, grammar / context;
}

// Priority 2: same domain + CEFR
{
  domain, cefr_level;
}

// Priority 3: same domain only
{
  domain;
}

// Exclude: recent attempts (7 days)
```

---

## Files Structure

```
practice-service/
├── src/
│   ├── modules/
│   │   ├── remedial/                    ✅ NEW
│   │   │   ├── dto/
│   │   │   │   ├── index.ts
│   │   │   │   ├── start-remedial.dto.ts
│   │   │   │   └── submit-remedial-answer.dto.ts
│   │   │   ├── services/
│   │   │   │   └── remedial.service.ts
│   │   │   ├── remedial.controller.ts
│   │   │   └── remedial.module.ts
│   │   ├── mistakes/
│   │   │   ├── mistakes.module.ts       (MODIFIED)
│   │   │   └── services/
│   │   │       └── mistake.service.ts  (MODIFIED)
│   │   └── core/
│   │       └── schemas/
│   │           ├── practice-session.schema.ts   (MODIFIED)
│   │           └── practice-attempt.schema.ts   (MODIFIED)
│   ├── practice-service.module.ts        (MODIFIED)
│   └── practice-service.controller.ts    (MODIFIED)
```

---

## NOT MODIFIED (DO NOT TOUCH)

- ❌ course-service
- ❌ user-service
- ❌ notification-service
- ❌ All other services in practice-service (reading, listening, speaking, writing, pronunciation, etc.)

---

## Next Steps (Optional)

1. **Generic Questions API**: `GET /practice/questions` với filters
2. **Improve PracticeContext.domains validation**: Remove VOCABULARY
3. **Remove deprecated reviewMistake()**: Sau khi frontend migrate sang submitMistakeReview
4. **Add tests**: Unit tests cho RemedialService và MistakeService
5. **Migration script**: Cập nhật existing data với classification_snapshot

---

## Status: ✅ PHASE 1-6 COMPLETE
