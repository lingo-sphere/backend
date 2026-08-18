import { UnauthorizedException } from '@nestjs/common';
import * as crypto from 'crypto';
import { calculateJwkThumbprint, decodeProtectedHeader, importJWK, jwtVerify } from 'jose';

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
   * Giải mã và kiểm tra tính hợp lệ của DPoP Proof JWT theo RFC 9449 sử dụng 100% thư viện 'jose'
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

    try {
      const header = decodeProtectedHeader(dpopProofJwt) as unknown as DPoPHeader;

      if (!header.typ || header.typ.toLowerCase() !== 'dpop+jwt') {
        throw new UnauthorizedException('DPoP Proof header typ must be "dpop+jwt"');
      }

      if (!header.jwk) {
        throw new UnauthorizedException('DPoP Proof header missing public key (jwk)');
      }

      // Xác minh chữ ký số Asymmetric (EC/RSA) 100% bằng thư viện 'jose'
      const publicKey = await importJWK(header.jwk, header.alg || 'ES256');
      const { payload } = await jwtVerify(dpopProofJwt, publicKey, {
        typ: 'dpop+jwt',
        maxTokenAge: '300s',
      });

      const dpopPayload = payload as unknown as DPoPPayload;

      if (!dpopPayload.jti) {
        throw new UnauthorizedException('DPoP Proof payload missing unique identifier (jti)');
      }

      if (dpopPayload.htm && httpMethod && dpopPayload.htm.toUpperCase() !== httpMethod.toUpperCase()) {
        throw new UnauthorizedException(`DPoP Proof htm mismatch. Expected: ${httpMethod}`);
      }

      if (accessToken) {
        const expectedAth = this.computeAccessTokenHash(accessToken);
        if (dpopPayload.ath && dpopPayload.ath !== expectedAth) {
          throw new UnauthorizedException('DPoP Proof ath (access token hash) mismatch');
        }
      }

      const jkt = await this.computeJwkThumbprint(header.jwk);

      return {
        jwk: header.jwk,
        jkt,
        jti: dpopPayload.jti,
        payload: dpopPayload,
      };
    } catch (err: any) {
      if (err instanceof UnauthorizedException) {
        throw err;
      }
      throw new UnauthorizedException(`DPoP Proof verification failed: ${err.message}`);
    }
  }
}
