import { ListeningSessionService } from './listening-session.service';
describe('listening result count conservation', () => {
  it('reports answered minus correct as incorrect; skipped questions stay separate', async () => {
    const service:any = Object.create(ListeningSessionService.prototype);
    service.sessionModel = {findOne:() => ({lean:() => ({exec:async () => ({total_questions:5,answered_questions:4,correct_answers:3,
      answers:{},question_ids:[],status:'COMPLETED',completed_at:new Date()})})})};
    const result = await service.getResult('a'.repeat(24),'learner');
    expect(result.incorrect_count).toBe(1);
    expect(result.skipped_count).toBe(1);
    expect(result.correct_count+result.incorrect_count+result.skipped_count).toBe(result.total_questions);
  });
});
