/**
 * TEST DATA - Writing Recommendations
 * ============================================
 *
 * Run this after backend is deployed to verify the recommendation system.
 *
 * INSTRUCTIONS:
 * 1. Open MongoDB shell or MongoDB Compass
 * 2. Connect to: mongodb://localhost:27017/lingosphere_practice
 * 3. Run the scripts below in order
 * ============================================
 */

const TEST_USER_ID = "test-user-001";

// ============================================
// STEP 1: CREATE WRITING EXERCISES
// ============================================

const writingExercises = [
  {
    _id: "writing-ex-001",
    title: "Writing a Formal Email to Your Manager",
    title_vi: "Viết Email Trang Trọng Gửi Quản Lý",
    exercise_type: "WRITE_EMAIL",
    context_id: "workplace",
    cefr_level: "B1",
    difficulty_level: "MEDIUM",
    prompt_text: "Write an email to your manager requesting a day off for a personal matter.",
    min_words: 50,
    max_words: 100,
    status: "PUBLISHED",
    created_at: new Date(),
    isDeleted: false
  },
  {
    _id: "writing-ex-002",
    title: "Expressing Your Opinion on Technology",
    title_vi: "Trình Bày Ý Kiến Về Công Nghệ",
    exercise_type: "EXPRESS_OPINION",
    context_id: "technology",
    cefr_level: "B2",
    difficulty_level: "HARD",
    prompt_text: "Do you think technology has improved our lives? Give reasons and examples.",
    min_words: 120,
    max_words: 180,
    status: "PUBLISHED",
    created_at: new Date(),
    isDeleted: false
  },
  {
    _id: "writing-ex-003",
    title: "Describing a Memorable Trip",
    title_vi: "Mô Tả Một Chuyến Đi Đáng Nhớ",
    exercise_type: "DESCRIBE_PICTURE",
    context_id: "travel",
    cefr_level: "B1",
    difficulty_level: "MEDIUM",
    prompt_text: "Describe a memorable trip you have taken. Include details about the place, activities, and why it was memorable.",
    min_words: 80,
    max_words: 150,
    status: "PUBLISHED",
    created_at: new Date(),
    isDeleted: false
  },
  {
    _id: "writing-ex-004",
    title: "Problem-Solution Essay: Environmental Issues",
    title_vi: "Bài Luận Giải Pháp: Vấn Đề Môi Trường",
    exercise_type: "PARAGRAPH_WRITING",
    context_id: "environment",
    cefr_level: "B2",
    difficulty_level: "HARD",
    prompt_text: "What are the major environmental problems and suggest solutions?",
    min_words: 150,
    max_words: 200,
    status: "PUBLISHED",
    created_at: new Date(),
    isDeleted: false
  },
  {
    _id: "writing-ex-005",
    title: "Guided Writing: Daily Routine",
    title_vi: "Viết Theo Hướng Dẫn: Thói Quen Hàng Ngày",
    exercise_type: "GUIDED_WRITING",
    context_id: "daily-life",
    cefr_level: "A2",
    difficulty_level: "EASY",
    prompt_text: "Describe your daily routine. What do you do from morning to night?",
    min_words: 40,
    max_words: 80,
    status: "PUBLISHED",
    created_at: new Date(),
    isDeleted: false
  },
  {
    _id: "writing-ex-006",
    title: "Hotel Review: Weekend Stay",
    title_vi: "Đánh Giá Khách Sạn: Cuối Tuần",
    exercise_type: "WRITE_REVIEW",
    context_id: "travel",
    cefr_level: "B1",
    difficulty_level: "MEDIUM",
    prompt_text: "Write a review of a hotel you stayed at. Include comments on service, cleanliness, and value for money.",
    min_words: 60,
    max_words: 100,
    status: "PUBLISHED",
    created_at: new Date(),
    isDeleted: false
  },
  {
    _id: "writing-ex-007",
    title: "Formal Letter: Job Application",
    title_vi: "Thư Xin Việc",
    exercise_type: "WRITE_EMAIL",
    context_id: "workplace",
    cefr_level: "B2",
    difficulty_level: "HARD",
    prompt_text: "Write a formal letter applying for a marketing position. Include your qualifications and experience.",
    min_words: 120,
    max_words: 180,
    status: "PUBLISHED",
    created_at: new Date(),
    isDeleted: false
  },
  {
    _id: "writing-ex-008",
    title: "Summarizing: Global Warming Article",
    title_vi: "Tóm Tắt: Bài Viết Về Hiện Tượng Nóng Lên Toàn Cầu",
    exercise_type: "SUMMARIZE_TEXT",
    context_id: "environment",
    cefr_level: "B1",
    difficulty_level: "MEDIUM",
    prompt_text: "Summarize the main points of an article about global warming in 50-70 words.",
    min_words: 50,
    max_words: 70,
    status: "PUBLISHED",
    created_at: new Date(),
    isDeleted: false
  }
];

db.writing_exercises.deleteMany({});
db.writing_exercises.insertMany(writingExercises);
print("✓ Created " + writingExercises.length + " writing exercises");

// ============================================
// STEP 2: CREATE WRITING SUBMISSIONS (User History)
// ============================================

const today = new Date();
const yesterday = new Date(Date.now() - 86400000);
const twoDaysAgo = new Date(Date.now() - 2 * 86400000);
const weekAgo = new Date(Date.now() - 7 * 86400000);

const writingSubmissions = [
  // Workplace context - User is WEAK (avg ~55)
  {
    user_id: TEST_USER_ID,
    exercise_id: "writing-ex-001",
    exercise_type: "WRITE_EMAIL",
    context_id: "workplace",
    content: "Dear Sir, I am writing to request a day off work next Monday. I have an important appointment that I cannot reschedule. I will make sure all my tasks are completed before I leave. Thank you for your understanding. Best regards, John",
    word_count: 48,
    overall_score: 58,
    task_achievement_score: 62,
    coherence_score: 52,
    lexical_resource_score: 60,
    grammatical_accuracy_score: 55,
    naturalness_score: 50,
    register_score: 58,
    status: "COMPLETED",
    created_at: today,
    isDeleted: false
  },
  {
    user_id: TEST_USER_ID,
    exercise_id: "writing-ex-007",
    exercise_type: "WRITE_EMAIL",
    context_id: "workplace",
    content: "To Whom It May Concern, I am applying for the marketing position advertised on your website. I have three years of experience in digital marketing. I am confident that I am suitable for this role. Please consider my application. Sincerely, Jane",
    word_count: 52,
    overall_score: 52,
    task_achievement_score: 55,
    coherence_score: 48,
    lexical_resource_score: 55,
    grammatical_accuracy_score: 50,
    naturalness_score: 48,
    register_score: 55,
    status: "COMPLETED",
    created_at: weekAgo,
    isDeleted: false
  },

  // Technology context - User is MODERATE (avg ~68)
  {
    user_id: TEST_USER_ID,
    exercise_id: "writing-ex-002",
    exercise_type: "EXPRESS_OPINION",
    context_id: "technology",
    content: "In my opinion, technology has greatly improved our lives in many ways. First, it has made communication faster and easier. We can now talk to people around the world instantly. Second, technology has improved healthcare, helping doctors diagnose diseases earlier. However, there are also some downsides, such as privacy concerns and job displacement. Overall, I believe the benefits outweigh the drawbacks.",
    word_count: 85,
    overall_score: 70,
    task_achievement_score: 72,
    coherence_score: 68,
    lexical_resource_score: 70,
    grammatical_accuracy_score: 68,
    naturalness_score: 70,
    register_score: 72,
    status: "COMPLETED",
    created_at: yesterday,
    isDeleted: false
  },

  // Daily life context - User is GOOD (avg ~78)
  {
    user_id: TEST_USER_ID,
    exercise_id: "writing-ex-005",
    exercise_type: "GUIDED_WRITING",
    context_id: "daily-life",
    content: "My daily routine starts at 6 AM when my alarm goes off. I usually have breakfast at 7 and leave for work at 8. I work from 9 to 5, then come home and cook dinner. In the evening, I like to read books or watch movies. I go to bed at 10 PM. This routine helps me stay organized and productive.",
    word_count: 72,
    overall_score: 80,
    task_achievement_score: 82,
    coherence_score: 78,
    lexical_resource_score: 80,
    grammatical_accuracy_score: 82,
    naturalness_score: 78,
    register_score: 80,
    status: "COMPLETED",
    created_at: twoDaysAgo,
    isDeleted: false
  },

  // Environment context - User is WEAKEST (avg ~48)
  {
    user_id: TEST_USER_ID,
    exercise_id: "writing-ex-004",
    exercise_type: "PARAGRAPH_WRITING",
    context_id: "environment",
    content: "There are many environmental problems today. One big problem is pollution. Cars and factories make the air dirty. Another problem is deforestation. People cut down too many trees. I think we should use less plastic and recycle more. Also, governments should make laws to protect the environment.",
    word_count: 65,
    overall_score: 50,
    task_achievement_score: 52,
    coherence_score: 45,
    lexical_resource_score: 50,
    grammatical_accuracy_score: 48,
    naturalness_score: 48,
    register_score: 52,
    status: "COMPLETED",
    created_at: weekAgo,
    isDeleted: false
  },
  {
    user_id: TEST_USER_ID,
    exercise_id: "writing-ex-008",
    exercise_type: "SUMMARIZE_TEXT",
    context_id: "environment",
    content: "Global warming is caused by greenhouse gases. These gases trap heat in the atmosphere. This leads to rising temperatures and melting ice caps. The article suggests that reducing carbon emissions is crucial to solving this problem.",
    word_count: 42,
    overall_score: 46,
    task_achievement_score: 48,
    coherence_score: 42,
    lexical_resource_score: 48,
    grammatical_accuracy_score: 45,
    naturalness_score: 45,
    register_score: 48,
    status: "COMPLETED",
    created_at: today,
    isDeleted: false
  }
];

db.writing_submissions.deleteMany({ user_id: TEST_USER_ID });
db.writing_submissions.insertMany(writingSubmissions);
print("✓ Created " + writingSubmissions.length + " writing submissions for user");

// ============================================
// STEP 3: VERIFICATION
// ============================================

print("\n========== VERIFICATION ==========\n");

// Check exercises
const exerciseCount = db.writing_exercises.countDocuments({ status: 'PUBLISHED' });
print("1. Writing Exercises: " + exerciseCount);

// Check submissions
const submissionCount = db.writing_submissions.countDocuments({ user_id: TEST_USER_ID });
print("\n2. User Submissions: " + submissionCount);

// Calculate avg scores by context
const ctxAgg = db.writing_submissions.aggregate([
  { $match: { user_id: TEST_USER_ID } },
  { $group: {
    _id: "$context_id",
    avg_score: { $avg: "$overall_score" },
    coherence_avg: { $avg: "$coherence_score" }
  }}
]).toArray();
print("\n3. Context Performance:");
ctxAgg.forEach(ctx => {
  print("   - " + ctx._id + ": avg=" + ctx.avg_score.toFixed(1) + ", coherence=" + ctx.coherence_avg.toFixed(1));
});

// Calculate weakest skill
const skillAgg = [
  { label: "task_achievement", avg: db.writing_submissions.aggregate([{ $match: { user_id: TEST_USER_ID }}, { $group: { _id: null, avg: { $avg: "$task_achievement_score" }}}]).toArray()[0]?.avg || 0 },
  { label: "coherence", avg: db.writing_submissions.aggregate([{ $match: { user_id: TEST_USER_ID }}, { $group: { _id: null, avg: { $avg: "$coherence_score" }}}]).toArray()[0]?.avg || 0 },
  { label: "lexical_resource", avg: db.writing_submissions.aggregate([{ $match: { user_id: TEST_USER_ID }}, { $group: { _id: null, avg: { $avg: "$lexical_resource_score" }}}]).toArray()[0]?.avg || 0 },
  { label: "grammatical_accuracy", avg: db.writing_submissions.aggregate([{ $match: { user_id: TEST_USER_ID }}, { $group: { _id: null, avg: { $avg: "$grammatical_accuracy_score" }}}]).toArray()[0]?.avg || 0 },
  { label: "naturalness", avg: db.writing_submissions.aggregate([{ $match: { user_id: TEST_USER_ID }}, { $group: { _id: null, avg: { $avg: "$naturalness_score" }}}]).toArray()[0]?.avg || 0 },
  { label: "register", avg: db.writing_submissions.aggregate([{ $match: { user_id: TEST_USER_ID }}, { $group: { _id: null, avg: { $avg: "$register_score" }}}]).toArray()[0]?.avg || 0 }
];

skillAgg.sort((a, b) => a.avg - b.avg);
print("\n4. Weakest Skills (sorted by avg):");
skillAgg.forEach(skill => {
  print("   - " + skill.label + ": " + skill.avg.toFixed(1));
});

print("\n========== TEST READY ==========");
print("\nNow test the API:");
print("GET http://localhost:3000/api/practice/writing/recommendations/" + TEST_USER_ID + "?limit=5");
print("\nExpected recommendations:");
print("- Exercises from 'environment' context (weakest context ~48)");
print("- Exercises from 'workplace' context (weak context ~55)");
print("- Coherence-focused exercises (weakest skill)");
print("- New contexts for diversification");
