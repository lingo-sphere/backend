import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { SubmitSpeakingAttemptDto } from '../dto/speaking-exercise.dto';
import { SpeakingPracticeService } from './speaking-practice.service';
import { SPEAKING_PROMPT_VERSION } from '@libs/common/src/utils/speaking-calibration.util';

describe('Speaking practice sends the authoritative task grading configuration', () => {
  it.each(['TOEIC', 'PRACTICAL'])('preserves %s, the current prompt version and original source information', async standard => {
    const service: any = Object.create(SpeakingPracticeService.prototype);
    service.configService = { get: () => 'true' };
    service.speakingAttemptModel = { find: () => ({ select: () => ({ lean: async () => [] }) }) };
    service.logger = { log: jest.fn(), warn: jest.fn(), error: jest.fn() };
    service.discoveryClientService = { callService: jest.fn(async () => { throw new Error('STOP_AFTER_CAPTURE'); }) };
    const task = { _id: 'exercise', title: 'Conference details', exercise_type: 'RESPOND_USING_INFORMATION', grading_standard: standard,
      task_policy_version: 'speaking-task-gate-v1', speaking_prompt_version: SPEAKING_PROMPT_VERSION,
      prompt_text_en: 'When does the conference start?', prompt_text_vi: 'Trả lời dựa trên lịch.', source_text: 'Monday at 9 AM.',
      task_requirements: ['State the correct day and time.'], rubric: { content: 40, pronunciation: 30, fluency: 30 } };
    await expect(service.gradeSpeakingAttempt('learner', { exercise_id: 'exercise', request_id: 'request-0001', audio_data: Buffer.alloc(200).toString('base64') }, undefined, task)).rejects.toThrow();
    const payload = service.discoveryClientService.callService.mock.calls[0][2].body.input_data;
    expect(payload).toMatchObject({ grading_standard: standard, speaking_prompt_version: SPEAKING_PROMPT_VERSION,
      source_text: 'Monday at 9 AM.', instruction: 'Trả lời dựa trên lịch.', task_requirements: ['State the correct day and time.'] });
  });
  it('accepts explicit multipart boolean and duration fields without coercing the string false to true', async () => {
    const dto = plainToInstance(SubmitSpeakingAttemptDto, { exercise_id: 'exercise', async_grading: 'true', recording_duration_seconds: '12.5', preparation_time_seconds: '10' });
    expect(await validate(dto)).toEqual([]);
    expect(dto).toMatchObject({ async_grading: true, recording_duration_seconds: 12.5, preparation_time_seconds: 10 });
    expect(plainToInstance(SubmitSpeakingAttemptDto, { async_grading: 'false' }).async_grading).toBe(false);
    expect(await validate(plainToInstance(SubmitSpeakingAttemptDto, { exercise_id: 'exercise', async_grading: 'other' }))).not.toEqual([]);
  });
  it('retains the uploaded file MIME type for asynchronous audio assessment', async () => {
    const service: any = Object.create(SpeakingPracticeService.prototype);
    service.submitSpeakingAttempt = jest.fn(async () => ({ status: 'PENDING' }));
    const bytes = Buffer.from('original');
    await service.submitSpeakingAudioFile('learner', { buffer: bytes, mimetype: 'audio/mp4' }, { exercise_id: 'exercise', async_grading: true });
    expect(service.submitSpeakingAttempt).toHaveBeenCalledWith('learner', expect.objectContaining({ mime_type: 'audio/mp4', async_grading: true }), bytes);
  });

});
