import { WritingSrsService } from './writing-srs.service';

describe('Off-topic Writing remediation', () => {
  const observations = (row: any) => (Object.create(WritingSrsService.prototype) as any).observations(row);
  it('prioritizes task completion even when three language errors fill the target limit', () => {
    const result = observations({ exercise_type: 'WRITE_EMAIL', context_id: 'work', ai_evaluation: {
      task_assessment: { outcome: 'OFF_TOPIC', reason: 'Bài không trả lời các yêu cầu email.' }, criteria_scores: { task_achievement: 0 },
      grammar_errors: [1, 2, 3].map(i => ({ category: 'VOCABULARY', original: `wrong ${i}`, corrected: `correct ${i}`, target_phrase: `correct ${i}`, explanation: 'Sai nghĩa.' })),
      learning_observations: [{ key: 'COMMUNICATION:TASK_ACHIEVEMENT:WRITE_EMAIL:WORK', outcome: 'APPLIED', evidence: ['quote'], explanation: 'Contradictory success' }],
    } });
    expect(result[0]).toMatchObject({ kind: 'COMMUNICATION', criterion: 'task_achievement', outcome: 'ERROR' });
    expect(result.filter(r => r.kind === 'VOCABULARY')).toHaveLength(2);
    expect(result.some(r => r.outcome === 'APPLIED')).toBe(false);
  });
  it('does not invent grammar or vocabulary errors from an off-topic conclusion', () => {
    const result = observations({ exercise_type: 'WRITE_EMAIL', ai_evaluation: { task_assessment: { outcome: 'OFF_TOPIC', reason: 'Hoàn toàn không thực hiện nhiệm vụ.' }, criteria_scores: { task_achievement: 0 }, grammar_errors: [] } });
    expect(result).toHaveLength(1);
    expect(result[0].kind).toBe('COMMUNICATION');
  });
});
