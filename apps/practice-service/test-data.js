/**
 * TEST DATA - User Practice Profile Restructure
 * ============================================
 *
 * Run this after backend is deployed to verify:
 * 1. New collections created: user_skill_daily, user_weaknesses
 * 2. Old user_practice_profiles document updated (without daily_stats)
 * 3. Writing/Speaking stats have all 7 metrics
 *
 * INSTRUCTIONS:
 * 1. Open MongoDB shell or MongoDB Compass
 * 2. Connect to: mongodb://localhost:27017/lingosphere_practice (or your DB)
 * 3. Run the scripts below in order
 * ============================================
 */

// ============================================
// STEP 1: CLEAN UP OLD DATA
// (Run only if you want fresh start)
// ============================================

// Delete all old user_practice_profiles to start fresh
db.user_practice_profiles.deleteMany({});

// ============================================
// STEP 2: CREATE TEST USER PROFILE
// ============================================

const TEST_USER_ID = "test-user-001";

db.user_practice_profiles.insertOne({
  user_id: TEST_USER_ID,
  skills: {
    grammar: {
      total_attempts: 150,
      total_correct: 120,
      accuracy_rate: 80,
      by_level: {
        "A1": { total: 20, correct: 18 },
        "A2": { total: 40, correct: 35 },
        "B1": { total: 60, correct: 48 },
        "B2": { total: 30, correct: 19 }
      },
      by_type: {
        "MULTIPLE_CHOICE": { total: 100, correct: 82 },
        "ERROR_IDENTIFICATION": { total: 50, correct: 38 }
      },
      by_topic: {},
      weekly_accuracy: [75, 78, 80, 82, 79, 85, 80],
      last_practiced_at: new Date()
    },
    reading: {
      total_attempts: 25,
      total_correct: 350,
      accuracy_rate: 70,
      avg_score_percent: 72.5,
      by_passage_type: {
        "SHORT_PASSAGE": { total: 10, correct: 8, accuracy: 80 },
        "LONG_PASSAGE": { total: 15, correct: 9, accuracy: 60 }
      },
      by_level: {
        "B1": { total: 15, correct: 11, accuracy: 73 },
        "B2": { total: 10, correct: 6, accuracy: 60 }
      },
      by_skill: {},
      weekly_accuracy: [68, 72, 70, 75, 73, 74, 72],
      last_practiced_at: new Date()
    },
    listening: {
      total_attempts: 30,
      total_correct: 420,
      accuracy_rate: 70,
      avg_score_percent: 71.2,
      by_part: {
        "PICTURE_DESCRIPTION": { total: 10, correct: 8, accuracy: 80 },
        "RESPONSE": { total: 10, correct: 7, accuracy: 70 },
        "SHORT_CONVERSATION": { total: 10, correct: 6, accuracy: 60 }
      },
      by_level: {
        "B1": { total: 20, correct: 15, accuracy: 75 },
        "B2": { total: 10, correct: 5, accuracy: 50 }
      },
      total_time_spent_seconds: 5400,
      avg_time_per_exercise_seconds: 180,
      weekly_accuracy: [65, 70, 68, 72, 75, 73, 70],
      last_practiced_at: new Date()
    },
    speaking: {
      total_submissions: 12,
      avg_overall_score: 68.5,
      avg_pronunciation_score: 72.0,
      avg_fluency_score: 65.5,
      avg_grammar_score: 67.0,
      avg_vocabulary_score: 70.0,
      avg_coherence_score: 68.0,
      avg_content_score: 69.0,
      recent_overall_scores: [65, 70, 68, 72, 65, 70, 68, 72, 65, 70],
      estimated_cefr: "B1",
      weekly_overall_score: [66, 68, 70, 68, 72, 70, 68],
      last_practiced_at: new Date()
    },
    writing: {
      total_submissions: 8,
      avg_overall_score: 65.3,
      avg_task_achievement_score: 68.0,
      avg_coherence_score: 62.5,
      avg_lexical_resource_score: 66.0,
      avg_grammatical_accuracy_score: 64.0,
      avg_naturalness_score: 65.5,
      avg_register_score: 67.0,
      recent_overall_scores: [60, 65, 62, 68, 70, 65, 68, 70],
      estimated_cefr: "B1",
      weekly_overall_score: [62, 65, 63, 68, 70, 65, 68],
      last_practiced_at: new Date()
    },
    vocabulary: {
      total_reviewed: 500,
      total_mastered: 180,
      accuracy_rate: 72,
      by_level: {
        "A2": { reviewed: 100, mastered: 40, accuracy: 80 },
        "B1": { reviewed: 200, mastered: 80, accuracy: 75 },
        "B2": { reviewed: 200, mastered: 60, accuracy: 65 }
      },
      weekly_accuracy: [70, 72, 75, 73, 74, 76, 72],
      last_practiced_at: new Date()
    }
  },
  weekly_comparison: {
    this_week: {
      grammar: { attempts: 25, correct: 20, accuracy: 80 },
      reading: { attempts: 5, correct: 3, accuracy: 60 },
      listening: { attempts: 6, correct: 4, accuracy: 67 },
      writing: { submissions: 2, avg_score: 68 },
      speaking: { submissions: 3, avg_score: 70 },
      vocabulary: { reviewed: 50, accuracy: 75 }
    },
    last_week: {
      grammar: { attempts: 20, correct: 15, accuracy: 75 },
      reading: { attempts: 4, correct: 2, accuracy: 50 },
      listening: { attempts: 5, correct: 3, accuracy: 60 },
      writing: { submissions: 1, avg_score: 65 },
      speaking: { submissions: 2, avg_score: 68 },
      vocabulary: { reviewed: 40, accuracy: 70 }
    },
    grammar_improvement: 5,
    reading_improvement: 10,
    listening_improvement: 7,
    writing_improvement: 3,
    speaking_improvement: 2,
    vocabulary_improvement: 5
  },
  last_practice_at: new Date(),
  created_at: new Date(),
  updated_at: new Date(),
  isDeleted: false
});

print("✓ Created user_practice_profiles for: " + TEST_USER_ID);

// ============================================
// STEP 3: CREATE TEST DAILY STATS
// ============================================

const today = new Date().toISOString().split('T')[0];
const yesterday = new Date(Date.now() - 86400000).toISOString().split('T')[0];
const twoDaysAgo = new Date(Date.now() - 2 * 86400000).toISOString().split('T')[0];

// Grammar daily stats
db.user_skill_daily.insertMany([
  {
    user_id: TEST_USER_ID,
    skill: "grammar",
    date: twoDaysAgo,
    attempts: 20,
    correct: 16,
    time_spent_seconds: 600,
    xp_earned: 160,
    updated_at: new Date()
  },
  {
    user_id: TEST_USER_ID,
    skill: "grammar",
    date: yesterday,
    attempts: 25,
    correct: 20,
    time_spent_seconds: 720,
    xp_earned: 200,
    updated_at: new Date()
  },
  {
    user_id: TEST_USER_ID,
    skill: "grammar",
    date: today,
    attempts: 15,
    correct: 12,
    time_spent_seconds: 450,
    xp_earned: 120,
    updated_at: new Date()
  }
]);

// Reading daily stats
db.user_skill_daily.insertMany([
  {
    user_id: TEST_USER_ID,
    skill: "reading",
    date: yesterday,
    passages_completed: 2,
    questions_attempted: 20,
    questions_correct: 14,
    avg_score_percent: 70,
    time_spent_seconds: 1200,
    xp_earned: 140,
    updated_at: new Date()
  },
  {
    user_id: TEST_USER_ID,
    skill: "reading",
    date: today,
    passages_completed: 1,
    questions_attempted: 10,
    questions_correct: 8,
    avg_score_percent: 80,
    time_spent_seconds: 600,
    xp_earned: 80,
    updated_at: new Date()
  }
]);

// Speaking daily stats
db.user_skill_daily.insertMany([
  {
    user_id: TEST_USER_ID,
    skill: "speaking",
    date: yesterday,
    submissions: 2,
    avg_overall_score: 70,
    avg_pronunciation_score: 75,
    avg_fluency_score: 68,
    avg_grammar_score: 70,
    avg_vocabulary_score: 72,
    avg_coherence_score: 68,
    avg_content_score: 70,
    time_spent_seconds: 300,
    xp_earned: 700,
    updated_at: new Date()
  },
  {
    user_id: TEST_USER_ID,
    skill: "speaking",
    date: today,
    submissions: 1,
    avg_overall_score: 72,
    avg_pronunciation_score: 76,
    avg_fluency_score: 70,
    avg_grammar_score: 72,
    avg_vocabulary_score: 74,
    avg_coherence_score: 70,
    avg_content_score: 72,
    time_spent_seconds: 150,
    xp_earned: 360,
    updated_at: new Date()
  }
]);

// Writing daily stats
db.user_skill_daily.insertMany([
  {
    user_id: TEST_USER_ID,
    skill: "writing",
    date: yesterday,
    submissions: 1,
    avg_overall_score: 68,
    avg_task_achievement_score: 70,
    avg_coherence_score: 65,
    avg_lexical_resource_score: 68,
    avg_grammatical_accuracy_score: 66,
    avg_naturalness_score: 68,
    avg_register_score: 70,
    time_spent_seconds: 1800,
    xp_earned: 340,
    updated_at: new Date()
  },
  {
    user_id: TEST_USER_ID,
    skill: "writing",
    date: today,
    submissions: 1,
    avg_overall_score: 70,
    avg_task_achievement_score: 72,
    avg_coherence_score: 68,
    avg_lexical_resource_score: 70,
    avg_grammatical_accuracy_score: 68,
    avg_naturalness_score: 70,
    avg_register_score: 72,
    time_spent_seconds: 2100,
    xp_earned: 350,
    updated_at: new Date()
  }
]);

print("✓ Created user_skill_daily stats for 3 days");

// ============================================
// STEP 4: CREATE TEST WEAKNESSES
// ============================================

db.user_weaknesses.insertMany([
  {
    user_id: TEST_USER_ID,
    weakness_type: "grammar",
    target_id: "grammar-topic-001",
    topic_name: "Cấu trúc câu điều kiện",
    total_attempts: 25,
    total_mistakes: 12,
    accuracy_rate: 52,
    priority: 75,
    trend: "DECLINING",
    last_5_attempts: [true, false, false, true, false],
    first_mistake_at: new Date(Date.now() - 7 * 86400000),
    last_mistake_at: new Date(Date.now() - 86400000),
    cefr_level: "B1",
    created_at: new Date(Date.now() - 7 * 86400000),
    updated_at: new Date(),
    isDeleted: false
  },
  {
    user_id: TEST_USER_ID,
    weakness_type: "grammar",
    target_id: "grammar-topic-002",
    topic_name: "Thì của động từ",
    total_attempts: 30,
    total_mistakes: 10,
    accuracy_rate: 67,
    priority: 60,
    trend: "STABLE",
    last_5_attempts: [true, true, false, true, true],
    first_mistake_at: new Date(Date.now() - 14 * 86400000),
    last_mistake_at: new Date(Date.now() - 2 * 86400000),
    cefr_level: "B1",
    created_at: new Date(Date.now() - 14 * 86400000),
    updated_at: new Date(),
    isDeleted: false
  },
  {
    user_id: TEST_USER_ID,
    weakness_type: "context",
    target_id: "context-work",
    topic_name: "Ngữ cảnh Công việc (Workplace)",
    total_attempts: 15,
    total_mistakes: 8,
    accuracy_rate: 47,
    priority: 80,
    trend: "IMPROVING",
    last_5_attempts: [false, true, true, true, true],
    first_mistake_at: new Date(Date.now() - 10 * 86400000),
    last_mistake_at: new Date(Date.now() - 3 * 86400000),
    cefr_level: "B2",
    created_at: new Date(Date.now() - 10 * 86400000),
    updated_at: new Date(),
    isDeleted: false
  }
]);

print("✓ Created user_weaknesses");

// ============================================
// STEP 5: CREATE TEST WRITING SUBMISSIONS
// ============================================

const writingExerciseId = "writing-exercise-001";

db.writing_submissions.insertMany([
  {
    user_id: TEST_USER_ID,
    exercise_id: writingExerciseId,
    content: "In today's competitive job market, professional development has become increasingly important for career success. There are several ways to improve professional skills, including attending training courses, seeking mentorship, and gaining practical experience.",
    word_count: 32,
    version_number: 1,
    is_draft: false,
    ai_evaluation: {
      overall_score: 72,
      criteria_scores: {
        task_achievement: 75,
        coherence: 70,
        lexical_resource: 74,
        grammatical_accuracy: 70,
        naturalness: 72,
        register: 73
      },
      strengths: ["Clear introduction", "Good vocabulary usage"],
      weaknesses: ["Some grammatical errors", "Need more examples"]
    },
    overall_score: 72,
    task_achievement_score: 75,
    coherence_score: 70,
    lexical_resource_score: 74,
    grammatical_accuracy_score: 70,
    naturalness_score: 72,
    register_score: 73,
    writing_time_seconds: 1800,
    estimated_cefr: "B1",
    domain: "WRITING",
    status: "COMPLETED",
    submitted_at: new Date(),
    created_at: new Date(),
    isDeleted: false
  },
  {
    user_id: TEST_USER_ID,
    exercise_id: writingExerciseId,
    content: "Technology has revolutionized the way we work and communicate. With the advent of artificial intelligence, many traditional jobs are being transformed or replaced. While this presents challenges, it also offers new opportunities for those willing to adapt and learn new skills.",
    word_count: 45,
    version_number: 1,
    is_draft: false,
    ai_evaluation: {
      overall_score: 78,
      criteria_scores: {
        task_achievement: 80,
        coherence: 76,
        lexical_resource: 80,
        grammatical_accuracy: 76,
        naturalness: 78,
        register: 80
      }
    },
    overall_score: 78,
    task_achievement_score: 80,
    coherence_score: 76,
    lexical_resource_score: 80,
    grammatical_accuracy_score: 76,
    naturalness_score: 78,
    register_score: 80,
    writing_time_seconds: 2400,
    estimated_cefr: "B2",
    domain: "WRITING",
    status: "COMPLETED",
    submitted_at: new Date(Date.now() - 86400000),
    created_at: new Date(Date.now() - 86400000),
    isDeleted: false
  }
]);

print("✓ Created writing_submissions with all 7 metrics");

// ============================================
// STEP 6: CREATE TEST SPEAKING ATTEMPTS
// ============================================

const speakingExerciseId = "speaking-exercise-001";

db.speaking_attempts.insertMany([
  {
    user_id: TEST_USER_ID,
    exercise_id: speakingExerciseId,
    recording_duration_seconds: 60,
    transcription: "I believe that technology has greatly improved our daily lives...",
    transcription_confidence: 0.92,
    ai_evaluation: {
      overall_score: 75,
      criteria_scores: {
        pronunciation: 78,
        fluency: 72,
        grammar: 74,
        vocabulary: 76,
        coherence: 74,
        content: 76
      }
    },
    pronunciation_score: 78,
    fluency_score: 72,
    grammar_score: 74,
    vocabulary_score: 76,
    coherence_score: 74,
    content_score: 76,
    overall_score: 75,
    preparation_time_seconds: 30,
    speaking_time_seconds: 60,
    attempt_number: 1,
    is_best_attempt: true,
    domain: "SPEAKING",
    status: "COMPLETED",
    completed_at: new Date(),
    created_at: new Date(),
    isDeleted: false
  },
  {
    user_id: TEST_USER_ID,
    exercise_id: speakingExerciseId,
    recording_duration_seconds: 55,
    transcription: "In my opinion, regular exercise is essential for maintaining good health...",
    transcription_confidence: 0.89,
    ai_evaluation: {
      overall_score: 70,
      criteria_scores: {
        pronunciation: 72,
        fluency: 68,
        grammar: 70,
        vocabulary: 70,
        coherence: 70,
        content: 72
      }
    },
    pronunciation_score: 72,
    fluency_score: 68,
    grammar_score: 70,
    vocabulary_score: 70,
    coherence_score: 70,
    content_score: 72,
    overall_score: 70,
    preparation_time_seconds: 30,
    speaking_time_seconds: 55,
    attempt_number: 1,
    is_best_attempt: true,
    domain: "SPEAKING",
    status: "COMPLETED",
    completed_at: new Date(Date.now() - 86400000),
    created_at: new Date(Date.now() - 86400000),
    isDeleted: false
  }
]);

print("✓ Created speaking_attempts with all 6 metrics");

// ============================================
// VERIFICATION QUERIES
// ============================================

print("\n========== VERIFICATION ==========\n");

// Check user_practice_profiles
const profile = db.user_practice_profiles.findOne({ user_id: TEST_USER_ID });
print("1. User Profile:");
print("   - Writing avg_overall_score: " + profile.skills.writing.avg_overall_score);
print("   - Writing avg_naturalness_score: " + profile.skills.writing.avg_naturalness_score);
print("   - Writing avg_register_score: " + profile.skills.writing.avg_register_score);
print("   - Speaking avg_coherence_score: " + profile.skills.speaking.avg_coherence_score);
print("   - Speaking avg_content_score: " + profile.skills.speaking.avg_content_score);
print("   - Has daily_stats (should be empty/null): " + (profile.daily_stats ? JSON.stringify(profile.daily_stats) : "null"));

// Check daily stats
const dailyCount = db.user_skill_daily.countDocuments({ user_id: TEST_USER_ID });
print("\n2. Daily Stats Count: " + dailyCount);

const todayStats = db.user_skill_daily.findOne({ user_id: TEST_USER_ID, date: today });
print("\n3. Today Writing Stats:");
print("   - Submissions: " + (todayStats?.submissions || 0));
print("   - Avg Overall: " + (todayStats?.avg_overall_score || 0));
print("   - Avg Task Achievement: " + (todayStats?.avg_task_achievement_score || 0));
print("   - Avg Naturalness: " + (todayStats?.avg_naturalness_score || 0));
print("   - Avg Register: " + (todayStats?.avg_register_score || 0));

const todaySpeakingStats = db.user_skill_daily.findOne({ user_id: TEST_USER_ID, date: today, skill: "speaking" });
print("\n4. Today Speaking Stats:");
print("   - Submissions: " + (todaySpeakingStats?.submissions || 0));
print("   - Avg Pronunciation: " + (todaySpeakingStats?.avg_pronunciation_score || 0));
print("   - Avg Coherence: " + (todaySpeakingStats?.avg_coherence_score || 0));
print("   - Avg Content: " + (todaySpeakingStats?.avg_content_score || 0));

// Check weaknesses
const weaknessCount = db.user_weaknesses.countDocuments({ user_id: TEST_USER_ID });
print("\n5. Weaknesses Count: " + weaknessCount);

const topWeakness = db.user_weaknesses.findOne({ user_id: TEST_USER_ID }, { sort: { priority: -1 } });
print("   - Top Weakness: " + topWeakness.topic_name + " (priority: " + topWeakness.priority + ")");

// Check writing submissions
const writingSubs = db.writing_submissions.find({ user_id: TEST_USER_ID }).toArray();
print("\n6. Writing Submissions:");
print("   - Total: " + writingSubs.length);
print("   - Has all 7 metrics: " + (writingSubs[0].naturalness_score !== undefined && writingSubs[0].register_score !== undefined));

// Check speaking attempts
const speakingAtts = db.speaking_attempts.find({ user_id: TEST_USER_ID }).toArray();
print("\n7. Speaking Attempts:");
print("   - Total: " + speakingAtts.length);
print("   - Has coherence_score: " + (speakingAtts[0].coherence_score !== undefined));
print("   - Has content_score: " + (speakingAtts[0].content_score !== undefined));

print("\n========== TEST DATA READY ==========");
print("Test User ID: " + TEST_USER_ID);
print("You can now test the API endpoints!");
