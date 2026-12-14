import { aiAdmissionConfig, AiAdmissionConfig } from '@libs/config/src/ai-admission.config';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectConnection } from '@nestjs/mongoose';
import { Connection } from 'mongoose';
import { createHash, randomUUID } from 'crypto';
import { budgetDelay } from '@libs/common/src/utils/request-budget.util';
import { currentAiWorkload } from '@libs/common/src/utils/ai-workload.util';
import { aiGradingCapacity, aiLightCapacity } from '@libs/config/src/ai-capacity.config';

@Injectable()
export class AiProviderLimiterService {
  private readonly rates = new Map<string, { rpm: number; expires: number }>();
  constructor(
    @InjectConnection() private readonly connection: Connection,
    private readonly config: ConfigService,
  ) {}
  private settings(provider: string): AiAdmissionConfig {
    return this.config.get<AiAdmissionConfig>(`${provider}.admission`) || aiAdmissionConfig(provider as 'gemini' | 'groq', key => this.config.get(key));
  }
  private id(provider: string, model: string) {
    return createHash('sha256').update(`${provider}:${this.settings(provider).projectScope}:${model}`).digest('hex');
  }
  private async limits(provider: string, model: string) {
    const settings = this.settings(provider);
    let rpm = settings.requestsPerMinute;
    if (!rpm) {
      const prior = this.rates.get(`${provider}:${model}`);
      if (prior && prior.expires > Date.now()) rpm = prior.rpm;
      else {
        const row = await this.connection.db
          .collection('ai_models')
          .findOne(
            { model_name: model, provider },
            { projection: { rate_limit_per_minute: 1 }, maxTimeMS: 1000 },
          );
        rpm = Math.max(0, Number(row?.rate_limit_per_minute) || 0);
        this.rates.set(`${provider}:${model}`, {
          rpm,
          expires: Date.now() + 30000,
        });
      }
    }
    return { rpm, tpm: settings.inputTokensPerMinute, waiting: settings.maxWaiting, concurrent: settings.maxConcurrent };
  }

  async acquire(
    provider: string,
    model: string,
    inputTokens: number,
    signal: AbortSignal,
    credentialScope?: string,
  ) {
    if (credentialScope && !/^[a-f0-9]{64}$/.test(credentialScope)) throw new Error('INVALID_AI_CREDENTIAL_SCOPE');
    const start = Date.now(),
      owner = randomUUID(),
      id = this.id(provider, model);
    const workload = currentAiWorkload();
    const groupLimit = workload === 'GRADING' ? aiGradingCapacity(key => this.config.get(key)) : aiLightCapacity(key => this.config.get(key));
    const lightLimit = aiLightCapacity(key => this.config.get(key));
    const limit = await this.limits(provider, model);
    const tokens = Math.max(1, Math.ceil(inputTokens));
    if (limit.tpm && tokens > limit.tpm)
      throw new Error('AI_INPUT_EXCEEDS_CONFIGURED_TPM');
    const states = this.connection.db.collection<any>('ai_provider_admission');
    await states
      .updateOne(
        { _id: id },
        {
          $setOnInsert: {
            active: [],
            recent: [],
            waiting: [],
            cooldown_until: 0,
          },
        },
        { upsert: true, maxTimeMS: 1000 },
      )
      .catch((error) => {
        if (error.code !== 11000) throw error;
      });
    const waiting = {
      $filter: {
        input: { $ifNull: ['$waiting', []] },
        as: 'p',
        cond: { $and: [{ $gt: ['$$p.until', Date.now()] }, { $eq: [{ $ifNull: ['$$p.workload', 'LIGHT'] }, workload] }] },
      },
    };
    const ticket = await states.updateOne(
      { _id: id, $expr: { $lt: [{ $size: waiting }, limit.waiting] } },
      [
        {
          $set: {
            waiting: {
              $concatArrays: [{ $filter: { input: { $ifNull: ['$waiting', []] }, as: 'p', cond: { $gt: ['$$p.until', Date.now()] } } }, [{ owner, workload, until: Date.now() + 65000 }]],
            },
          },
        },
      ],
      { maxTimeMS: 1000 },
    );
    if (!ticket.modifiedCount) throw new Error('AI_PROVIDER_QUEUE_FULL');
    try {
      while (!signal.aborted) {
        const now = Date.now();
        const active = {
          $filter: {
            input: '$active',
            as: 'p',
            cond: { $gt: ['$$p.until', now] },
          },
        };
        const recent = {
          $filter: {
            input: '$recent',
            as: 'p',
            cond: { $gt: ['$$p.at', now - 60000] },
          },
        };
        const checks: unknown[] = [
          { $lt: [{ $size: active }, limit.concurrent] },
          { $lt: [{ $size: { $filter: { input: active, as: 'p', cond: { $eq: [{ $ifNull: ['$$p.workload', 'LIGHT'] }, workload] } } } }, groupLimit] },
          { $lte: [{ $ifNull: [credentialScope ? `$credential_cooldowns.${credentialScope}` : '$cooldown_until', 0] }, now] },
        ];
        // While light work is queued, reserve the next available slot for it.
        // Keep physical concurrency, RPM/TPM and cooldown shared across both groups.
        if (workload === 'GRADING') checks.push({ $or: [
          { $eq: [{ $size: { $filter: { input: { $ifNull: ['$waiting', []] }, as: 'p', cond: { $and: [{ $gt: ['$$p.until', now] }, { $eq: [{ $ifNull: ['$$p.workload', 'LIGHT'] }, 'LIGHT'] }] } } } }, 0] },
          { $gte: [{ $size: { $filter: { input: active, as: 'p', cond: { $eq: [{ $ifNull: ['$$p.workload', 'LIGHT'] }, 'LIGHT'] } } } }, lightLimit] },
          { $lt: [{ $size: active }, limit.concurrent - 1] },
        ] });
        if (limit.rpm) checks.push({ $lt: [{ $size: recent }, limit.rpm] });
        if (limit.tpm)
          checks.push({
            $lte: [
              {
                $add: [
                  {
                    $sum: {
                      $map: { input: recent, as: 'p', in: '$$p.tokens' },
                    },
                  },
                  tokens,
                ],
              },
              limit.tpm,
            ],
          });
        const claimed = await states.updateOne(
          { _id: id, $expr: { $and: checks } },
          [
            {
              $set: {
                active: {
                  $concatArrays: [active, [{ owner, workload, until: now + 60000 }]],
                },
                recent: { $concatArrays: [recent, [{ at: now, tokens }]] },
              },
            },
          ],
          { maxTimeMS: 1000 },
        );
        if (claimed.modifiedCount)
          return {
            waitMs: Date.now() - start,
            release: async () => {
              await states.updateOne({ _id: id }, [
                {
                  $set: {
                    active: {
                      $filter: {
                        input: '$active',
                        as: 'p',
                        cond: { $ne: ['$$p.owner', owner] },
                      },
                    },
                  },
                },
              ]);
            },
          };
        await budgetDelay(150 + Math.floor(Math.random() * 150), signal);
      }
      throw new Error('REQUEST_BUDGET_EXHAUSTED');
    } finally {
      await states
        .updateOne(
          { _id: id },
          [
            {
              $set: {
                waiting: {
                  $filter: {
                    input: '$waiting',
                    as: 'p',
                    cond: { $ne: ['$$p.owner', owner] },
                  },
                },
              },
            },
          ],
          { maxTimeMS: 1000 },
        )
        .catch(() => {});
    }
  }
  async cooldown(provider: string, model: string, milliseconds: number, credentialScope?: string) {
    if (credentialScope && !/^[a-f0-9]{64}$/.test(credentialScope)) throw new Error('INVALID_AI_CREDENTIAL_SCOPE');
    await this.connection.db
      .collection<any>('ai_provider_admission')
      .updateOne(
        { _id: this.id(provider, model) },
        { $max: { [credentialScope ? `credential_cooldowns.${credentialScope}` : 'cooldown_until']: Date.now() + milliseconds } },
      );
  }
}
