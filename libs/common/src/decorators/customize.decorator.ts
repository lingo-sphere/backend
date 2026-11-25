// Decorator tùy biến hỗ trợ trích xuất dữ liệu yêu cầu hoặc metadata.

import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';

export enum UserRole {
  STUDENT = 'STUDENT',
  INSTRUCTOR = 'INSTRUCTOR',
  ADMIN = 'ADMIN',
}

export interface IUser {
  _id: string;
  user_id: string;
  email: string;
  name?: string;
  role: UserRole | string;
  role_id?: string;
  session_id?: string;
}

export const IS_PUBLIC_KEY = 'isPublic';
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

export const SKIP_INTERNAL_SECRET_GUARD_KEY = 'skipInternalSecretGuard';
export const SkipInternalSecretGuard = () => SetMetadata(SKIP_INTERNAL_SECRET_GUARD_KEY, true);

export const RESPONSE_MESSAGE_KEY = 'responseMessage';
export const ResponseMessage = (message: string) => SetMetadata(RESPONSE_MESSAGE_KEY, message);

export const ROLES_KEY = 'roles';
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles);

export const User = createParamDecorator(
  (data: unknown, ctx: ExecutionContext): IUser => {
    const request = ctx.switchToHttp().getRequest();
    if (request.user) {
      return request.user;
    }
    const headers = request.headers;
    if (headers && headers['x-user-id']) {
      return {
        _id: String(headers['x-user-id']),
        user_id: String(headers['x-user-id']),
        email: String(headers['x-user-email'] || ''),
        role: (headers['x-user-role'] ? String(headers['x-user-role']) : UserRole.STUDENT) as UserRole,
      };
    }
    return request.user;
  },
);
