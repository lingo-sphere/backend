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
      return true; // Để JwtAuthGuard xử lý 401
    }

    // 1. BYPASS CHO SUPER_ADMIN & TÀI KHOẢN ADMIN ĐẶC BIỆT
    if (user.role === 'SUPER_ADMIN' || user.role === 'ADMIN' || user.email === 'admin@gmail.com') {
      return true;
    }

    // 2. KIỂM TRA DECORATOR @Roles(...) TĨNH NẾU ĐƯỢC KHAI BÁO
    const requiredRoles = this.reflector.getAllAndOverride<UserRole[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (requiredRoles && requiredRoles.length > 0) {
      const hasRole = requiredRoles.includes(user.role as UserRole);
      if (!hasRole) {
        throw new ForbiddenException(`Quyền '${user.role}' không được phép thực hiện thao tác này. Yêu cầu quyền: ${requiredRoles.join(', ')}`);
      }
    }

    // 3. KIỂM TRA PERMISSION ĐỘNG (DYNAMIC ACL MATCHING QUA REDIS CACHE)
    if (this.redisService && this.httpService && this.configService) {
      const roleKey = user.role_id || user.role;
      if (roleKey) {
        const targetMethod = request.method;
        const targetPath = request.route?.path || request.path;

        // Bỏ qua các endpoint auth cơ bản
        if (targetPath?.startsWith('/auth') || targetPath?.startsWith('/api/auth')) {
          return true;
        }

        let permissions: any[] = [];
        const cacheKey = `role:permissions:${roleKey}`;

        // Đọc từ Redis Cache (< 1ms)
        const cached = await this.redisService.get(cacheKey);
        if (cached && typeof cached === 'string') {
          try {
            permissions = JSON.parse(cached);
          } catch {
            permissions = [];
          }
        } else {
          // Cache Miss: Gọi sang Auth Service lấy permissions
          try {
            const authHost = this.configService.get('AUTH_SERVICE_HOST', 'localhost');
            const authPort = this.configService.get('AUTH_SERVICE_PORT', 3001);
            const res = await firstValueFrom(
              this.httpService.get(`http://${authHost}:${authPort}/auth/roles/${roleKey}/permissions`),
            );
            permissions = res.data?.data || res.data || [];
            // Lưu vào Redis với TTL = 3600s (1 giờ)
            await this.redisService.set(cacheKey, JSON.stringify(permissions), 3600);
          } catch {
            permissions = [];
          }
        }

        if (permissions && permissions.length > 0) {
          const hasPermission = permissions.some((p: any) => {
            const apiPathMatches = p.api_path === targetPath ||
              targetPath?.endsWith(p.api_path) ||
              this.matchRoutePattern(p.api_path, targetPath);
            const methodMatches = p.method === targetMethod || p.method === '*';
            return apiPathMatches && methodMatches;
          });

          // Nếu có decorator @Roles mà đã pass thì cho qua, nếu chưa có @Roles mà không có dynamic permission thì kiểm tra
          if (requiredRoles && requiredRoles.length > 0) {
            return true;
          }

          // Nếu endpoint thuộc phân hệ quản trị mà role không có permission
          if (!hasPermission && (targetPath?.includes('/admin') || targetPath?.includes('/teacher'))) {
            throw new ForbiddenException(`Bạn không có quyền truy cập endpoint [${targetMethod} ${targetPath}]`);
          }
        }
      }
    }

    return true;
  }

  private matchRoutePattern(pattern: string, path: string): boolean {
    if (!pattern || !path) return false;
    const regexPattern = pattern.replace(/:[a-zA-Z0-9_]+/g, '[^/]+');
    const regex = new RegExp(`^${regexPattern}$`);
    return regex.test(path);
  }
}

