import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { APP_GUARD } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { sign } from 'jsonwebtoken';
import request from 'supertest';
import { JwtAuthGuard } from '@libs/common/src/guards/jwt-auth.guard';
import { RolesGuard } from '@libs/common/src/guards/roles.guard';
import { JwtStrategy } from '@libs/common/src/strategies/jwt.strategy';
import { RedisService } from '@libs/common/src/redis/redis.service';
import { ApiGatewayService } from '../api-gateway.service';
import { PracticeReviewGatewayController } from './practice-review-gateway.controller';

describe('Practice review gateway verified identity', () => {
  let app: INestApplication;
  const forwardRequest = jest.fn(async (..._args: any[]) => ({ ok: true }));
  const secret = 'review-gateway-regression-fixture';
  const token = (role = 'STUDENT') => sign({ sub: 'account-id', user_id: 'learner-id', email: 'learner@example.test', role }, secret, { expiresIn: '1h' });
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [PracticeReviewGatewayController],
      providers: [
        JwtStrategy,
        { provide: ConfigService, useValue: { getOrThrow: () => secret } },
        { provide: RedisService, useValue: { get: async () => null } },
        { provide: ApiGatewayService, useValue: { forwardRequest } },
        { provide: APP_GUARD, useClass: JwtAuthGuard },
        { provide: APP_GUARD, useClass: RolesGuard },
      ],
    }).compile();
    app = module.createNestApplication({ logger: false });
    await app.init();
  });
  afterAll(async () => app?.close());
  beforeEach(() => forwardRequest.mockClear());
  it.each([
    ['get', '/practice/review-results/WRITING/result'],
    ['get', '/practice/review-results/WRITING/result/submission'],
    ['post', '/practice/review-results/WRITING/result/request'],
    ['get', '/practice/review-results/SPEAKING/result/submission'],
  ])('forwards the JWT learner instead of a forged identity: %s %s', async (method, path) => {
    await request(app.getHttpServer())[method](path)
      .set('Authorization', `Bearer ${token()}`)
      .set('x-user-id', 'foreign-id').set('x-user-role', 'ADMIN')
      .set('x-user-email', 'forged@example.test').send({ reason: 'Please review this result.' }).expect(method === 'post' ? 201 : 200);
    expect(forwardRequest).toHaveBeenCalledTimes(1);
    expect(forwardRequest.mock.calls[0][4]).toMatchObject({
      'x-user-id': 'learner-id', 'x-user-role': 'STUDENT', 'x-user-email': 'learner@example.test',
    });
    expect(forwardRequest.mock.calls[0][2]).toBe(path);
  });
  it('requires login and rejects student access to reviewer operations', async () => {
    await request(app.getHttpServer()).get('/practice/review-results/WRITING/result').expect(401);
    await request(app.getHttpServer()).post('/practice/admin/submissions/WRITING/result/review')
      .set('Authorization', `Bearer ${token()}`).expect(403);
    expect(forwardRequest).not.toHaveBeenCalled();
  });
  it('restricts score preview to reviewers and forwards their verified identity', async () => {
    await request(app.getHttpServer()).post('/practice/admin/grading-preview').expect(401);
    await request(app.getHttpServer()).post('/practice/admin/grading-preview').set('Authorization', `Bearer ${token()}`).expect(403);
    expect(forwardRequest).not.toHaveBeenCalled();
    await request(app.getHttpServer()).post('/practice/admin/grading-preview').set('Authorization', `Bearer ${token('ADMIN')}`).send({ skill: 'WRITING' }).expect(201);
    expect(forwardRequest.mock.calls[0][2]).toBe('/practice/admin/grading-preview');
    expect(forwardRequest.mock.calls[0][4]['x-user-role']).toBe('ADMIN');
  });
  it('preserves the real administrator identity for review audit history', async () => {
    await request(app.getHttpServer()).post('/practice/admin/submissions/WRITING/result/review')
      .set('Authorization', `Bearer ${token('ADMIN')}`).send({ decision: 'KEEP' }).expect(201);
    expect(forwardRequest.mock.calls[0][4]).toMatchObject({ 'x-user-id': 'learner-id', 'x-user-role': 'ADMIN' });
  });
});
