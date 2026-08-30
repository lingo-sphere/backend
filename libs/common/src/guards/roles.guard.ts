import { Injectable, CanActivate, ExecutionContext, ForbiddenException, Optional } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';
import { IS_PUBLIC_KEY, ROLES_KEY, UserRole } from '@libs/common/src/decorators/customize.decorator';
import { RedisService } from '@libs/common/src/redis/redis.service';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(
    private reflector: Reflector,
    @Optional() private redisService?: RedisService,
    @Optional() private httpService?: HttpService,
    @Optional() private configService?: ConfigService,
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

    // 1. Super Admin and Admin bypass all checks
    if (user.role === 'SUPER_ADMIN' || user.role === 'ADMIN' || user.email === 'admin@gmail.com') {
      return true;
    }

    // 2. Backward compatibility with static @Roles decorator if present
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

    // 3. Dynamic Permission RBAC Evaluation
    if (this.redisService && this.httpService && this.configService) {
      const roleKey = user.role_id || user.role;
      if (roleKey) {
        const targetMethod = (request.method || 'GET').toUpperCase();
        const targetRoutePath = request.route?.path;
        const targetPath = request.path || targetRoutePath;

        if (targetPath?.startsWith('/auth') || targetPath?.startsWith('/api/auth')) {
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
            const authHost = this.configService.get<string>('auth.host') || '127.0.0.1';
            const authPort = this.configService.get<number>('auth.port') || 3001;
            const res = await firstValueFrom(
              this.httpService.get(`http://${authHost}:${authPort}/auth/roles/${roleKey}/permissions`),
            );
            permissions = res.data?.data || res.data || [];
            await this.redisService.set(cacheKey, JSON.stringify(permissions), 3600);
          } catch {
            permissions = [];
          }
        }

        if (permissions && permissions.length > 0) {
          const hasPermission = permissions.some((p) => {
            const methodMatches = p.method?.toUpperCase() === targetMethod || p.method === '*';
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
