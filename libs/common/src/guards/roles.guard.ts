// Guard bảo vệ định tuyến và kiểm tra quyền truy cập API theo vai trò và quyền hạn RBAC.

import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Logger,
  Optional,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  IS_PUBLIC_KEY,
  ROLES_KEY,
  UserRole,
} from '@libs/common/src/decorators/customize.decorator';
import { isStaffRole } from '@libs/common/src/constants/rbac.constants';
import { RedisService } from '@libs/common/src/redis/redis.service';
import { DiscoveryClientService } from '@libs/config/src';

export interface RolePermissionItem {
  _id?: string;
  method: string;
  api_path: string;
  module?: string;
  name?: string;
}

const PERMITTED_PREFIXES = [
  '/auth',
  '/progress',
  '/ai',
  '/notifications',
  '/practice',
  '/vocabulary',
  '/exams/attempts',
  '/exams/profile/my',
  '/courses/cart',
  '/courses/wishlist',
  '/courses/learning-progress',
  '/courses/recommendations',
  '/users/settings',
  '/users/profile',
  '/users/gamification',
  '/users/subscriptions',
  '/users/achievements',
  '/users/behavior',
  '/users/support',
  '/community/eligibility',
  '/community/room',
  '/community/messages',
  '/media',
];

const PERMITTED_SUBPATHS = [
  '/qna',
  '/notes',
  '/reviews',
  '/enroll',
  '/complete',
  '/quiz/submit',
  '/start',
];

const RESTRICTED_SUBPATHS = ['/teacher', '/simulate', '/admin'];

const FLASHCARD_DECK_WRITE_ROUTES = new Set([
  '/vocabulary/flashcards/decks',
  '/vocabulary/flashcards/decks/:id',
  '/vocabulary/flashcards/decks/:deckId/cards',
  '/vocabulary/flashcards/decks/:deckId/cards/:cardId',
]);

function isPermittedByDefault(path?: string, method?: string): boolean {
  if (!path) return false;
  if (RESTRICTED_SUBPATHS.some((sub) => path.includes(sub))) {
    return false;
  }
  if (path.startsWith('/courses/lessons')) {
    if (method === 'GET') {
      return true;
    }
    return path.endsWith('/complete') || path.endsWith('/quiz/submit');
  }
  if (path.startsWith('/courses/questions') && method && method !== 'GET') {
    return false;
  }
  if (method === 'GET' && /^\/exams\/[^/]+\/active\/?$/.test(path)) {
    return true;
  }
  return (
    PERMITTED_PREFIXES.some((prefix) => path.startsWith(prefix)) ||
    PERMITTED_SUBPATHS.some((sub) => path.includes(sub))
  );
}

@Injectable()
export class RolesGuard implements CanActivate {
  private readonly logger = new Logger(RolesGuard.name);

  constructor(
    private reflector: Reflector,
    @Optional() private discoveryClientService?: DiscoveryClientService,
    @Optional() private redisService?: RedisService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const { user } = request;

    if (!user) {
      return false;
    }

    const userRole = (
      typeof user.role === 'string' ? user.role : ''
    ).toUpperCase();
    if (userRole === 'ADMIN') {
      return true;
    }

    const targetMethod = String(request.method || 'GET').toUpperCase();
    const targetRoutePath =
      typeof request.route?.path === 'string' ? request.route.path : undefined;
    const targetPath =
      typeof request.path === 'string' && request.path
        ? request.path
        : targetRoutePath;

    const isRolePermissionsLookup =
      targetMethod === 'GET' &&
      (targetRoutePath === '/roles/:roleIdOrName/permissions' ||
        /^\/roles\/[^/]+\/permissions\/?$/.test(targetPath || ''));

    if (isRolePermissionsLookup) {
      const requestedRole = decodeURIComponent(
        String(request.params?.roleIdOrName || ''),
      ).toUpperCase();
      const ownRoleId = String(user.role_id || '').toUpperCase();
      if (
        requestedRole === userRole ||
        (ownRoleId && requestedRole === ownRoleId)
      ) {
        return true;
      }
      throw new ForbiddenException(
        'Bạn chỉ được phép xem danh sách quyền của chính vai trò của mình',
      );
    }

    const requiredRoles = this.reflector.getAllAndOverride<UserRole[]>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );

    const hasRequiredRolesDecorator = Boolean(
      requiredRoles && requiredRoles.length > 0,
    );
    if (hasRequiredRolesDecorator) {
      const normalizedRequired = requiredRoles.map((r) =>
        String(r).toUpperCase(),
      );
      const isAdminOnlyRoute =
        normalizedRequired.length > 0 &&
        normalizedRequired.every((r) => r === UserRole.ADMIN);
      const isDelegatableStaffRoute = normalizedRequired.includes(
        UserRole.INSTRUCTOR,
      );
      const rolePassesDecorator =
        normalizedRequired.includes(userRole) ||
        (!isAdminOnlyRoute && isDelegatableStaffRoute && isStaffRole(userRole));

      if (!rolePassesDecorator) {
        throw new ForbiddenException(
          `Vai trò '${
            user.role
          }' không được phép thực hiện thao tác này. Yêu cầu quyền: ${requiredRoles.join(
            ', ',
          )}`,
        );
      }
    }

    if (this.discoveryClientService) {
      const roleKey = user.role_id || userRole;
      if (roleKey) {
        const isNonAdminStaff = userRole !== UserRole.ADMIN && isStaffRole(userRole);
        const isStaffViewingOtherProfile =
          isNonAdminStaff &&
          targetMethod === 'GET' &&
          (targetRoutePath === '/users/profile/:userId' ||
            /^\/users\/profile\/[^/]+\/?$/.test(targetPath || '')) &&
          Boolean(
            request.params?.userId && request.params.userId !== user.user_id,
          );

        const isStaffCommunityDelete =
          isNonAdminStaff &&
          targetMethod === 'DELETE' &&
          (targetRoutePath === '/community/messages/:id' ||
            /^\/community\/messages\/[^/]+\/?$/.test(targetPath || ''));

        const isStaffFlashcardWrite =
          isNonAdminStaff &&
          ['POST', 'PUT', 'DELETE'].includes(targetMethod) &&
          ((targetRoutePath &&
            FLASHCARD_DECK_WRITE_ROUTES.has(targetRoutePath)) ||
            /^\/vocabulary\/flashcards\/decks(\/[^/]+(\/cards(\/[^/]+)?)?)?\/?$/.test(
              targetPath || '',
            ));

        const mustCheckDynamicPermission =
          hasRequiredRolesDecorator ||
          isStaffViewingOtherProfile ||
          isStaffCommunityDelete ||
          isStaffFlashcardWrite;

        if (
          !mustCheckDynamicPermission &&
          isPermittedByDefault(targetPath, targetMethod)
        ) {
          return true;
        }

        const permissions = await this.loadRolePermissions(roleKey);
        const hasPermission = this.hasMatchingPermission(
          permissions,
          targetMethod,
          targetRoutePath,
          targetPath,
          isStaffViewingOtherProfile,
        );

        if (!hasPermission) {
          throw new ForbiddenException(
            `Vai trò '${user.role}' không có quyền truy cập endpoint [${targetMethod} ${targetPath}]`,
          );
        }

        return true;
      }
    }

    throw new ForbiddenException('Permission verification unavailable');
  }

  private async loadRolePermissions(
    roleKey: string,
  ): Promise<RolePermissionItem[]> {
    const cacheKey = `role:permissions:${roleKey}`;
    if (this.redisService) {
      const cached = await this.redisService.get<unknown>(cacheKey).catch(() => null);
      if (Array.isArray(cached)) {
        return cached as RolePermissionItem[];
      }
      if (typeof cached === 'string') {
        try {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed)) {
            return parsed as RolePermissionItem[];
          }
        } catch {
          this.logger.warn(`Invalid cached permissions format for role [${roleKey}]`);
        }
      }
    }

    try {
      const res = await this.discoveryClientService?.callService<
        RolePermissionItem[]
      >(
        'auth-service',
        `/auth/roles/${encodeURIComponent(roleKey)}/permissions`,
        { timeout: 3000 },
      );
      const permissions = Array.isArray(res) ? res : [];
      if (this.redisService) {
        await this.redisService
          .set(cacheKey, JSON.stringify(permissions), 300)
          .catch(() => null);
      }
      return permissions;
    } catch (err) {
      this.logger.error(
        `Error loading permissions for role [${roleKey}]: ${
          err instanceof Error ? err.message : 'Unknown error'
        }`,
      );
      return [];
    }
  }

  private hasMatchingPermission(
    permissions: RolePermissionItem[],
    targetMethod: string,
    targetRoutePath?: string,
    targetPath?: string,
    allowLearnerListForProfile?: boolean,
  ): boolean {
    const directMatch = permissions.some((p) => {
      const methodMatches = p.method?.toUpperCase() === targetMethod;
      const routePathMatches = targetRoutePath
        ? this.matchRoutePattern(p.api_path, targetRoutePath, true)
        : false;
      const pathMatches =
        !targetRoutePath && targetPath
          ? this.matchRoutePattern(p.api_path, targetPath)
          : false;
      return methodMatches && (routePathMatches || pathMatches);
    });

    if (directMatch) {
      return true;
    }

    if (allowLearnerListForProfile) {
      return permissions.some(
        (p) =>
          p.method?.toUpperCase() === 'GET' &&
          this.matchRoutePattern(p.api_path, '/users/admin/users'),
      );
    }

    return false;
  }

  private matchRoutePattern(
    pattern: string,
    path: string,
    isRouteTemplate = false,
  ): boolean {
    if (!pattern || !path) return false;
    if (pattern === path) return true;

    const cleanPattern = pattern.replace(/\/+$/, '');
    const cleanPath = path.replace(/\/+$/, '');
    if (cleanPattern === cleanPath) return true;

    if (isRouteTemplate) {
      const segments = cleanPattern.split('/');
      const targetSegments = cleanPath.split('/');
      return (
        segments.length === targetSegments.length &&
        segments.every(
          (segment, index) =>
            segment === targetSegments[index] ||
            (segment.startsWith(':') && targetSegments[index].startsWith(':')),
        )
      );
    }

    const regexPattern = cleanPattern
      .split('/')
      .map((segment) =>
        segment.startsWith(':')
          ? '[^/]+'
          : segment.replace(
              /[^a-zA-Z0-9_-]/g,
              (match) => String.fromCharCode(92) + match,
            ),
      )
      .join('/');
    const regex = new RegExp(`^${regexPattern}$`);
    return regex.test(cleanPath);
  }
}
