// Service làm giàu thông tin người tạo khóa học trực tiếp từ user-service tại API Gateway.
import { Injectable, Logger } from '@nestjs/common';
import { IncomingHttpHeaders } from 'http';
import { ApiGatewayService } from '@apps/api-gateway/src/api-gateway.service';

export interface PublicCreatorProfile {
  user_id: string;
  full_name: string;
  avatar_url: string;
  bio: string;
  role: string;
  email: string;
}

@Injectable()
export class CourseAuthorEnrichmentService {
  private readonly logger = new Logger(CourseAuthorEnrichmentService.name);

  constructor(private readonly apiGatewayService: ApiGatewayService) {}

  resolveRoleTitle(role?: string): string {
    const normalized = (role || '').toUpperCase();
    if (normalized === 'ADMIN') return 'Quản trị viên học thuật';
    if (normalized === 'INSTRUCTOR') return 'Giảng viên';
    if (normalized === 'MODERATOR') return 'Điều phối viên học thuật';
    return '';
  }

  async fetchCreatorProfiles(
    userIds: string[],
    headers?: IncomingHttpHeaders,
  ): Promise<Map<string, PublicCreatorProfile>> {
    const uniqueIds = Array.from(
      new Set(
        userIds
          .map((id) => (typeof id === 'string' ? id.trim() : ''))
          .filter(Boolean),
      ),
    );
    const resultMap = new Map<string, PublicCreatorProfile>();
    if (uniqueIds.length === 0) return resultMap;

    try {
      const response = await this.apiGatewayService.forwardRequest(
        'user',
        'POST',
        '/users/internal/public-profiles',
        { user_ids: uniqueIds },
        headers,
      );
      const rawList = Array.isArray(response)
        ? response
        : response &&
            typeof response === 'object' &&
            Array.isArray((response as { data?: unknown }).data)
          ? ((response as { data: unknown[] }).data)
          : [];

      for (const item of rawList) {
        if (!item || typeof item !== 'object') continue;
        const record = item as Partial<PublicCreatorProfile>;
        if (!record.user_id) continue;
        resultMap.set(record.user_id, {
          user_id: String(record.user_id),
          full_name: typeof record.full_name === 'string' ? record.full_name.trim() : '',
          avatar_url: typeof record.avatar_url === 'string' ? record.avatar_url.trim() : '',
          bio: typeof record.bio === 'string' ? record.bio.trim() : '',
          role: typeof record.role === 'string' ? record.role : '',
          email: typeof record.email === 'string' ? record.email.trim() : '',
        });
      }
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      this.logger.warn(`[CourseAuthorEnrichment] Failed to load creator profiles: ${message}`);
    }

    return resultMap;
  }

  private applyProfileToCourse(
    course: Record<string, unknown>,
    profileMap: Map<string, PublicCreatorProfile>,
  ): Record<string, unknown> {
    const authorId = typeof course.author_id === 'string' ? course.author_id.trim() : '';
    if (!authorId) return course;

    const profile = profileMap.get(authorId);
    if (!profile) return course;

    const existingTitle = typeof course.author_title === 'string' ? course.author_title.trim() : '';
    const existingName = typeof course.author_name === 'string' ? course.author_name.trim() : '';
    const existingAvatar = typeof course.author_avatar === 'string' ? course.author_avatar.trim() : '';
    const existingBio = typeof course.author_bio === 'string' ? course.author_bio.trim() : '';
    const existingEmail = typeof course.author_email === 'string' ? course.author_email.trim() : '';

    return {
      ...course,
      author_name: profile.full_name || existingName,
      author_avatar: profile.avatar_url || existingAvatar,
      author_email: profile.email || existingEmail,
      author_bio: profile.bio || existingBio,
      author_title: existingTitle || this.resolveRoleTitle(profile.role),
    };
  }

  private extractAuthorIds(payload: unknown): string[] {
    const ids: string[] = [];
    const collectFromRecord = (rec: unknown) => {
      if (!rec || typeof rec !== 'object') return;
      const obj = rec as Record<string, unknown>;
      if (typeof obj.author_id === 'string' && obj.author_id.trim()) {
        ids.push(obj.author_id.trim());
      }
      if (obj.course && typeof obj.course === 'object') {
        const inner = obj.course as Record<string, unknown>;
        if (typeof inner.author_id === 'string' && inner.author_id.trim()) {
          ids.push(inner.author_id.trim());
        }
      }
    };

    if (Array.isArray(payload)) {
      payload.forEach(collectFromRecord);
      return ids;
    }

    if (payload && typeof payload === 'object') {
      const obj = payload as Record<string, unknown>;
      collectFromRecord(obj);
      if (Array.isArray(obj.result)) {
        obj.result.forEach(collectFromRecord);
      }
      if (Array.isArray(obj.recommendations)) {
        obj.recommendations.forEach(collectFromRecord);
      }
    }

    return ids;
  }

  async enrichCourseResponse(
    response: unknown,
    headers?: IncomingHttpHeaders,
  ): Promise<unknown> {
    if (!response || typeof response !== 'object') return response;

    const isWrapped =
      !Array.isArray(response) &&
      'data' in (response as Record<string, unknown>) &&
      (response as Record<string, unknown>).data !== undefined &&
      typeof (response as Record<string, unknown>).data === 'object';

    const targetPayload = isWrapped
      ? (response as Record<string, unknown>).data
      : response;

    const authorIds = this.extractAuthorIds(targetPayload);
    if (authorIds.length === 0) return response;

    const profileMap = await this.fetchCreatorProfiles(authorIds, headers);
    if (profileMap.size === 0) return response;

    const transformPayload = (payload: unknown): unknown => {
      if (Array.isArray(payload)) {
        return payload.map((item) =>
          item && typeof item === 'object'
            ? this.applyProfileToCourse(item as Record<string, unknown>, profileMap)
            : item,
        );
      }

      if (!payload || typeof payload !== 'object') return payload;
      const obj = payload as Record<string, unknown>;

      if (Array.isArray(obj.result)) {
        return {
          ...obj,
          result: obj.result.map((item) =>
            item && typeof item === 'object'
              ? this.applyProfileToCourse(item as Record<string, unknown>, profileMap)
              : item,
          ),
        };
      }

      if (Array.isArray(obj.recommendations)) {
        return {
          ...obj,
          recommendations: obj.recommendations.map((item) =>
            item && typeof item === 'object'
              ? this.applyProfileToCourse(item as Record<string, unknown>, profileMap)
              : item,
          ),
        };
      }

      const enrichedTop = this.applyProfileToCourse(obj, profileMap);
      if (enrichedTop.course && typeof enrichedTop.course === 'object') {
        return {
          ...enrichedTop,
          course: this.applyProfileToCourse(
            enrichedTop.course as Record<string, unknown>,
            profileMap,
          ),
        };
      }
      return enrichedTop;
    };

    const enrichedPayload = transformPayload(targetPayload);
    if (isWrapped) {
      return {
        ...(response as Record<string, unknown>),
        data: enrichedPayload,
      };
    }
    return enrichedPayload;
  }
}
