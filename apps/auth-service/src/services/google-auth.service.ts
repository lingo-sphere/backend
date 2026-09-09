/**
 * @file google-auth.service.ts
 * @description Service xử lý các logic nghiệp vụ chính cho dịch vụ google-auth
 */

import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OAuth2Client } from 'google-auth-library';

export interface SocialUserProfile {
  email: string;
  fullName: string;
  avatarUrl: string;
  providerId: string;
}

@Injectable()
export class GoogleAuthService {
  private readonly client: OAuth2Client;
  private readonly clientId: string;

  constructor(private readonly configService: ConfigService) {
    this.clientId = this.configService.getOrThrow<string>('google.clientId');
    this.client = new OAuth2Client(this.clientId);
  }

  async verify(idToken: string): Promise<SocialUserProfile> {
    try {
      const ticket = await this.client.verifyIdToken({
        idToken,
        audience: this.clientId,
      });
      const payload = ticket.getPayload();
      if (!payload || !payload.email) {
        throw new UnauthorizedException('Token Google không hợp lệ hoặc thiếu thông tin Email');
      }

      return {
        email: payload.email.toLowerCase().trim(),
        fullName: payload.name,
        avatarUrl: payload.picture,
        providerId: payload.sub,
      };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Xác thực Google thất bại';
      throw new UnauthorizedException(`Xác thực Google thất bại: ${msg}`);
    }
  }
}
