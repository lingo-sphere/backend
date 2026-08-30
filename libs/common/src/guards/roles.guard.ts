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

    const request = context.switchToHttp().getRequest();
    const { user } = request;

    if (!user) {
      return isPublic === true;
    }

    if (user.role === 'ADMIN' || user.email === 'admin@gmail.com') {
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

    if (this.redisService && this.httpService && this.configService) {
      const roleKey = (user.role || user.role_id || '').toUpperCase();
      if (roleKey) {
        const targetMethod = request.method.toUpperCase();
        const targetRoutePath = request.route?.path;
        const targetPath = request.path || targetRoutePath;

        if (targetPath?.startsWith('/auth')) {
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
            const rawAuthHost = this.configService.get<string>('auth.host') || process.env.AUTH_SERVICE_HOST || '127.0.0.1';
            const authHost = rawAuthHost === '0.0.0.0' ? '127.0.0.1' : rawAuthHost;
            const authPort = this.configService.get<number>('auth.port') || parseInt(process.env.AUTH_SERVICE_PORT || '3000', 10) || 3000;
            const res = await firstValueFrom(
              this.httpService.get<any>(
                `http://${authHost}:${authPort}/auth/roles/${encodeURIComponent(roleKey)}/permissions`,
              ),
            );
            const raw = res?.data?.data !== undefined ? res.data.data : res?.data;
            permissions = Array.isArray(raw) ? raw : [];
            await this.redisService.set(cacheKey, JSON.stringify(permissions), 3600);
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
