import { Schema } from 'mongoose';

/** Embedded on practice results only. Course assessment records never use these fields. */
export function addPracticeReviewFields(schema: Schema) {
  if (!schema.path('raw_score'))
    schema.add({ raw_score: { type: Number, default: null } });
  if (!schema.path('max_score'))
    schema.add({ max_score: { type: Number, default: 100 } });
  if (!schema.path('grading_standard'))
    schema.add({
      grading_standard: {
        type: String,
        enum: ['PRACTICAL', 'TOEIC'],
        default: 'PRACTICAL',
      },
    });
  schema.add({
    official_score_approval: { type: Object },
    score_source: { type: String },
    grading_status: { type: String },
    teacher_consensus_summary: { type: Object },
    grading_origin: { type: String },
    task_snapshot: { type: Object },
    original_ai_score: { type: Number, default: null },
    original_ai_raw_score: { type: Number, default: null },
    final_score: { type: Number, default: null },
    review_revision: { type: Number, default: 0 },
    review_priority: { type: Number, default: 0 },
    practice_review: { type: Object, default: null },
    review_history: { type: [Object], default: [] },
  });
  schema.index({
    review_priority: -1,
    'practice_review.requested_at': 1,
    created_at: -1,
  });
}
