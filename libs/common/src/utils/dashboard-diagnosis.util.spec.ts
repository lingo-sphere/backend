import {
  DiagnosisTopic,
  safeDiagnosisUrl,
  validateDiagnosis,
} from './dashboard-diagnosis.util';

export const topics: DiagnosisTopic[] = [
  {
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
  },
];
export const validResult = () => ({
  headline: 'Nên xem lại mạo từ trong các câu đã làm.',
  diagnosed_weaknesses: [
    {
      topic_id: 'grammar:articles',
      skill: 'grammar',
      root_cause:
        'Có thể cần xem lại cách dùng a/an; cần thêm bài để xác nhận.',
      exam_trap: 'Đối chiếu âm đầu của từ theo sau.',
      context_hint: 'Câu đơn trong mẫu đã cung cấp.',
      next_morning_step: 'Làm lại câu và giải thích lựa chọn.',
      evidence_ids: ['m1'],
    },
  ],
  next_morning_plan: [
    {
      step: 8,
      duration: '5 phút',
      title: 'Ôn câu sai',
      action_text: 'Mở sổ tay',
      action_url: '/practice/mistakes',
    },
  ],
});

describe('dashboard diagnosis evidence contract', () => {
  it('accepts evidence-linked output and normalizes step order', () => {
    expect(
      validateDiagnosis(validResult(), topics)?.next_morning_plan[0].step,
    ).toBe(1);
  });
  it.each([
    'https://evil.test',
    '//evil.test',
    '/practice\\evil',
    '/practice\n',
    '/settings',
    'javascript:alert(1)',
  ])('rejects unsafe action URL %s', (url) => {
    expect(safeDiagnosisUrl(url)).toBe(false);
  });
  it.each([
    'empty',
    'foreign-topic',
    'foreign-evidence',
    'wrong-skill',
    'missing-field',
    'duplicate',
    'error',
    'bad-plan',
  ])('rejects %s', (kind) => {
    const value: any = validResult();
    const item = value.diagnosed_weaknesses[0];
    if (kind === 'empty') value.diagnosed_weaknesses = [];
    if (kind === 'foreign-topic') item.topic_id = 'another-topic';
    if (kind === 'foreign-evidence') item.evidence_ids = ['not-in-input'];
    if (kind === 'wrong-skill') item.skill = 'reading';
    if (kind === 'missing-field') delete item.root_cause;
    if (kind === 'duplicate') value.diagnosed_weaknesses.push(item);
    if (kind === 'error') value.error = 'quota exceeded';
    if (kind === 'bad-plan') value.next_morning_plan = {};
    expect(validateDiagnosis(value, topics)).toBeNull();
  });
});
