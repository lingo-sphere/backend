import 'reflect-metadata';
import { ConfigService } from '@nestjs/config';
import { PROGRESS_SERVICE_CONFIG, PRACTICE_SERVICE_CONFIG } from '@libs/config/ports.config';
import { PROGRESS_SERVICE_ENV, PRACTICE_SERVICE_ENV } from '@libs/config/src/env.validator';
import { JwtStrategy } from '@libs/common/src/strategies/jwt.strategy';

describe('Progress authentication configuration', () => {
  it.each([
    ['progress', PROGRESS_SERVICE_CONFIG, PROGRESS_SERVICE_ENV],
    ['practice', PRACTICE_SERVICE_CONFIG, PRACTICE_SERVICE_ENV],
  ] as const)('%s provides JWT configuration required during application bootstrap', (_service, factory, environment) => {
    const previous = process.env.JWT_ACCESS_SECRET;
    try {
      process.env.JWT_ACCESS_SECRET = 'progress-bootstrap-test-secret';
      const config = new ConfigService(factory());
      expect(() => new JwtStrategy(config, { get: jest.fn() } as any)).not.toThrow();
      expect(environment.variables).toContainEqual(expect.objectContaining({ name: 'JWT_ACCESS_SECRET', required: true }));
    } finally {
      if (previous === undefined) delete process.env.JWT_ACCESS_SECRET;
      else process.env.JWT_ACCESS_SECRET = previous;
    }
  });
});
