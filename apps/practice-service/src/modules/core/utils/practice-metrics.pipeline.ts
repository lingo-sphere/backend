import { PRACTICE_TIMEZONE } from './practice-period';
const first = (...values: any[]) => ({ $ifNull: [...values, null] });
const num = (value: any, fallback: any = 0) => ({
  $convert: { input: value, to: 'double', onNull: fallback, onError: fallback },
});
const positive = (value: any) => ({ $max: [0, num(value)] });
const bool = (value: any) => ({ $eq: [{ $type: value }, 'bool'] });
const literal = (value: string) => ({ $literal: value });
export const METRIC_COLLECTIONS = [
  'practice_attempts',
  'reading_attempts',
  'listening_attempts',
  'dictation_attempts',
  'speaking_attempts',
  'writing_submissions',
  'pronunciation_attempts',
  'vocabulary_stats_receipts',
  'practice_review_events',
];

/** Answer-level normalization shared by every practice chart and breakdown. */
export function practiceMetricPipeline(
  collection: string,
  userId: string,
  gte: Date,
  lte: Date,
): any[] {
  const pipeline: any[] = [
    {
      $match: {
        user_id: userId,
        isDeleted: { $ne: true },
        source_type: {
          $nin: [
            'COURSE',
            'EXAM',
            'COURSE_LESSON_QUIZ',
            'COURSE_CHAPTER_TEST',
            'COURSE_FINAL_TEST',
          ],
        },
        ...(!['practice_attempts', 'vocabulary_stats_receipts'].includes(
          collection,
        )
          ? { status: 'COMPLETED' }
          : {}),
      },
    },
  ];
  let skill: any,
    items: any,
    occurred: any,
    seconds: any,
    unit: any = 'QUESTION',
    score: any = null;
  if (collection === 'practice_review_events') {
    pipeline.push({ $match: { source_type: 'PRACTICE_SESSION' } });
    skill = { $toLower: '$domain' };
    occurred = '$occurred_at';
    seconds = '$time_spent_seconds';
    unit = {
      $cond: [{ $eq: ['$server_verified', true] }, 'QUESTION', 'SELF_RATING'],
    };
    items = [{ is_correct: '$is_correct' }];
  } else if (collection === 'practice_attempts') {
    pipeline.push(
      {
        $match: {
          domain: {
            $in: [
              'GRAMMAR',
              'grammar',
              'LISTENING',
              'listening',
              'VOCABULARY',
              'vocabulary',
            ],
          },
        },
      },
      { $group: { _id: {$toString:first('$session_id','$_id')}, _rows:{$push:'$$ROOT'} } },
      {
        $lookup: {
          from: 'practice_sessions',
          let: {
            sid: {
              $convert: {
                input: '$_id',
                to: 'objectId',
                onError: null,
                onNull: null,
              },
            },
          },
          pipeline: [
            { $match: { user_id: userId, $expr: { $eq: ['$_id', '$$sid'] } } },
            { $project: { status: 1, isDeleted: 1, completed_at: 1 } },
          ],
          as: '_session',
        },
      },
      {
        $match: {
          $or: [
            { '_session.0': { $exists: false } },
            {
              '_session.0.status': 'COMPLETED',
              '_session.0.isDeleted': { $ne: true },
            },
          ],
        },
      },
      { $unwind:'$_rows' },
      { $replaceRoot:{newRoot:{$mergeObjects:['$_rows',{_session:'$_session'}]}} },
    );
    skill = { $toLower: '$domain' };
    items = [{ is_correct: '$is_correct' }];
    occurred = first(
      { $arrayElemAt: ['$_session.completed_at', 0] },
      '$completed_at',
      '$created_at',
    );
    seconds = '$time_spent_seconds';
  } else if (
    collection === 'reading_attempts' ||
    collection === 'listening_attempts'
  ) {
    skill = literal(
      collection === 'reading_attempts' ? 'reading' : 'listening',
    );
    if (collection === 'listening_attempts') {
      // A legacy result mirrored by canonical question attempts is not another exercise.
      pipeline.push(
        {
          $lookup: {
            from: 'practice_attempts',
            let: { sid: '$session_id' },
            pipeline: [
              {
                $match: {
                  user_id: userId,
                  domain: { $in: ['LISTENING', 'listening'] },
                  isDeleted: { $ne: true },
                  $expr: {
                    $and: [
                      { $ne: ['$$sid', null] },
                      {
                        $eq: [
                          { $toString: '$session_id' },
                          { $toString: '$$sid' },
                        ],
                      },
                    ],
                  },
                },
              },
              { $limit: 1 },
              { $project: { _id: 1 } },
            ],
            as: '_mirror',
          },
        },
        { $match: { '_mirror.0': { $exists: false } } },
      );
    }
    const answerCount = { $size: { $ifNull: ['$answers', []] } };
    items = {
      $cond: [
        { $gt: [answerCount, 0] },
        '$answers',
        [
          {
            units:
              collection === 'reading_attempts'
                ? '$total_questions'
                : {
                    $add: [
                      positive('$total_correct'),
                      positive('$total_incorrect'),
                      positive('$total_skipped'),
                    ],
                  },
            correct_units:
              collection === 'reading_attempts'
                ? '$correct_count'
                : '$total_correct',
          },
        ],
      ],
    };
    if (collection === 'listening_attempts') {
      const fallback = items;
      const sentences = { $ifNull: ['$full_sentence_answers', []] };
      items = {$cond:[{$gt:[{$size:sentences},0]},{$map:{input:sentences,as:'sentence',in:{
        is_correct:{$cond:[{$and:[{$isNumber:'$$sentence.accuracy_percentage'},{$gte:['$$sentence.accuracy_percentage',0]},{$lte:['$$sentence.accuracy_percentage',100]}]},{$gte:['$$sentence.accuracy_percentage',70]},null]},exercise_type:'dictation_sentence',
      }}},fallback]};
      unit = {$cond:[{$gt:[{$size:{$filter:{input:{$ifNull:['$answers',[]]},as:'answer',cond:{$isNumber:'$$answer.blank_index'}}}},0]},'WORD','QUESTION']};
    }
    occurred = first('$completed_at', '$created_at');
    seconds = first('$time_spent_seconds', '$total_time_seconds');
  } else if (collection === 'dictation_attempts') {
    skill = literal('listening');
    unit = 'WORD';
    items = [{ units: '$total_blanks', correct_units: '$correct_blanks' }];
    occurred = first('$completed_at', '$created_at');
    seconds = '$total_time_seconds';
  } else if (collection === 'vocabulary_stats_receipts') {
    // Only receipts carrying the original validated event can establish quiz accuracy.
    pipeline.push({ $match: { event: { $type: 'object' } } });
    skill = literal('vocabulary');
    items = [
      { units: '$event.quiz_attempts', correct_units: '$event.quiz_correct' },
    ];
    occurred = first('$event.completed_at', '$occurred_at');
    seconds = '$event.duration_seconds';
  } else if (collection === 'pronunciation_attempts') {
    skill = literal('pronunciation');
    const correct = {
      $switch: {
        branches: [
          {
            case: {
              $and: [
                { $ne: [first('$user_selected_option', ''), ''] },
                bool('$is_minimal_pair_correct'),
              ],
            },
            then: '$is_minimal_pair_correct',
          },
          {
            case: {
              $and: [
                { $ne: [first('$user_guess', ''), ''] },
                bool('$is_transcription_correct'),
              ],
            },
            then: '$is_transcription_correct',
          },
        ],
        default: {
          $gte: [
            num(first('$ai_evaluation.overall_score', '$overall_score'), -1),
            70,
          ],
        },
      },
    };
    items = [{ is_correct: correct }];
    occurred = first('$completed_at', '$created_at');
    seconds = first('$time_spent_seconds', '$recording_time_seconds');
  } else {
    skill = literal(
      collection === 'speaking_attempts' ? 'speaking' : 'writing',
    );
    unit = 'RUBRIC';
    const rawScore = {
      $cond: [
        {
          $and: [{ $isNumber: '$raw_score' }, { $gt: [num('$max_score'), 0] }],
        },
        {
          $multiply: [
            { $divide: [num('$raw_score'), num('$max_score')] },
            100,
          ],
        },
        null,
      ],
    };
    const hasEvidence = {
      $or: [
        { $isNumber: '$final_score' },
        {
          $and: [{ $isNumber: '$raw_score' }, { $gt: [num('$max_score'), 0] }],
        },
        { $isNumber: '$ai_evaluation.overall_score' },
        { $isNumber: '$evaluation.overall_score' },
        { $gt: [num('$overall_score'), 0] },
      ],
    };
    score = {
      $cond: [
        hasEvidence,
        first(
          '$final_score',
          rawScore,
          '$overall_score',
          '$evaluation.overall_score',
          '$ai_evaluation.overall_score',
        ),
        null,
      ],
    };
    items = [{}];
    occurred = first('$completed_at', '$submitted_at', '$created_at');
    seconds =
      collection === 'speaking_attempts'
        ? first('$recording_duration_seconds', '$speaking_time_seconds')
        : '$writing_time_seconds';
  }
  pipeline.push(
    {
      $set: {
        _skill: skill,
        _occurred: {
          $convert: {
            input: occurred,
            to: 'date',
            onError: null,
            onNull: null,
          },
        },
        _items: items,
        _score: score,
        _unit: typeof unit === 'string' ? literal(unit) : unit,
        _seconds: positive(seconds),
        _counterMismatch:
          collection === 'reading_attempts'
            ? {
                $and: [
                  { $gt: [{ $size: { $ifNull: ['$answers', []] } }, 0] },
                  {
                    $or: [
                      {
                        $and: [
                          { $isNumber: '$total_questions' },
                          { $ne: ['$total_questions', { $size: '$answers' }] },
                        ],
                      },
                      {
                        $and: [
                          { $isNumber: '$correct_count' },
                          {
                            $ne: [
                              '$correct_count',
                              {
                                $size: {
                                  $filter: {
                                    input: '$answers',
                                    as: 'answer',
                                    cond: {
                                      $eq: ['$$answer.is_correct', true],
                                    },
                                  },
                                },
                              },
                            ],
                          },
                        ],
                      },
                    ],
                  },
                ],
              }
            : false,
      },
    },
    {
      $match: {
        _occurred: { $gte: gte, $lte: lte },
        _skill: {
          $in: [
            'grammar',
            'reading',
            'listening',
            'speaking',
            'writing',
            'pronunciation',
            'vocabulary',
          ],
        },
      },
    },
    { $set: { _itemCount: { $max: [1, { $size: '$_items' }] } } },
    { $unwind: { path: '$_items', includeArrayIndex: '_answer_index' } },
    {
      $set: {
        _units: {
          $cond: [
            { $in: ['$_unit', ['RUBRIC', 'SELF_RATING']] },
            0,
            {
              $cond: [bool('$_items.is_correct'), 1, positive('$_items.units')],
            },
          ],
        },
        _correct: {
          $cond: [
            { $eq: ['$_unit', 'SELF_RATING'] },
            0,
            {
              $cond: [
                bool('$_items.is_correct'),
                { $cond: ['$_items.is_correct', 1, 0] },
                positive('$_items.correct_units'),
              ],
            },
          ],
        },
        _topic: first(
          '$_items.grammar_knowledge_id',
          '$_items.classification_snapshot.grammar_knowledge_id',
          '$classification_snapshot.grammar_knowledge_id',
          '$grammar_knowledge_id',
          '$_items.exercise_type',
          '$_items.question_type',
          '$classification_snapshot.exercise_type',
          '$exercise_type',
          '$mode',
          'general',
        ),
        _context: first(
          '$_items.classification_snapshot.context_id',
          '$classification_snapshot.context_id',
          '$context_id',
          '$task_snapshot.context_id',
          '$session_context_id',
          '$metadata.context_id',
          'general',
        ),
        _cefr: first(
          '$_items.classification_snapshot.cefr_level',
          '$_items.cefr_level',
          '$classification_snapshot.cefr_level',
          '$task_snapshot.cefr_level',
          '$cefr_level',
          '$estimated_cefr',
          '$ai_evaluation.estimated_cefr',
        ),
        _activity: {
          $concat: [
            literal(
              collection === 'practice_attempts'
                ? 'session:'
                : `${collection}:`,
            ),
            {
              $toString:
                collection === 'practice_attempts'
                  ? first('$session_id', '$_id')
                  : '$_id',
            },
          ],
        },
        _date: {
          $dateToString: {
            date: '$_occurred',
            format: '%Y-%m-%d',
            timezone: PRACTICE_TIMEZONE,
          },
        },
        _time: { $divide: ['$_seconds', '$_itemCount'] },
        _graded: {
          $and: [
            { $isNumber: '$_score' },
            { $gte: ['$_score', 0] },
            { $lte: ['$_score', 100] },
          ],
        },
      },
    },
    {
      $set: {
        _topic: {
          $cond: [
            { $eq: ['$_skill', 'listening'] },
            {
              $switch: {
                branches: [
                  {
                    case: {
                      $in: [
                        { $toUpper: { $toString: '$_topic' } },
                        ['PART1', 'PART_1', 'PICTURE_DESCRIPTION'],
                      ],
                    },
                    then: 'PART1',
                  },
                  {
                    case: {
                      $in: [
                        { $toUpper: { $toString: '$_topic' } },
                        ['PART2', 'PART_2', 'QUESTION_RESPONSE'],
                      ],
                    },
                    then: 'PART2',
                  },
                  {
                    case: {
                      $in: [
                        { $toUpper: { $toString: '$_topic' } },
                        [
                          'PART3',
                          'PART_3',
                          'SHORT_CONVERSATION',
                          'SHORT_CONVERSATIONS',
                          'CONVERSATIONS',
                        ],
                      ],
                    },
                    then: 'PART3',
                  },
                  {
                    case: {
                      $in: [
                        { $toUpper: { $toString: '$_topic' } },
                        [
                          'PART4',
                          'PART_4',
                          'SHORT_TALK',
                          'SHORT_TALKS',
                          'TALKS',
                        ],
                      ],
                    },
                    then: 'PART4',
                  },
                ],
                default: '$_topic',
              },
            },
            {
              $cond: [
                {
                  $and: [
                    { $eq: ['$_skill', 'reading'] },
                    {
                      $in: [
                        { $toUpper: { $toString: '$_topic' } },
                        ['PARAGRAPH_MATCHING', 'PARAGRAPH MATCHING'],
                      ],
                    },
                  ],
                },
                'INFO_MATCHING',
                '$_topic',
              ],
            },
          ],
        },
      },
    },
    {
      $set: {
        _invalid: {
          $or: [
            { $gt: ['$_correct', '$_units'] },
            { $lt: [num('$_items.units'), 0] },
            { $lt: [num('$_items.correct_units'), 0] },
            { $ne: ['$_units', { $floor: '$_units' }] },
            { $ne: ['$_correct', { $floor: '$_correct' }] },
            {
              $and: [
                { $not: [{ $in: ['$_unit', ['RUBRIC', 'SELF_RATING']] }] },
                { $lte: ['$_units', 0] },
                { $ne: [literal(collection), 'vocabulary_stats_receipts'] },
              ],
            },
          ],
        },
      },
    },
    { $sort: { _occurred: -1, _id: -1, _answer_index: -1 } },
  );
  return pipeline;
}

export function metricFacets(gte: Date, lte: Date): any[] {
  const inWindow = { _occurred: { $gte: gte, $lte: lte } };
  const question = {
    $and: [{ $eq: ['$_unit', 'QUESTION'] }, { $not: ['$_invalid'] }],
  };
  const word = { $and: [{ $eq: ['$_unit', 'WORD'] }, { $not: ['$_invalid'] }] };
  const activityGroup = {
    $group: {
      _id: { skill: '$_skill', activity: '$_activity', date: '$_date' },
      questions: { $sum: { $cond: [question, '$_units', 0] } },
      correct: { $sum: { $cond: [question, '$_correct', 0] } },
      words: { $sum: { $cond: [word, '$_units', 0] } },
      words_correct: { $sum: { $cond: [word, '$_correct', 0] } },
      score_sum: { $sum: { $cond: ['$_graded', '$_score', 0] } },
      graded: { $sum: { $cond: ['$_graded', 1, 0] } },
      submissions: { $sum: { $cond: [{ $eq: ['$_unit', 'RUBRIC'] }, 1, 0] } },
      seconds: { $sum: '$_time' },
      occurred_at: { $max: '$_occurred' },
      raw: { $first: '$$ROOT' },
    },
  };
  const sumGroup = (id: any) => ({
    $group: {
      _id: id,
      activities: { $sum: 1 },
      questions: { $sum: '$questions' },
      correct: { $sum: '$correct' },
      words: { $sum: '$words' },
      words_correct: { $sum: '$words_correct' },
      score_sum: { $sum: '$score_sum' },
      graded: { $sum: '$graded' },
      submissions: { $sum: '$submissions' },
      seconds: { $sum: '$seconds' },
      occurred_at: { $max: '$occurred_at' },
    },
  });
  const dimension = (id: any) => [
    { $match: { ...inWindow, _unit: 'QUESTION', _invalid: false } },
    {
      $group: {
        _id: id,
        total: { $sum: '$_units' },
        correct: { $sum: '$_correct' },
        activities: { $addToSet: '$_activity' },
        last_5: {
          $firstN: {
            input: { correct: '$_items.is_correct', at: '$_occurred' },
            n: 5,
          },
        },
        last_at: { $max: '$_occurred' },
        cefr: { $first: '$_cefr' },
      },
    },
    { $set: { attempts: { $size: '$activities' } } },
  ];
  const rubricMetric = (key: string) => {
    const base = first(
      `$raw.${key}_score`,
      `$raw.ai_evaluation.criteria_scores.${key}`,
      `$raw.ai_evaluation.${key}_score`,
    );
    let expr: any = base;
    if (key === 'pronunciation' || key === 'fluency') {
      expr = {
        $cond: [
          { $eq: ['$_id.skill', 'speaking'] },
          first(
            `$raw.ai_evaluation.criteria_scores.${key}`,
            `$raw.${key}_score`,
            `$raw.ai_evaluation.${key}_score`,
          ),
          base,
        ],
      };
    } else if (key === 'task_achievement') {
      expr = {
        $cond: [
          { $eq: ['$_id.skill', 'speaking'] },
          first(
            '$raw.ai_evaluation.criteria_scores.task_achievement',
            '$raw.task_achievement_score',
            '$raw.content_score',
            '$raw.ai_evaluation.task_achievement_score',
            '$raw.ai_evaluation.content_score',
          ),
          base,
        ],
      };
    } else if (key === 'naturalness') {
      expr = {
        $cond: [
          { $eq: ['$_id.skill', 'speaking'] },
          first(
            '$raw.ai_evaluation.criteria_scores.naturalness',
            '$raw.naturalness_score',
            '$raw.coherence_score',
            '$raw.ai_evaluation.naturalness_score',
            '$raw.ai_evaluation.coherence_score',
          ),
          base,
        ],
      };
    } else if (key === 'grammatical_accuracy') {
      expr = {
        $cond: [
          { $eq: ['$_id.skill', 'speaking'] },
          first(
            '$raw.ai_evaluation.criteria_scores.grammatical_accuracy',
            '$raw.grammatical_accuracy_score',
            '$raw.grammar_score',
            '$raw.ai_evaluation.grammatical_accuracy_score',
            '$raw.ai_evaluation.grammar_score',
          ),
          base,
        ],
      };
    } else if (key === 'lexical_resource') {
      expr = {
        $cond: [
          { $eq: ['$_id.skill', 'speaking'] },
          first(
            '$raw.ai_evaluation.criteria_scores.lexical_resource',
            '$raw.lexical_resource_score',
            '$raw.vocabulary_score',
            '$raw.ai_evaluation.lexical_resource_score',
            '$raw.ai_evaluation.vocabulary_score',
          ),
          base,
        ],
      };
    }
    return {
      $cond: [{ $ne: ['$raw.grading_origin', 'TEACHER'] }, expr, null],
    };
  };
  return [
    {
      $facet: {
        totals: [{ $match: inWindow }, activityGroup, sumGroup('$_id.skill')],
        daily: [
          activityGroup,
          sumGroup({ day: '$_id.date', skill: '$_id.skill' }),
        ],
        dimensions: dimension({
          skill: '$_skill',
          topic: { $toString: '$_topic' },
        }),
        contexts: [
          {
            $match: {
              ...inWindow,
              _invalid: false,
              $or: [
                { _unit: { $in: ['QUESTION', 'WORD'] } },
                { _unit: 'RUBRIC', _graded: true },
              ],
            },
          },
          {
            $group: {
              _id: {
                skill: '$_skill',
                context: { $toString: '$_context' },
              },
              questions: {
                $sum: { $cond: [{ $eq: ['$_unit', 'QUESTION'] }, '$_units', 0] },
              },
              correct_questions: {
                $sum: {
                  $cond: [{ $eq: ['$_unit', 'QUESTION'] }, '$_correct', 0],
                },
              },
              words: {
                $sum: { $cond: [{ $eq: ['$_unit', 'WORD'] }, '$_units', 0] },
              },
              words_correct: {
                $sum: { $cond: [{ $eq: ['$_unit', 'WORD'] }, '$_correct', 0] },
              },
              graded: {
                $sum: {
                  $cond: [
                    { $and: [{ $eq: ['$_unit', 'RUBRIC'] }, '$_graded'] },
                    1,
                    0,
                  ],
                },
              },
              score_sum: {
                $sum: {
                  $cond: [
                    { $and: [{ $eq: ['$_unit', 'RUBRIC'] }, '$_graded'] },
                    '$_score',
                    0,
                  ],
                },
              },
              rubric_passed: {
                $sum: {
                  $cond: [
                    {
                      $and: [
                        { $eq: ['$_unit', 'RUBRIC'] },
                        '$_graded',
                        { $gte: ['$_score', 60] },
                      ],
                    },
                    1,
                    0,
                  ],
                },
              },
              activities: { $addToSet: '$_activity' },
              last_5: {
                $firstN: {
                  input: {
                    correct: {
                      $switch: {
                        branches: [
                          {
                            case: { $eq: ['$_unit', 'RUBRIC'] },
                            then: { $gte: ['$_score', 60] },
                          },
                          {
                            case: { $eq: ['$_unit', 'WORD'] },
                            then: {
                              $cond: [
                                bool('$_items.is_correct'),
                                '$_items.is_correct',
                                {
                                  $gte: [
                                    '$_correct',
                                    { $multiply: ['$_units', 0.6] },
                                  ],
                                },
                              ],
                            },
                          },
                        ],
                        default: '$_items.is_correct',
                      },
                    },
                    at: '$_occurred',
                  },
                  n: 5,
                },
              },
              last_at: { $max: '$_occurred' },
              cefr: { $first: '$_cefr' },
            },
          },
          {
            $set: {
              attempts: { $size: '$activities' },
              total: {
                $cond: [
                  { $gt: ['$questions', 0] },
                  '$questions',
                  { $cond: [{ $gt: ['$words', 0] }, '$words', '$graded'] },
                ],
              },
              correct: {
                $cond: [
                  { $gt: ['$questions', 0] },
                  '$correct_questions',
                  {
                    $cond: [
                      { $gt: ['$words', 0] },
                      '$words_correct',
                      '$rubric_passed',
                    ],
                  },
                ],
              },
            },
          },
        ],
        grammar_context: [
          ...dimension({
            skill: '$_skill',
            topic: { $toString: '$_topic' },
            context: { $toString: '$_context' },
          }),
          { $match: { '_id.skill': 'grammar' } },
        ],
        recent: [
          { $match: inWindow },
          activityGroup,
          { $sort: { occurred_at: -1, '_id.activity': -1 } },
          { $limit: 10 },
          { $project: { raw: 0 } },
        ],
        rolling: [
          {
            $match: {
              ...inWindow,
              _unit: 'QUESTION',
              _invalid: false,
              _units: 1,
            },
          },
          { $limit: 20 },
          {
            $project: {
              _id: 0,
              id: { $toString: '$_id' },
              skill: '$_skill',
              correct: '$_correct',
              topic: { $toString: '$_topic' },
              context: { $toString: '$_context' },
              cefr: '$_cefr',
              at: '$_occurred',
              seconds: '$_time',
            },
          },
        ],
        quality: [
          { $match: inWindow },
          {
            $group: {
              _id: '$_id',
              invalid_units: { $sum: { $cond: ['$_invalid', 1, 0] } },
              counter_mismatches: {
                $max: { $cond: ['$_counterMismatch', 1, 0] },
              },
              ungraded_submissions: {
                $sum: {
                  $cond: [
                    {
                      $and: [
                        { $eq: ['$_unit', 'RUBRIC'] },
                        { $not: ['$_graded'] },
                      ],
                    },
                    1,
                    0,
                  ],
                },
              },
            },
          },
          {
            $group: {
              _id: null,
              invalid_units: { $sum: '$invalid_units' },
              counter_mismatches: { $sum: '$counter_mismatches' },
              ungraded_submissions: { $sum: '$ungraded_submissions' },
            },
          },
        ],
        levels: [
          {
            $match: {
              ...inWindow,
              _invalid: false,
              $or: [
                { _unit: { $in: ['QUESTION', 'WORD'] } },
                { _unit: 'RUBRIC', _graded: true },
              ],
            },
          },
          {
            $group: {
              _id: {
                skill: '$_skill',
                level: {
                  $cond: [
                    { $eq: [{ $type: '$_cefr' }, 'string'] },
                    { $toUpper: '$_cefr' },
                    '',
                  ],
                },
              },
              questions: {
                $sum: { $cond: [{ $eq: ['$_unit', 'QUESTION'] }, '$_units', 0] },
              },
              correct_questions: {
                $sum: {
                  $cond: [{ $eq: ['$_unit', 'QUESTION'] }, '$_correct', 0],
                },
              },
              words: {
                $sum: { $cond: [{ $eq: ['$_unit', 'WORD'] }, '$_units', 0] },
              },
              words_correct: {
                $sum: { $cond: [{ $eq: ['$_unit', 'WORD'] }, '$_correct', 0] },
              },
              graded: {
                $sum: {
                  $cond: [
                    { $and: [{ $eq: ['$_unit', 'RUBRIC'] }, '$_graded'] },
                    1,
                    0,
                  ],
                },
              },
              score_sum: {
                $sum: {
                  $cond: [
                    { $and: [{ $eq: ['$_unit', 'RUBRIC'] }, '$_graded'] },
                    '$_score',
                    0,
                  ],
                },
              },
              rubric_passed: {
                $sum: {
                  $cond: [
                    {
                      $and: [
                        { $eq: ['$_unit', 'RUBRIC'] },
                        '$_graded',
                        { $gte: ['$_score', 60] },
                      ],
                    },
                    1,
                    0,
                  ],
                },
              },
              activities: { $addToSet: '$_activity' },
            },
          },
          {
            $set: {
              attempts: { $size: '$activities' },
              total: {
                $cond: [
                  { $gt: ['$questions', 0] },
                  '$questions',
                  { $cond: [{ $gt: ['$words', 0] }, '$words', '$graded'] },
                ],
              },
              correct: {
                $cond: [
                  { $gt: ['$questions', 0] },
                  '$correct_questions',
                  {
                    $cond: [
                      { $gt: ['$words', 0] },
                      '$words_correct',
                      '$rubric_passed',
                    ],
                  },
                ],
              },
            },
          },
          { $unset: 'activities' },
        ],
        measurements: [
          { $match: inWindow },
          activityGroup,
          {
            $group: {
              _id: '$_id.skill',
              word_count: { $sum: num('$raw.word_count') },
              word_records: {
                $sum: { $cond: [{ $isNumber: '$raw.word_count' }, 1, 0] },
              },
              replays: {
                $sum: num(
                  first(
                    '$raw.replays_count',
                    '$raw.total_replays',
                    '$raw.audio_replays_count',
                  ),
                ),
              },
              replay_records: {
                $sum: {
                  $cond: [
                    {
                      $isNumber: first(
                        '$raw.replays_count',
                        '$raw.total_replays',
                        '$raw.audio_replays_count',
                      ),
                    },
                    1,
                    0,
                  ],
                },
              },
              ...Object.fromEntries(
                [
                  'pronunciation',
                  'fluency',
                  'grammar',
                  'vocabulary',
                  'coherence',
                  'content',
                  'task_achievement',
                  'lexical_resource',
                  'grammatical_accuracy',
                  'naturalness',
                  'register',
                ].flatMap((key) => {
                  const valueExpr = rubricMetric(key);
                  const valid = {
                    $and: ['$raw._graded', { $isNumber: valueExpr }],
                  };
                  return [
                    [key, { $avg: { $cond: [valid, valueExpr, null] } }],
                    [`${key}_count`, { $sum: { $cond: [valid, 1, 0] } }],
                  ];
                }),
              ),
            },
          },
        ],
        behavior: [
          { $match: { ...inWindow, _unit: 'QUESTION', _invalid: false } },
          {
            $group: {
              _id: {
                confidence: {
                  $switch: {
                    branches: [
                      {
                        case: { $gte: [num('$confidence_level'), 4] },
                        then: 'high',
                      },
                      {
                        case: { $gte: [num('$confidence_level'), 3] },
                        then: 'medium',
                      },
                      { case: { $isNumber: '$confidence_level' }, then: 'low' },
                    ],
                    default: 'unknown',
                  },
                },
                hints: {
                  $cond: [
                    { $isNumber: '$hints_used' },
                    { $gt: ['$hints_used', 0] },
                    null,
                  ],
                },
              },
              total: { $sum: '$_units' },
              correct: { $sum: '$_correct' },
            },
          },
        ],
      },
    },
  ];
}
