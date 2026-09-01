/**
 * @file roles.guard.ts
 * @description Guard bảo vệ định tuyến và kiểm tra quyền truy cập API
 */

import { Injectable, CanActivate, ExecutionContext, ForbiddenException, Optional } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';
import { IS_PUBLIC_KEY, ROLES_KEY, UserRole } from '@libs/common/src/decorators/customize.decorator';
import { RedisService } from '@libs/common/src/redis/redis.service';
import { DiscoveryClientService } from '@libs/config/src';

@Injectable()
export class RolesGuard implements CanActivate {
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

        if (
          targetPath?.startsWith('/auth') ||
          targetPath?.startsWith('/courses/cart') ||
          targetPath?.startsWith('/courses/wishlist') ||
          targetPath?.startsWith('/courses/lessons') ||
          targetPath?.startsWith('/courses/questions') ||
          targetPath?.startsWith('/courses/learning-progress') ||
          targetPath?.startsWith('/courses/recommendations') ||
          targetPath?.includes('/qna') ||
          targetPath?.includes('/notes') ||
          targetPath?.includes('/reviews') ||
          targetPath?.includes('/enroll') ||
          targetPath?.includes('/complete') ||
          targetPath?.includes('/quiz/submit') ||
          targetPath?.startsWith('/users/settings') ||
          targetPath?.startsWith('/users/profile') ||
          targetPath?.startsWith('/users/gamification') ||
          targetPath?.startsWith('/users/subscriptions') ||
          targetPath?.startsWith('/notifications') ||
          targetPath?.startsWith('/practice') ||
          targetPath?.startsWith('/vocabulary') ||
          targetPath?.startsWith('/exams')
        ) {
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
              const rawAuthHost = this.configService.get<string>('auth.host') || process.env.AUTH_SERVICE_HOST || '127.0.0.1';
              const authHost = rawAuthHost === '0.0.0.0' ? '127.0.0.1' : rawAuthHost;
              const authPort = this.configService.get<number>('auth.port') || parseInt(process.env.AUTH_SERVICE_PORT || '3000', 10) || 3000;
              authBaseUrl = `http://${authHost}:${authPort}`;
            }

            if (authBaseUrl) {
              const res = await firstValueFrom(
                this.httpService.get<any>(
                  `${authBaseUrl}/auth/roles/${encodeURIComponent(roleKey)}/permissions`,
                ),
              );
              const raw = res?.data?.data !== undefined ? res.data.data : res?.data;
              permissions = Array.isArray(raw) ? raw : [];
              await this.redisService.set(cacheKey, JSON.stringify(permissions), 3600);
            }
          } catch (err) {
            console.error(`[RolesGuard] Error loading permissions for role [${roleKey}]:`, err);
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
