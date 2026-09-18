/**
 * @file mistake.enums.ts
 * @description Mistake tracking enums
 */

export enum MistakeSourceType {
  COURSE_LESSON_QUIZ = 'COURSE_LESSON_QUIZ',
  COURSE_CHAPTER_TEST = 'COURSE_CHAPTER_TEST',
  COURSE_FINAL_TEST = 'COURSE_FINAL_TEST',
  EXAM = 'EXAM',
  PRACTICE_SET = 'PRACTICE_SET',
}

export enum MistakeStatus {
  NEED_PRACTICE = 'NEED_PRACTICE',
  PRACTICING = 'PRACTICING',
  MASTERED = 'MASTERED',
}
