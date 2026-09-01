/**
 * @file local-auth.guard.ts
 * @description Guard bảo vệ định tuyến và kiểm tra quyền truy cập API
 */

import { Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

@Injectable()
export class LocalAuthGuard extends AuthGuard('local') {}
