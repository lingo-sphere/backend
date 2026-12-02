import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { AiEvaluationService } from './ai-evaluation.service';
import { DiagnoseWeaknessesDto } from '../dto/ai-evaluation.dto';

describe('AI dashboard diagnosis', () => {
  const topic = {
    topic_id: 'grammar:articles',
    topic_name: 'Articles',
    skill: 'grammar',
    total_attempts: 5,
    total_mistakes: 3,
    accuracy_rate: 40,
    sample_mistakes: [
      {
        id: 'm1',
        question: 'It is __ apple.',
        user_answer: 'a',
        correct_answer: 'an',
      },
    ],
  };
  const valid = () => ({
    headline: 'Nên xem lại các câu dùng mạo từ.',
    diagnosed_weaknesses: [
      {
        topic_id: topic.topic_id,
        skill: topic.skill,
        root_cause: 'Có thể cần kiểm tra a/an.',
        exam_trap: 'Đối chiếu âm đầu.',
        context_hint: 'Câu trong mẫu.',
        next_morning_step: 'Làm lại câu.',
        evidence_ids: ['m1'],
      },
    ],
    next_morning_plan: [
      {
        duration: '5 phút',
        title: 'Ôn tập',
        action_text: 'Mở câu sai',
        action_url: '/practice/mistakes',
      },
    ],
  });
  it('uses structured output, low temperature and verifies topic/evidence correspondence', async () => {
    const service: any = Object.create(AiEvaluationService.prototype);
    service.aiEngineService = {
      generateCompletion: jest.fn(async () => ({ json: valid() })),
    };
    const output = await service.diagnoseUserWeaknesses(
      { request_id: 'fixture-request', weaknesses: [topic] },
      'user',
    );
    expect(output.diagnosed_weaknesses[0].evidence_ids).toEqual(['m1']);
    expect(service.aiEngineService.generateCompletion).toHaveBeenCalledWith(
      expect.any(String),
      expect.any(String),
      undefined,
      expect.objectContaining({
        temperature: 0.2,
        response_schema: expect.any(Object),
        max_tokens: 4000,
      }),
    );
  });
  it('throws instead of returning a success-shaped fallback on invalid output', async () => {
    const service: any = Object.create(AiEvaluationService.prototype);
    service.aiEngineService = {
      generateCompletion: jest.fn(async () => ({
        json: { diagnosed_weaknesses: [] },
      })),
    };
    await expect(
      service.diagnoseUserWeaknesses({ request_id: 'fixture-request', weaknesses: [topic] }, 'user'),
    ).rejects.toThrow('could not be verified');
  });
  it('accepts bounded nested evidence input', async () => {
    expect(
      await validate(
        plainToInstance(DiagnoseWeaknessesDto, { request_id: 'fixture-request', weaknesses: [topic] }),
      ),
    ).toEqual([]);
  });
  it.each([
    'unknown-skill',
    'missing-id',
    'missing-evidence',
    'too-many-topics',
    'invalid-counter',
    'invalid-sample',
  ])('rejects %s', async (kind) => {
    const dto: any = JSON.parse(JSON.stringify({ request_id: 'fixture-request', weaknesses: [topic] }));
    const t = dto.weaknesses[0];
    if (kind === 'unknown-skill') t.skill = 'context';
    if (kind === 'missing-id') delete t.topic_id;
    if (kind === 'missing-evidence') t.sample_mistakes = [];
    if (kind === 'too-many-topics') dto.weaknesses = Array(6).fill(t);
    if (kind === 'invalid-counter') t.total_attempts = 'five';
    if (kind === 'invalid-sample') t.sample_mistakes[0].question = 42;
    expect(
      (await validate(plainToInstance(DiagnoseWeaknessesDto, dto))).length,
    ).toBeGreaterThan(0);
  });
});
