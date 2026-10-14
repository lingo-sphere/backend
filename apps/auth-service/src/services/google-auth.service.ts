// Service xác thực tài khoản qua Google OAuth và giải mã token người dùng.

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
  private readonly allowedAudiences: string[];

  constructor(private readonly configService: ConfigService) {
    const webClientId = this.configService.getOrThrow<string>('google.clientId');
    const iosClientId = this.configService.get<string>('google.iosClientId');
    const androidClientId = this.configService.get<string>('google.androidClientId');

    this.allowedAudiences = [webClientId, iosClientId, androidClientId].filter(
      (id): id is string => Boolean(id),
    );
    this.client = new OAuth2Client(webClientId);
  }

  async verify(token: string): Promise<SocialUserProfile> {
    if (token.split('.').length === 3) {
      try {
        const ticket = await this.client.verifyIdToken({
          idToken: token,
          audience: this.allowedAudiences,
        });
        const payload = ticket.getPayload();
        if (payload && payload.email) {
          return {
            email: payload.email.toLowerCase().trim(),
            fullName: payload.name ?? '',
            avatarUrl: payload.picture ?? '',
            providerId: payload.sub,
          };
        }
      } catch {}
    }

    try {
      const response = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        throw new UnauthorizedException('Token Google không hợp lệ hoặc đã hết hạn');
      }

      const data = (await response.json()) as {
        sub: string;
        email?: string;
        name?: string;
        picture?: string;
      };

      if (!data || !data.email) {
        throw new UnauthorizedException('Token Google không hợp lệ hoặc thiếu thông tin Email');
      }

      return {
        email: data.email.toLowerCase().trim(),
        fullName: data.name ?? '',
        avatarUrl: data.picture ?? '',
        providerId: data.sub,
      };
    } catch (err: unknown) {
      if (err instanceof UnauthorizedException) {
        throw err;
      }
      const msg = err instanceof Error ? err.message : 'Xác thực Google thất bại';
      throw new UnauthorizedException(`Xác thực Google thất bại: ${msg}`);
    }
  }
}
