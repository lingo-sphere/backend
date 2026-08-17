import { calculateJwkThumbprint } from 'jose';
import * as crypto from 'crypto';
import * as jwt from 'jsonwebtoken';
import { UnauthorizedException } from '@nestjs/common';

export interface DPoPHeader {
  typ: string;
  alg: string;
  jwk: any;
}

export interface DPoPPayload {
  jti: string;
  htm: string;
  htu: string;
  iat: number;
  ath?: string;
}

export class DPoPUtil {
  /**
   * Tính toán JWK Thumbprint (jkt) theo chuẩn RFC 7638 bằng thư viện 'jose'
   */
  static async computeJwkThumbprint(jwk: any): Promise<string> {
    if (!jwk || !jwk.kty) {
      throw new UnauthorizedException('Invalid JWK in DPoP Proof header');
    }
    try {
      return await calculateJwkThumbprint(jwk, 'sha256');
    } catch (err: any) {
      throw new UnauthorizedException(`Failed to calculate JWK thumbprint: ${err.message}`);
    }
  }

  /**
   * Tính toán Access Token Hash (ath) bằng SHA-256 base64url
   */
  static computeAccessTokenHash(accessToken: string): string {
    const hash = crypto.createHash('sha256').update(accessToken).digest();
    return hash.toString('base64url');
  }

  /**
   * Giải mã và kiểm tra tính hợp lệ của DPoP Proof JWT theo RFC 9449
   */
  static async verifyDPoPProof(
    dpopProofJwt: string,
    httpMethod: string,
    httpUrl: string,
    accessToken?: string,
  ): Promise<{ jwk: any; jkt: string; jti: string; payload: DPoPPayload }> {
    if (!dpopProofJwt) {
      throw new UnauthorizedException('Missing DPoP Proof header');
    }

    const decoded = jwt.decode(dpopProofJwt, { complete: true });
    if (!decoded || typeof decoded === 'string' || !decoded.header || !decoded.payload) {
      throw new UnauthorizedException('Invalid DPoP Proof format');
    }

    const header = decoded.header as unknown as DPoPHeader;
    const payload = decoded.payload as unknown as DPoPPayload;

    if (!header.typ || header.typ.toLowerCase() !== 'dpop+jwt') {
      throw new UnauthorizedException('DPoP Proof header typ must be "dpop+jwt"');
    }

    if (!header.jwk) {
      throw new UnauthorizedException('DPoP Proof header missing public key (jwk)');
    }

    if (!payload.jti) {
      throw new UnauthorizedException('DPoP Proof payload missing unique identifier (jti)');
    }

    if (payload.htm && httpMethod && payload.htm.toUpperCase() !== httpMethod.toUpperCase()) {
      throw new UnauthorizedException(`DPoP Proof htm mismatch. Expected: ${httpMethod}`);
    }

    if (accessToken) {
      const expectedAth = this.computeAccessTokenHash(accessToken);
      if (payload.ath && payload.ath !== expectedAth) {
        throw new UnauthorizedException('DPoP Proof ath (access token hash) mismatch');
      }
    }

    const jkt = await this.computeJwkThumbprint(header.jwk);

    return {
      jwk: header.jwk,
      jkt,
      jti: payload.jti,
      payload,
    };
  }
}
