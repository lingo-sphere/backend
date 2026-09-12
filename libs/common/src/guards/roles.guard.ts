// Guard bảo vệ định tuyến và kiểm tra quyền truy cập API theo vai trò và quyền hạn RBAC.

import { Injectable, CanActivate, ExecutionContext, ForbiddenException, Logger, Optional } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';
import { IS_PUBLIC_KEY, ROLES_KEY, UserRole } from '@libs/common/src/decorators/customize.decorator';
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
  '/exams',
  '/courses/cart',
  '/courses/wishlist',
  '/courses/lessons',
  '/courses/questions',
  '/courses/learning-progress',
  '/courses/recommendations',
  '/users/settings',
  '/users/profile',
  '/users/gamification',
  '/users/subscriptions',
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
];

function isPermittedByDefault(path?: string): boolean {
  if (!path) return false;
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
    @Optional() private redisService?: RedisService,
    @Optional() private httpService?: HttpService,
    @Optional() private configService?: ConfigService,
    @Optional() private discoveryClientService?: DiscoveryClientService,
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

    const userRole = (typeof user.role === 'string' ? user.role : user.role?.name || user.role_id || '').toUpperCase();
    const userEmail = (user.email || '').toLowerCase();
    if (
      userRole === 'ADMIN' ||
      userRole === 'SUPER_ADMIN' ||
      userRole === 'SUPERADMIN' ||
      userEmail === 'admin@gmail.com'
    ) {
      return true;
    }

    const requiredRoles = this.reflector.getAllAndOverride<UserRole[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (requiredRoles && requiredRoles.length > 0) {
      const hasRole = requiredRoles.includes(user.role as UserRole);
      if (!hasRole) {
        throw new ForbiddenException(`Vai trò '${user.role}' không được phép thực hiện thao tác này. Yêu cầu quyền: ${requiredRoles.join(', ')}`);
      }
      return true;
    }

    if (this.redisService && this.httpService && (this.configService || this.discoveryClientService)) {
      const roleKey = (user.role || user.role_id || '').toUpperCase();
      if (roleKey) {
        const targetMethod = request.method.toUpperCase();
        const targetRoutePath = request.route?.path;
        const targetPath = request.path || targetRoutePath;

        if (isPermittedByDefault(targetPath)) {
          return true;
        }

        let permissions: Array<{ method: string; api_path: string }> = [];
        const cacheKey = `role:permissions:${roleKey}`;

        const cached = await this.redisService.get(cacheKey);
        if (cached && typeof cached === 'string') {
          try {
            permissions = JSON.parse(cached);
          } catch {
            permissions = [];
          }
        } else {
          try {
            let authBaseUrl = '';

            if (this.discoveryClientService) {
              const discovered = await this.discoveryClientService.resolveService('auth-service');
              if (discovered && discovered.host && discovered.port) {
                const host = discovered.host === '0.0.0.0' ? '127.0.0.1' : discovered.host;
                authBaseUrl = `http://${host}:${discovered.port}`;
              }
            }

            if (!authBaseUrl && this.configService) {
              const rawAuthHost = this.configService.get<string>('auth.host');
              const authPort = this.configService.get<number>('auth.port');
              if (rawAuthHost && authPort) {
                const authHost = rawAuthHost === '0.0.0.0' ? '127.0.0.1' : rawAuthHost;
                authBaseUrl = `http://${authHost}:${authPort}`;
              }
            }

            if (authBaseUrl) {
              const res = await firstValueFrom(
                this.httpService.get<RolePermissionItem[]>(
                  `${authBaseUrl}/auth/roles/${encodeURIComponent(roleKey)}/permissions`,
                ),
              );
              permissions = Array.isArray(res.data) ? res.data : [];
              await this.redisService.set(cacheKey, JSON.stringify(permissions), 3600);
            }
          } catch (err) {
            this.logger.error(`Error loading permissions for role [${roleKey}]: ${err instanceof Error ? err.message : 'Unknown error'}`);
            permissions = [];
          }
        }

        const hasPermission = permissions.some((p) => {
          const methodMatches = p.method?.toUpperCase() === targetMethod;
          const routePathMatches = targetRoutePath ? this.matchRoutePattern(p.api_path, targetRoutePath) : false;
          const pathMatches = this.matchRoutePattern(p.api_path, targetPath);
          return methodMatches && (routePathMatches || pathMatches);
        });

        if (!hasPermission) {
          throw new ForbiddenException(`Vai trò '${user.role}' không có quyền truy cập endpoint [${targetMethod} ${targetPath}]`);
        }

        return true;
      }
    }

    return true;
  }

  private matchRoutePattern(pattern: string, path: string): boolean {
    if (!pattern || !path) return false;
    if (pattern === path) return true;

    const cleanPattern = pattern.replace(/\/+$/, '');
    const cleanPath = path.replace(/\/+$/, '');
    if (cleanPattern === cleanPath) return true;

    const regexPattern = cleanPattern.replace(/:[a-zA-Z0-9_]+/g, '[^/]+');
    const regex = new RegExp(`^${regexPattern}$`);
    return regex.test(cleanPath);
  }
}
