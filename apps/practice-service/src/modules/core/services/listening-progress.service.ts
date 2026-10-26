import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { Connection, Types } from 'mongoose';
import { SaveListeningProgressDto } from '../dto/listening-progress.dto';
import { ownedPartSession, PART_EXERCISE_TYPES } from './listening-part-submit';

@Injectable()
export class ListeningProgressService {
  constructor(@InjectConnection() private readonly connection: Connection) {}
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
        .toArray();
      groups = segments.length;
      for (const segment of segments)
        for (const blank of segment.blanks || [])
          valid.add(`${segment.segment_index}_${blank.blank_index}`);
    } else {
      groups = row.exercise_ids.length;
      const part = Number(kind.slice(-1));
      for (let i = 0; i < groups; i++)
        for (let q = 0; q < (part < 3 ? 1 : 3); q++)
          valid.add(part < 3 ? String(i) : `${i}_${q}`);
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
        $currentDate: { [kind === 'dictation' ? 'updatedAt' : 'updated_at']: true },
      },
    );
    if (!write.matchedCount)
      throw new ConflictException(
        'Phiên đã thay đổi ở nơi khác. Tải lại phiên trước khi tiếp tục.',
      );
    return next;
  }
}
