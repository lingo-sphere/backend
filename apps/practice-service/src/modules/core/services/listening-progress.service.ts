import {
  parseCsvFilter,
} from '@libs/common/src/utils/multi-filter.util';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { Connection, Types } from 'mongoose';
import {
  ListeningPlaybackDto,
  SaveListeningProgressDto,
} from '../dto/listening-progress.dto';
import { ownedPartSession, PART_EXERCISE_TYPES } from './listening-part-submit';
import { isRelaxedDictation, listeningReplayLimit } from './listening-playback-policy';

@Injectable()
export class ListeningProgressService {
  constructor(@InjectConnection() private readonly connection: Connection) {}
  async playback(
    kind: string,
    id: string,
    userId: string,
    dto: ListeningPlaybackDto,
  ) {
    const target = this.location(kind, id, userId);
    const row = await target.collection.findOne(target.where);
    if (!row || row.status !== 'IN_PROGRESS')
      throw new NotFoundException('Phiên luyện không còn hoạt động');
    const relaxed = kind === 'dictation' && isRelaxedDictation(row.difficulty);
    let index = dto.group_index;
    let config: any;
    if (kind === 'dictation') {
      const ids = row.practice_state?.segment_ids;
      const segments = await this.connection
        .collection('dictation_segments')
        .find(
          ids
            ? { _id: { $in: ids.map((value) => new Types.ObjectId(value)) } }
            : {
                dictation_id: {
                  $in: [row.dictation_id, new Types.ObjectId(row.dictation_id)],
                },
              },
        )
        .sort({ segment_index: 1 })
        .toArray();
      if (!segments[index])
        throw new BadRequestException('Đoạn nghe không hợp lệ');
      config = row.practice_state?.configuration;
      if (!config) {
        const source = await this.connection
          .collection('listening_dictations')
          .findOne({ _id: new Types.ObjectId(row.dictation_id) });
        config =
          source?.difficulty_settings?.[row.difficulty.toLowerCase()] || {};
      }
      index = segments[index].segment_index;
    } else {
      if (!row.exercise_ids?.[index])
        throw new BadRequestException('Bài nghe không hợp lệ');
      config = row.metadata?.listening_policy?.groups[index] || {
        allow_replay: kind !== 'part2',
        replay_limit: 1,
      };
    }
    const parent = kind === 'dictation' ? 'practice_state' : 'metadata';
    const savedDraft =
      kind === 'dictation'
        ? row.practice_state?.draft
        : row.metadata?.listening_draft;
    const timeLimit =
      kind === 'dictation'
        ? row.practice_state?.time_per_segment
        : config.time_limit_seconds;
    if (
      dto.action === 'start' &&
      !relaxed &&
      timeLimit &&
      (savedDraft?.group_elapsed?.[dto.group_index] || 0) >= timeLimit
    )
      throw new BadRequestException('Đoạn/câu đã hết thời gian');
    const path = `${parent}.media_state.${index}`;
    const previous = row[parent]?.media_state?.[index];
    const legacyReplays = row[parent]?.replays?.[index] || 0;
    const starts = Math.max(
      previous?.starts || 0,
      legacyReplays ? legacyReplays + 1 : 0,
    );
    const replayLimit = listeningReplayLimit(kind, config);
    if (dto.action === 'complete' && !starts)
      throw new BadRequestException('Chưa bắt đầu nghe');
    if (
      dto.action === 'start' &&
      !relaxed &&
      previous?.completed &&
      (config.allow_replay === false ||
        starts >= replayLimit + 1)
    )
      throw new BadRequestException('Đã hết lượt nghe lại');
    // Resuming a paused first/replayed listen does not consume another replay.
    const next =
      dto.action === 'complete'
        ? { starts, completed: true }
        : {
            starts: !starts || previous?.completed ? starts + 1 : starts,
            completed: false,
          };
    const write = await target.collection.updateOne(
      {
        ...target.where,
        status: 'IN_PROGRESS',
        [path]: previous || { $exists: false },
        ...(row[parent] == null ? { [parent]: null } : {}),
      },
      {
        $set:
          row[parent] == null
            ? { [parent]: { media_state: { [index]: next } } }
            : { [path]: next },
      },
    );
    if (!write.matchedCount)
      throw new ConflictException(
        'Trạng thái nghe đã thay đổi, hãy tải lại phiên',
      );
    return {
      ...next,
      unlimited_replay: relaxed,
      remaining:
        relaxed ? null : config.allow_replay === false
          ? 0
          : Math.max(
              0,
              replayLimit - Math.max(0, next.starts - 1),
            ),
    };
  }
  private location(kind: string, id: string, userId?: string) {
    if (kind === 'dictation') {
      const raw = id.replace(/^dict_/, '');
      if (!userId || !Types.ObjectId.isValid(raw))
        throw new NotFoundException('Không tìm thấy phiên luyện tập');
      return {
        collection: this.connection.collection('dictation_attempts'),
        where: {
          _id: new Types.ObjectId(raw),
          user_id: userId,
          isDeleted: { $ne: true },
        },
        path: 'practice_state.draft',
      };
    }
    if (!/^part[1-4]$/.test(kind))
      throw new BadRequestException('Nhóm Listening không hợp lệ');
    return {
      collection: this.connection.collection('practice_sessions'),
      where: ownedPartSession(id, userId, Number(kind.slice(-1))),
      path: 'metadata.listening_draft',
    };
  }
  async list(userId?: string) {
    if (!userId) throw new NotFoundException('Không tìm thấy người học');
    const [parts, dictations] = await Promise.all([
      this.connection
        .collection('practice_sessions')
        .find({
          user_id: userId,
          domain: 'LISTENING',
          exercise_type: { $in: Object.values(PART_EXERCISE_TYPES) },
          'metadata.toeic_part': { $in: [1, 2, 3, 4] },
          status: 'IN_PROGRESS',
          isDeleted: { $ne: true },
        })
        .sort({ updated_at: -1 })
        .limit(50)
        .toArray(),
      this.connection
        .collection('dictation_attempts')
        .find({
          user_id: userId,
          status: 'IN_PROGRESS',
          isDeleted: { $ne: true },
        })
        .sort({ updatedAt: -1 })
        .limit(50)
        .toArray(),
    ]);
    return [
      ...parts.map((row) => ({
        kind: `part${row.metadata.toeic_part}`,
        session_id: String(row._id),
        title: `Part ${row.metadata.toeic_part}`,
        answered: Object.keys(
          row.metadata?.listening_draft?.answers || row.answers || {},
        ).length,
        total: row.total_questions,
        updated_at: row.metadata?.listening_draft?.updated_at || row.started_at,
      })),
      ...dictations.map((row) => ({
        kind: 'dictation',
        session_id: `dict_${row._id}`,
        title: 'Dictation',
        answered: Object.values(
          row.practice_state?.draft?.answers || {},
        ).filter(Boolean).length,
        total: row.total_blanks,
        updated_at: row.practice_state?.draft?.updated_at || row.started_at,
      })),
    ].sort(
      (a, b) =>
        new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime(),
    );
  }
  async history(userId?: string, page = 1, limit = 20, kind?: string) {
    if (!userId) throw new NotFoundException('Không tìm thấy người học');
    if (!Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger(limit) || limit < 1 || limit > 50)
      throw new BadRequestException('Phân trang không hợp lệ');
    const kinds = parseCsvFilter(kind);
    if (kinds.some((k) => !/^(part[1-4]|dictation)$/.test(k)))
      throw new BadRequestException('Nhóm Listening không hợp lệ');
    const selectedParts = kinds
      .filter((k) => k.startsWith('part'))
      .map((k) => Number(k.slice(-1)));
    const includeDictation = kinds.length === 0 || kinds.includes('dictation');
    const onlyDictation = kinds.length > 0 && selectedParts.length === 0;
    const owner = { user_id: userId, status: 'COMPLETED', isDeleted: { $ne: true } };
    const projection = (dictation: boolean) => ({
      _id: 0,
      session_id: dictation ? { $concat: ['dict_', { $toString: '$_id' }] } : { $toString: '$_id' },
      kind: dictation ? { $literal: 'dictation' } : { $concat: ['part', { $toString: '$metadata.toeic_part' }] },
      title: dictation ? { $ifNull: ['$saved_result.title', 'Dictation'] } : { $ifNull: ['$metadata.source_title', { $concat: ['Part ', { $toString: '$metadata.toeic_part' }] }] },
      score_percent: { $ifNull: ['$saved_result.score_percent', '$score_percent', 0] },
      correct_count: { $ifNull: ['$saved_result.correct_count', dictation ? '$correct_blanks' : '$correct_answers', 0] },
      total: { $ifNull: [dictation ? '$saved_result.total_blanks' : '$saved_result.total_questions', dictation ? '$total_blanks' : '$total_questions', 0] },
      total_time_seconds: { $ifNull: ['$saved_result.total_time_seconds', dictation ? '$total_time_seconds' : '$time_spent_seconds', 0] },
      completed_at: { $ifNull: ['$completed_at', '$saved_result.completed_at', '$updated_at', '$updatedAt', '$created_at'] },
      result_available: { $eq: [{ $type: '$saved_result' }, 'object'] },
    });
    const pipeline: any[] = [
      { $match: {
        ...owner, domain: 'LISTENING', exercise_type: { $in: Object.values(PART_EXERCISE_TYPES) },
        'metadata.toeic_part': selectedParts.length > 0 ? { $in: selectedParts } : { $in: [1, 2, 3, 4] },
        ...(onlyDictation ? { _id: { $in: [] } } : {}),
      } },
      { $set: { saved_result: { $ifNull: ['$metadata.listening_result', '$metadata.part1_result'] } } },
      { $project: projection(false) },
    ];
    if (includeDictation) pipeline.push({ $unionWith: {
      coll: 'dictation_attempts', pipeline: [
        { $match: owner },
        { $set: { saved_result: '$practice_state.result' } },
        { $project: projection(true) },
      ],
    } });
    pipeline.push(
      { $sort: { completed_at: -1, session_id: -1 } },
      { $facet: { items: [{ $skip: (page - 1) * limit }, { $limit: limit }], count: [{ $count: 'total' }] } },
    );
    const [result] = await this.connection.collection('practice_sessions').aggregate(pipeline).toArray();
    const total = result?.count[0]?.total || 0;
    return { items: result?.items || [], total, page, limit, total_pages: Math.ceil(total / limit) };
  }
  async get(kind: string, id: string, userId?: string) {
    const target = this.location(kind, id, userId),
      row = await target.collection.findOne(target.where);
    if (!row) throw new NotFoundException('Không tìm thấy phiên luyện tập');
    const draft =
      kind === 'dictation'
        ? row.practice_state?.draft
        : row.metadata?.listening_draft;
    return {
      revision: draft?.revision || 0,
      answers:
        draft?.answers || (kind === 'dictation' ? {} : row.answers || {}),
      current_index: draft?.current_index || 0,
      elapsed_seconds: draft?.elapsed_seconds || 0,
      audio_position: draft?.audio_position || 0,
      playback_speed: draft?.playback_speed || 1,
      group_elapsed: draft?.group_elapsed || {},
      status: row.status,
      result:
        kind === 'dictation'
          ? row.practice_state?.result || null
          : row.metadata?.listening_result ||
            row.metadata?.part1_result ||
            null,
    };
  }
  async save(
    kind: string,
    id: string,
    userId: string | undefined,
    dto: SaveListeningProgressDto,
  ) {
    const target = this.location(kind, id, userId),
      row = await target.collection.findOne(target.where);
    if (!row) throw new NotFoundException('Không tìm thấy phiên luyện tập');
    if (row.status !== 'IN_PROGRESS')
      throw new ConflictException('Phiên đã kết thúc, không thể lưu nháp');
    const draft =
      kind === 'dictation'
        ? row.practice_state?.draft
        : row.metadata?.listening_draft;
    const valid = new Set<string>();
    const keyGroups = new Map<string, number>();
    let groups = 0;
    if (kind === 'dictation') {
      const filter: any = {
        dictation_id: {
          $in: [row.dictation_id, new Types.ObjectId(row.dictation_id)],
        },
      };
      if (row.practice_state?.segment_ids)
        filter._id = {
          $in: row.practice_state.segment_ids.map(
            (value) => new Types.ObjectId(value),
          ),
        };
      const segments = await this.connection
        .collection('dictation_segments')
        .find(filter)
        .sort({ segment_index: 1 })
        .toArray();
      groups = segments.length;
      for (const [index, segment] of segments.entries())
        for (const blank of segment.blanks || []) {
          valid.add(`${segment.segment_index}_${blank.blank_index}`);
          keyGroups.set(`${segment.segment_index}_${blank.blank_index}`, index);
        }
    } else {
      groups = row.exercise_ids.length;
      const part = Number(kind.slice(-1));
      for (let i = 0; i < groups; i++)
        for (let q = 0; q < (part < 3 ? 1 : 3); q++) {
          valid.add(part < 3 ? String(i) : `${i}_${q}`);
          keyGroups.set(part < 3 ? String(i) : `${i}_${q}`, i);
        }
    }
    if (
      dto.current_index >= groups ||
      Object.entries(dto.answers).some(
        ([key, value]) =>
          !valid.has(key) ||
          typeof value !== 'string' ||
          value.length > 3000 ||
          (kind !== 'dictation' &&
            ![
              ...(kind === 'part2' ? ['A', 'B', 'C'] : ['A', 'B', 'C', 'D']),
              '__SKIPPED__',
            ].includes(value)),
      )
    )
      throw new BadRequestException('Đáp án/vị trí nháp không hợp lệ');
    const expected = dto.expected_revision;
    const groupElapsed = { ...(draft?.group_elapsed || {}) };
    for (const [key, value] of Object.entries(dto.answers)) {
      const index = keyGroups.get(key);
      const limit =
        kind === 'dictation'
          ? row.practice_state?.time_per_segment
          : row.metadata?.listening_policy?.groups[index]?.time_limit_seconds;
      if (
        !(kind === 'dictation' && isRelaxedDictation(row.difficulty)) &&
        limit &&
        (draft?.group_elapsed?.[index] || 0) >= limit &&
        value !== draft?.answers?.[key]
      )
        throw new ConflictException(
          'Đoạn/câu đã hết thời gian, không thể đổi đáp án',
        );
    }
    for (const [key, value] of Object.entries(dto.group_elapsed || {})) {
      if (
        !/^\d+$/.test(key) ||
        Number(key) >= groups ||
        !Number.isFinite(value) ||
        value < 0 ||
        value > 86400
      )
        throw new BadRequestException('Thời gian từng đoạn không hợp lệ');
      groupElapsed[key] = Math.max(groupElapsed[key] || 0, value);
    }
    if (kind === 'dictation') {
      for (const checked of row.segment_attempts || [])
        for (const answer of checked.answers || []) {
          const key = `${checked.segment_index}_${answer.blank_index}`;
          if (
            dto.answers[key] !== undefined &&
            dto.answers[key] !== answer.user_answer
          )
            throw new ConflictException(
              'Không thể sửa đáp án đoạn đã kiểm tra',
            );
          dto.answers[key] = answer.user_answer;
        }
    }
    const revision: any =
      expected === 0
        ? {
            $or: [
              { [`${target.path}.revision`]: 0 },
              { [`${target.path}.revision`]: { $exists: false } },
            ],
          }
        : { [`${target.path}.revision`]: expected };
    const next = {
      answers: dto.answers,
      current_index: dto.current_index,
      elapsed_seconds: Math.max(
        draft?.elapsed_seconds || 0,
        dto.elapsed_seconds,
      ),
      audio_position: dto.audio_position,
      playback_speed: dto.playback_speed,
      group_elapsed: groupElapsed,
      revision: expected + 1,
      updated_at: new Date(),
    };
    const parent = kind === 'dictation' ? 'practice_state' : 'metadata';
    const initialize = row[parent] == null;
    const write = await target.collection.updateOne(
      {
        ...target.where,
        status: 'IN_PROGRESS',
        ...revision,
        ...(initialize ? { [parent]: null } : {}),
      },
      {
        $set: initialize
          ? {
              [parent]: {
                [kind === 'dictation' ? 'draft' : 'listening_draft']: next,
              },
            }
          : { [target.path]: next },
        $currentDate: {
          [kind === 'dictation' ? 'updatedAt' : 'updated_at']: true,
        },
      },
    );
    if (!write.matchedCount)
      throw new ConflictException(
        'Phiên đã thay đổi ở nơi khác. Tải lại phiên trước khi tiếp tục.',
      );
    return next;
  }
}
