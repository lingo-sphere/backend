// Tiện ích quản lý khóa chỉnh sửa (Redis TTL + heartbeat) chống xung đột giữa Admin chỉnh sửa đề và Học viên đang làm bài.

import { ConflictException } from '@nestjs/common';
import { RedisService } from '@libs/common/src/redis/redis.service';

export const ASSESSMENT_EDIT_LOCK_TTL_SECONDS = 90;

export const ASSESSMENT_BEING_EDITED_MESSAGE =
  'Bài thi này chưa sẵn sàng vì đang được chỉnh sửa bởi quản trị viên. Vui lòng thử lại sau.';

export function buildActiveLearnersBlockMessage(
  count: number,
  resourceLabel = 'bài kiểm tra này',
): string {
  return `Đang có ${count} học viên làm ${resourceLabel} nên không được chỉnh sửa. Vui lòng chờ học viên hoàn thành.`;
}

export function buildOtherEditorBlockMessage(editorName?: string): string {
  const who = editorName?.trim() ? ` (${editorName.trim()})` : '';
  return `Bài thi này đang được chỉnh sửa bởi quản trị viên khác${who}. Vui lòng thử lại sau.`;
}

export interface AssessmentEditorInfo {
  editor_id: string;
  editor_name?: string;
  editor_email?: string;
}

export interface AssessmentEditLockPayload {
  editor_id: string;
  editor_name?: string;
  editor_email?: string;
  resource_type: 'EXAM' | 'COURSE_TEST';
  resource_id: string;
  scope: string;
  locked_at: string;
  expires_at: string;
}

export function examEditLockKey(examId: string): string {
  return `assessment:edit-lock:exam:${examId}`;
}

export function normalizeCourseLockScope(
  scope?: string,
  moduleId?: string,
  testType?: string,
): string {
  const raw = String(scope || '').trim();
  if (raw === 'all' || raw === 'final') return raw;
  if (raw.startsWith('module:')) return raw;
  if (raw.startsWith('mod_challenge_')) {
    return `module:${raw.replace('mod_challenge_', '')}`;
  }
  if (raw.startsWith('course_final_')) return 'final';
  if (raw) return `module:${raw}`;

  const normalizedType = String(testType || '').trim().toLowerCase();
  if (normalizedType === 'final-test' || normalizedType === 'final') {
    return 'final';
  }
  const mod = String(moduleId || '').trim();
  if (mod && mod !== 'final') {
    return `module:${mod}`;
  }
  return 'all';
}

export function courseTestEditLockKey(courseId: string, scope: string): string {
  return `assessment:edit-lock:course:${courseId}:${scope}`;
}

function parseLock(raw: unknown): AssessmentEditLockPayload | null {
  if (!raw) return null;
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw) as AssessmentEditLockPayload;
      return parsed && typeof parsed === 'object' && parsed.editor_id ? parsed : null;
    } catch {
      return null;
    }
  }
  if (typeof raw === 'object' && 'editor_id' in (raw as Record<string, unknown>)) {
    return raw as AssessmentEditLockPayload;
  }
  return null;
}

export async function getExamEditLock(
  redisService: RedisService,
  examId: string,
): Promise<AssessmentEditLockPayload | null> {
  if (!examId) return null;
  const raw = await redisService.get<AssessmentEditLockPayload>(examEditLockKey(examId));
  return parseLock(raw);
}

export async function getExamEditLocksMap(
  redisService: RedisService,
  examIds: string[],
): Promise<Map<string, AssessmentEditLockPayload>> {
  const result = new Map<string, AssessmentEditLockPayload>();
  const uniqueIds = Array.from(new Set(examIds.filter(Boolean)));
  if (uniqueIds.length === 0) return result;
  try {
    const keys = uniqueIds.map((id) => examEditLockKey(id));
    const values = await redisService.getClient().mget(...keys);
    values.forEach((raw, idx) => {
      const parsed = parseLock(raw);
      if (parsed) result.set(uniqueIds[idx], parsed);
    });
  } catch {
    // Nếu Redis tạm lỗi thì không làm sập danh sách đề thi
  }
  return result;
}

export async function acquireExamEditLock(
  redisService: RedisService,
  examId: string,
  editor: AssessmentEditorInfo,
  ttlSeconds = ASSESSMENT_EDIT_LOCK_TTL_SECONDS,
): Promise<AssessmentEditLockPayload> {
  const key = examEditLockKey(examId);
  const existing = await getExamEditLock(redisService, examId);
  if (existing && existing.editor_id !== editor.editor_id) {
    throw new ConflictException({
      code: 'EXAM_BEING_EDITED_BY_OTHER',
      message: buildOtherEditorBlockMessage(existing.editor_name || existing.editor_email),
      edit_lock: existing,
    });
  }
  const now = new Date();
  const payload: AssessmentEditLockPayload = {
    editor_id: editor.editor_id,
    editor_name: editor.editor_name,
    editor_email: editor.editor_email,
    resource_type: 'EXAM',
    resource_id: examId,
    scope: 'exam',
    locked_at: existing?.locked_at || now.toISOString(),
    expires_at: new Date(now.getTime() + ttlSeconds * 1000).toISOString(),
  };
  await redisService.set(key, payload, ttlSeconds);
  return payload;
}

export async function releaseExamEditLock(
  redisService: RedisService,
  examId: string,
  editorId?: string,
): Promise<{ released: boolean }> {
  const existing = await getExamEditLock(redisService, examId);
  if (!existing) return { released: true };
  if (editorId && existing.editor_id !== editorId) {
    return { released: false };
  }
  await redisService.del(examEditLockKey(examId));
  return { released: true };
}

export async function getCourseTestEditLock(
  redisService: RedisService,
  courseId: string,
  moduleId?: string,
  testType?: string,
): Promise<AssessmentEditLockPayload | null> {
  if (!courseId) return null;
  const specificScope = normalizeCourseLockScope(undefined, moduleId, testType);
  const keys =
    specificScope === 'all'
      ? [courseTestEditLockKey(courseId, 'all')]
      : [
          courseTestEditLockKey(courseId, specificScope),
          courseTestEditLockKey(courseId, 'all'),
        ];
  try {
    const values = await redisService.getClient().mget(...keys);
    for (const raw of values) {
      const parsed = parseLock(raw);
      if (parsed) return parsed;
    }
  } catch {
    // Non-fatal fallback
  }
  return null;
}

export interface CourseTestEditLocksSummary {
  all: boolean;
  final: boolean;
  modules: Record<string, boolean>;
  locks: Record<string, AssessmentEditLockPayload>;
}

export async function getCourseTestEditLocksSummary(
  redisService: RedisService,
  courseId: string,
  moduleIds: string[] = [],
): Promise<CourseTestEditLocksSummary> {
  const uniqueModIds = Array.from(new Set(moduleIds.filter(Boolean)));
  const scopes = ['all', 'final', ...uniqueModIds.map((id) => `module:${id}`)];
  const keys = scopes.map((scope) => courseTestEditLockKey(courseId, scope));

  const summary: CourseTestEditLocksSummary = {
    all: false,
    final: false,
    modules: {},
    locks: {},
  };

  try {
    const values = await redisService.getClient().mget(...keys);
    values.forEach((raw, idx) => {
      const parsed = parseLock(raw);
      const scope = scopes[idx];
      if (!parsed) return;
      summary.locks[scope] = parsed;
      if (scope === 'all') {
        summary.all = true;
      } else if (scope === 'final') {
        summary.final = true;
      } else if (scope.startsWith('module:')) {
        summary.modules[scope.slice('module:'.length)] = true;
      }
    });
  } catch {
    // Non-fatal fallback
  }
  return summary;
}

export async function acquireCourseTestEditLock(
  redisService: RedisService,
  courseId: string,
  scope: string,
  editor: AssessmentEditorInfo,
  ttlSeconds = ASSESSMENT_EDIT_LOCK_TTL_SECONDS,
): Promise<AssessmentEditLockPayload> {
  const normalizedScope = normalizeCourseLockScope(scope);
  // Kiểm tra xung đột: nếu đang có admin khác giữ khóa cùng scope hoặc khóa toàn khóa học ('all')
  const scopesToCheck =
    normalizedScope === 'all' ? ['all'] : [normalizedScope, 'all'];
  const keysToCheck = scopesToCheck.map((s) => courseTestEditLockKey(courseId, s));
  try {
    const existingVals = await redisService.getClient().mget(...keysToCheck);
    for (const raw of existingVals) {
      const existing = parseLock(raw);
      if (existing && existing.editor_id !== editor.editor_id) {
        throw new ConflictException({
          code: 'COURSE_TEST_BEING_EDITED_BY_OTHER',
          message: buildOtherEditorBlockMessage(
            existing.editor_name || existing.editor_email,
          ),
          edit_lock: existing,
        });
      }
    }
  } catch (err) {
    if (err instanceof ConflictException) throw err;
  }

  const key = courseTestEditLockKey(courseId, normalizedScope);
  const existingSelf = parseLock(await redisService.get<AssessmentEditLockPayload>(key));
  const now = new Date();
  const payload: AssessmentEditLockPayload = {
    editor_id: editor.editor_id,
    editor_name: editor.editor_name,
    editor_email: editor.editor_email,
    resource_type: 'COURSE_TEST',
    resource_id: courseId,
    scope: normalizedScope,
    locked_at: existingSelf?.locked_at || now.toISOString(),
    expires_at: new Date(now.getTime() + ttlSeconds * 1000).toISOString(),
  };
  await redisService.set(key, payload, ttlSeconds);
  return payload;
}

export async function releaseCourseTestEditLock(
  redisService: RedisService,
  courseId: string,
  scope: string,
  editorId?: string,
): Promise<{ released: boolean }> {
  const normalizedScope = normalizeCourseLockScope(scope);
  const key = courseTestEditLockKey(courseId, normalizedScope);
  const existing = parseLock(await redisService.get<AssessmentEditLockPayload>(key));
  if (!existing) return { released: true };
  if (editorId && existing.editor_id !== editorId) {
    return { released: false };
  }
  await redisService.del(key);
  return { released: true };
}
