import { courseGradeAdjustmentNotification } from './course-grade-adjustment.util';

describe('course grade-adjustment notifications', () => {
  const submission: any = { _id: 'submission', user_id: 'learner', course_id: 'course', session_id: 'session',
    module_id: 'chapter-1', skill: 'SPEAKING', ai_score: 80, final_score: 80 };

  it.each([74, 86, 0])('notifies when the teacher grade %s differs by more than five points', score => {
    const event = courseGradeAdjustmentNotification(submission, score, 1, 'Nhận xét giáo viên.');
    expect(event?.payload).toMatchObject({ event: 'COURSE_GRADE_ADJUSTED', user_id: 'learner', ai_score: 80,
      teacher_score: score, threshold_points: 5, opened_chapters_preserved: true });
    expect(event?.event_id).toBe('course-grade-adjusted:submission:r1');
  });

  it.each([75, 80, 85])('does not notify for a grade %s within or exactly at the tolerance', score => {
    expect(courseGradeAdjustmentNotification(submission, score, 1)).toBeNull();
  });

  it('compares to the original AI grade and never treats a zero as a missing score', () => {
    const event = courseGradeAdjustmentNotification({ ...submission, original_ai_score: 0, ai_score: 80, final_score: 20 }, 30, 2);
    expect(event?.payload.ai_score).toBe(0);
    expect(event?.payload.delta_points).toBe(30);
    expect(event?.event_id).toBe('course-grade-adjusted:submission:r2');
  });

  it('does not repeat a score-change alert when only feedback changes or there is no valid AI baseline', () => {
    expect(courseGradeAdjustmentNotification({ ...submission, final_score: 40 }, 40, 2)).toBeNull();
    expect(courseGradeAdjustmentNotification({ ...submission, ai_score: null }, 40, 1)).toBeNull();
  });
});
