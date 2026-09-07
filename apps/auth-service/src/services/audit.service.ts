/**
 * @file audit.service.ts
 * @description Service ghi nhận nhật ký kiểm toán hành vi người dùng trong hệ thống xác thực
 */

import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import {
  AuthAuditAction,
  AuthAuditLog,
  AuthAuditLogDocument,
} from '@apps/auth-service/src/schemas/auth-audit-log.schema';

@Injectable()
export class AuditService {
  constructor(
    @InjectModel(AuthAuditLog.name) private authAuditLogModel: Model<AuthAuditLogDocument>,
  ) {}

  async logAudit(accountId: string, action: AuthAuditAction, ipAddress?: string, userAgent?: string): Promise<void> {
    await this.authAuditLogModel.create({
      account_id: accountId,
      action,
      ip_address: ipAddress,
      user_agent: userAgent,
    });
  }
}
