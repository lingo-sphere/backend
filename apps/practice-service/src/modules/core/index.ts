/**
 * @file index.ts
 * =============================================================================
 * EXPORTS - CORE MODULE
 * =============================================================================
 *
 * ENGLISH:
 *   Export core module components.
 *
 * VIETNAMESE:
 *   Export các thành phần của core module.
 *
 * MIGRATION:
 *   - PracticeQuestion ĐÃ ĐƯỢC THAY THẾ bởi PracticeItem
 *   - ReadingQuestion ĐÃ ĐƯỢC THAY THẾ bởi PracticeItem
 *   - DailyJournal ĐÃ ĐƯỢC XÓA
 *
 * NEW FEATURES:
 *   - UserPracticeProfileService: Skills tracking (5 kĩ năng) & recommendations
 *   - DatabaseSyncService: Auto-sync MongoDB indexes on startup
 *
 * =============================================================================
 */

export * from './core.module';

// Schemas
export * from './schemas/practice-item.schema';  // UNIFIED - thay thế PracticeQuestion + ReadingQuestion
export * from './schemas/practice-session.schema';
export * from './schemas/practice-attempt.schema';
export * from './schemas/reading-passage.schema';
export * from './schemas/reading-attempt.schema';

// Exercise schemas
export * from './schemas/listening-exercise.schema';
export * from './schemas/listening-attempt.schema';
export * from './schemas/speaking-exercise.schema';
export * from './schemas/speaking-attempt.schema';
export * from './schemas/writing-exercise.schema';
export * from './schemas/writing-submission.schema';

// User Practice Profile (Skills Tracking)
export * from './schemas/user-practice-profile.schema';

// Services
export * from './services/listening-practice.service';
export * from './services/listening-session.service';  // Listening Session (Part 1, 6 câu)
export * from './services/speaking-practice.service';
export * from './services/writing-practice.service';
export * from './services/user-practice-profile.service';  // Skills tracking & recommendations

// NOTE: reading-practice.service, DatabaseSyncService exported via core.module exports
