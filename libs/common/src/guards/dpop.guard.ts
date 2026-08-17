import { Injectable, CanActivate, ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import * as jwt from 'jsonwebtoken';
import { DPoPUtil } from '@libs/common/src/utils/dpop.util';
import { RedisService } from '@libs/common/src/redis/redis.service';
import { REQUIRE_DPOP_KEY } from '@libs/common/src/decorators/customize.decorator';

@Injectable()
export class DPoPGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly redisService: RedisService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isRequireDPoP = this.reflector.getAllAndOverride<boolean>(REQUIRE_DPOP_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    const request = context.switchToHttp().getRequest<Request>();
    const dpopHeader = request.headers['dpop'] as string;
    const authHeader = request.headers['authorization'] as string;

    if (isRequireDPoP && !dpopHeader) {
      throw new UnauthorizedException('Route này yêu cầu đính kèm DPoP Proof Header');
    }

    if (dpopHeader || (authHeader && authHeader.startsWith('DPoP '))) {
      const accessToken = authHeader && authHeader.startsWith('DPoP ') ? authHeader.substring(5).trim() : undefined;

      const verified = await DPoPUtil.verifyDPoPProof(
        dpopHeader,
        request.method,
        request.originalUrl || request.url,
        accessToken,
      );

      if (accessToken) {
        const decodedToken: any = jwt.decode(accessToken);
        if (decodedToken && decodedToken.cnf && decodedToken.cnf.jkt) {
          if (decodedToken.cnf.jkt !== verified.jkt) {
            throw new UnauthorizedException('DPoP Thumbprint Mismatch: Access Token không thuộc sở hữu của thiết bị này (Phát hiện Token bị lấy trộm)');
          }
        }
      }

      const jtiKey = `dpop:jti:${verified.jti}`;
      const isReplayed = await this.redisService.get(jtiKey);
      if (isReplayed) {
        throw new UnauthorizedException('Phát hiện tấn công phát lại DPoP Proof (jti đã được sử dụng)');
      }

      await this.redisService.set(jtiKey, true, 300);
      (request as any).dpop = verified;
      console.log(`🛡️ [DPoP VERIFIED] Route [${request.method}] ${request.url} - Thumbprint [${verified.jkt}]`);
      return true;
    }

    return true;
  }
}
