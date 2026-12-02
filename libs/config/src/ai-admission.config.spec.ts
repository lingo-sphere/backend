import { aiAdmissionConfig, AI_ADMISSION_ENV_VARS } from './ai-admission.config';
import { AI_SERVICE_ENV, validateEnv } from './env.validator';
import { AI_SERVICE_CONFIG } from '../ports.config';

describe('AI admission environment declarations', () => {
  const saved = new Map(AI_ADMISSION_ENV_VARS.map(variable => [variable.name, process.env[variable.name]]));
  beforeEach(() => { for (const name of saved.keys()) delete process.env[name]; });
  afterEach(() => {
    jest.restoreAllMocks();
    for (const [name, value] of saved) { if (value === undefined) delete process.env[name]; else process.env[name] = value; }
  });
  it('declares all ten optional provider variables without duplicates', () => {
    expect(AI_ADMISSION_ENV_VARS).toHaveLength(10);
    for (const variable of AI_ADMISSION_ENV_VARS) {
      expect(AI_SERVICE_ENV.variables.filter(item => item.name === variable.name)).toHaveLength(1);
      expect(variable.required).toBe(false);
    }
    validateEnv({ serviceName: 'fixture', variables: AI_ADMISSION_ENV_VARS });
  });
  it('maps Gemini and Groq into central config with numeric values and safe defaults', () => {
    process.env.AI_GEMINI_REQUESTS_PER_MINUTE = '15';
    process.env.AI_GEMINI_INPUT_TOKENS_PER_MINUTE = '250000';
    process.env.AI_GEMINI_MAX_CONCURRENT = '4';
    process.env.AI_GEMINI_MAX_WAITING = '50';
    process.env.AI_GEMINI_PROJECT_SCOPE = ' project-a ';
    const config = AI_SERVICE_CONFIG();
    expect(config.gemini.admission).toEqual({ projectScope: 'project-a', maxConcurrent: 4, maxWaiting: 50, requestsPerMinute: 15, inputTokensPerMinute: 250000 });
    expect(config.groq.admission).toEqual({ projectScope: 'shared-default-project', maxConcurrent: 4, maxWaiting: 50, requestsPerMinute: 0, inputTokensPerMinute: 0 });
  });
  it.each([
    ['MAX_CONCURRENT', '0'], ['MAX_CONCURRENT', '101'], ['MAX_WAITING', '1001'], ['REQUESTS_PER_MINUTE', '-1'], ['REQUESTS_PER_MINUTE', '1.5'], ['INPUT_TOKENS_PER_MINUTE', 'Infinity'], ['INPUT_TOKENS_PER_MINUTE', 'invalid-private-value'],
  ])('rejects invalid %s without exposing its value', (suffix, value) => {
    const name = 'AI_GEMINI_' + suffix;
    process.env[name] = value;
    expect(() => aiAdmissionConfig('gemini')).toThrow(name);
    const error = jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(process, 'exit').mockImplementation(() => { throw new Error('Configuration rejected'); });
    expect(() => validateEnv({ serviceName: 'fixture', variables: AI_ADMISSION_ENV_VARS })).toThrow('Configuration rejected');
    expect(error.mock.calls[0][0]).toContain(name);
    expect(error.mock.calls[0][0]).not.toContain(value);
  });
});
