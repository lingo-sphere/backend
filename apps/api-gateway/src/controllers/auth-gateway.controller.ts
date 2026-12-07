// Controller tiếp nhận và xử lý các tuyến API HTTP cho dịch vụ auth-gateway.

import { Body, Controller, Delete, ForbiddenException, Get, Headers, MessageEvent, Param, Post, Req, Res, Sse, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Request, Response } from 'express';
import { IncomingHttpHeaders } from 'http';
import { Observable } from 'rxjs';
import { ApiGatewayService } from '@apps/api-gateway/src/api-gateway.service';
import { SessionStreamService } from '@apps/api-gateway/src/services/session-stream.service';
import { Public, RateLimit, ResponseMessage, Roles, User, IUser, UserRole } from '@libs/common/src';
import { ConfigService } from '@nestjs/config';

interface AuthUser {
  user_id: string;
  email: string;
  role: string;
  status?: string;
}

interface AuthResponsePayload {
  user?: AuthUser;
  access_token?: string;
  refresh_token?: string;
  token_type?: string;
  session_id?: string;
  [key: string]: unknown;
}

@Controller('auth')
export class AuthGatewayController {
  constructor(
    private readonly apiGatewayService: ApiGatewayService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly sessionStreamService: SessionStreamService,
  ) {}

  private resolveRefreshCookieName(headers?: IncomingHttpHeaders): string {
    const rawApp = headers?.['x-client-app'];
    const app = (Array.isArray(rawApp) ? rawApp[0] : rawApp || '').trim().toLowerCase();
    if (app === 'admin') return 'admin_refresh_token';
    if (app === 'web') return 'web_refresh_token';
    return 'refresh_token';
  }

  private setRefreshTokenCookie(
    res: Response,
    token?: string,
    rememberMe: boolean = true,
    headers?: IncomingHttpHeaders,
  ) {
    const cookieName = this.resolveRefreshCookieName(headers);
    if (!token) {
      res.clearCookie(cookieName, { path: '/' });
      return;
    }

    const exp = this.jwtService.decode<{ exp?: number }>(token)?.exp;
    const isProduction = this.configService.get<string>('gateway.nodeEnv') === 'production';

    const cookieOptions: Record<string, unknown> = {
      httpOnly: true,
      secure: isProduction,
      sameSite: 'lax',
      path: '/',
    };

    if (rememberMe && exp) {
      const maxAge = exp * 1000 - Date.now();
      if (maxAge > 0) {
        cookieOptions.expires = new Date(exp * 1000);
        cookieOptions.maxAge = maxAge;
      }
    }

    res.cookie(cookieName, token, cookieOptions);
  }

  @Public()
  @RateLimit({ points: 5, duration: 60, message: 'Bạn thao tác đăng ký quá nhiều lần. Vui lòng thử lại sau 1 phút.' })
  @ResponseMessage('Mã xác thực đã được gửi tới email của bạn')
  @Post('register')
  async register(@Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('auth', 'POST', '/auth/register', body, headers);
  }

  @Public()
  @RateLimit({ points: 10, duration: 60, message: 'Bạn nhập mã xác thực quá nhiều lần. Vui lòng thử lại sau 1 phút.' })
  @ResponseMessage('Xác thực email và kích hoạt tài khoản thành công')
  @Post('verify-email-otp')
  async verifyEmailOtp(
    @Body() body: Record<string, unknown>,
    @Headers() headers: IncomingHttpHeaders,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = (await this.apiGatewayService.forwardRequest('auth', 'POST', '/auth/verify-email-otp', body, headers)) as AuthResponsePayload;
    this.setRefreshTokenCookie(res, result?.refresh_token, true, headers);

    if (result?.user?.user_id && result?.session_id) {
      this.sessionStreamService.terminateUserOldSessions(result.user.user_id, result.session_id, result?.user?.role);
    }

    return result;
  }

  @Public()
  @ResponseMessage('Xác thực email và kích hoạt tài khoản thành công')
  @Post('verify-email-token')
  async verifyEmailToken(
    @Body() body: Record<string, unknown>,
    @Headers() headers: IncomingHttpHeaders,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = (await this.apiGatewayService.forwardRequest('auth', 'POST', '/auth/verify-email-token', body, headers)) as AuthResponsePayload;
    this.setRefreshTokenCookie(res, result?.refresh_token, true, headers);

    if (result?.user?.user_id && result?.session_id) {
      this.sessionStreamService.terminateUserOldSessions(result.user.user_id, result.session_id, result?.user?.role);
    }

    return result;
  }

  @Public()
  @RateLimit({ points: 3, duration: 60, message: 'Vui lòng chờ 1 phút trước khi yêu cầu gửi lại mã OTP.' })
  @ResponseMessage('Gửi lại mã xác thực thành công')
  @Post('resend-verification-otp')
  async resendVerificationOtp(@Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('auth', 'POST', '/auth/resend-verification-otp', body, headers);
  }

  @Public()
  @RateLimit({ points: 10, duration: 60, message: 'Bạn đã đăng nhập quá nhiều lần. Vui lòng thử lại sau 1 phút.' })
  @ResponseMessage('Đăng nhập thành công')
  @Post('login')
  async login(
    @Body() body: Record<string, unknown>,
    @Headers() headers: IncomingHttpHeaders,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = (await this.apiGatewayService.forwardRequest('auth', 'POST', '/auth/login', body, headers)) as AuthResponsePayload;
    const isRemember = body?.remember_me !== false && body?.rememberMe !== false;
    this.setRefreshTokenCookie(res, result?.refresh_token, isRemember, headers);

    if (result?.user?.user_id && result?.session_id) {
      this.sessionStreamService.terminateUserOldSessions(result.user.user_id, result.session_id, result?.user?.role);
    }

    return result;
  }

  @Public()
  @ResponseMessage('Đăng nhập bằng mạng xã hội thành công')
  @Post('social-login')
  async socialLogin(
    @Body() body: Record<string, unknown>,
    @Headers() headers: IncomingHttpHeaders,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = (await this.apiGatewayService.forwardRequest('auth', 'POST', '/auth/social-login', body, headers)) as AuthResponsePayload;
    const isRemember = body?.remember_me !== false && body?.rememberMe !== false;
    this.setRefreshTokenCookie(res, result?.refresh_token, isRemember, headers);

    if (result?.user?.user_id && result?.session_id) {
      this.sessionStreamService.terminateUserOldSessions(result.user.user_id, result.session_id, result?.user?.role);
    }

    return result;
  }

  private resolveRefreshToken(req: Request, headers: IncomingHttpHeaders): string | undefined {
    const cookieName = this.resolveRefreshCookieName(headers);
    const scopedCookie =
      typeof req.cookies?.[cookieName] === 'string' && req.cookies[cookieName].length > 0
        ? req.cookies[cookieName]
        : undefined;
    const legacyCookie =
      cookieName === 'refresh_token' &&
      typeof req.cookies?.refresh_token === 'string' &&
      req.cookies.refresh_token.length > 0
        ? req.cookies.refresh_token
        : undefined;
    const cookieToken = scopedCookie ?? legacyCookie;
    const rawHeader = headers['x-refresh-token'];
    const headerToken = typeof rawHeader === 'string' && rawHeader.length > 0 ? rawHeader : undefined;

    if (headerToken && cookieToken) {
      if (headerToken === cookieToken) {
        return headerToken;
      }
      const decodedHeader = this.jwtService.decode<{ iat?: number; sub?: string; user_id?: string }>(headerToken);
      const decodedCookie = this.jwtService.decode<{ iat?: number; sub?: string; user_id?: string }>(cookieToken);
      const headerOwner = decodedHeader?.user_id || decodedHeader?.sub || '';
      const cookieOwner = decodedCookie?.user_id || decodedCookie?.sub || '';
      // Tuyệt đối không tráo sang cookie của tài khoản khác (tránh xung đột Web vs Admin trên cùng trình duyệt)
      if (headerOwner && cookieOwner && headerOwner !== cookieOwner) {
        return headerToken;
      }
      const headerIat = decodedHeader?.iat ?? 0;
      const cookieIat = decodedCookie?.iat ?? 0;
      return cookieIat > headerIat ? cookieToken : headerToken;
    }

    return headerToken ?? cookieToken;
  }

  @Public()
  @ResponseMessage('Cấp mới Token thành công')
  @Post('refresh-token')
  async refreshToken(
    @Req() req: Request,
    @Headers() headers: IncomingHttpHeaders,
    @Res({ passthrough: true }) res: Response,
  ) {
    const refreshToken = this.resolveRefreshToken(req, headers);

    if (!refreshToken) {
      throw new UnauthorizedException('Không tìm thấy refresh_token trong Cookie');
    }

    const result = (await this.apiGatewayService.forwardRequest('auth', 'POST', '/auth/refresh-token', { refresh_token: refreshToken }, headers)) as AuthResponsePayload;
    this.setRefreshTokenCookie(res, result?.refresh_token, true, headers);
    return result;
  }

  @Public()
  @ResponseMessage('Đăng xuất thành công')
  @Post('logout')
  async logout(
    @Req() req: Request,
    @Headers() headers: IncomingHttpHeaders,
    @Res({ passthrough: true }) res: Response,
  ) {
    const refreshToken = this.resolveRefreshToken(req, headers);

    const result = await this.apiGatewayService.forwardRequest('auth', 'POST', '/auth/logout', { refresh_token: refreshToken }, headers);
    this.setRefreshTokenCookie(res, undefined, true, headers);
    return result;
  }

  @Public()
  @RateLimit({ points: 3, duration: 300, message: 'Bạn đã gửi yêu cầu quá nhiều lần. Vui lòng thử lại sau 5 phút.' })
  @ResponseMessage('Gửi yêu cầu đặt lại mật khẩu thành công')
  @Post('forgot-password')
  async forgotPassword(@Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('auth', 'POST', '/auth/forgot-password', body, headers);
  }

  @Public()
  @RateLimit({ points: 5, duration: 60, message: 'Bạn thao tác đặt lại mật khẩu quá nhanh. Vui lòng thử lại sau 1 phút.' })
  @ResponseMessage('Đặt lại mật khẩu thành công')
  @Post('reset-password')
  async resetPassword(@Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('auth', 'POST', '/auth/reset-password', body, headers);
  }

  @ResponseMessage('Đổi mật khẩu thành công')
  @Post('change-password/:userId')
  async changePassword(
    @Param('userId') userId: string,
    @User() user: IUser,
    @Body() body: Record<string, unknown>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    if (user.user_id !== userId && user.role !== 'ADMIN') {
      throw new ForbiddenException('Bạn không có quyền đổi mật khẩu của tài khoản khác');
    }
    return this.apiGatewayService.forwardRequest('auth', 'POST', `/auth/change-password/${userId}`, body, headers);
  }

  @ResponseMessage('Kiểm tra trạng thái phiên thành công')
  @Get('session-status')
  async getSessionStatus(@User() user: IUser) {
    return {
      active: true,
      user_id: user.user_id,
      session_id: user.session_id,
    };
  }

  @ResponseMessage('Lấy thông tin tài khoản thành công')
  @Get('me')
  async getMe(@User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('auth', 'GET', `/auth/me/${user.user_id}`, undefined, headers);
  }

  @Roles(UserRole.ADMIN)
  @ResponseMessage('Tạo tài khoản quản trị viên thành công')
  @Post('admin/users')
  async createAdminUser(@Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('auth', 'POST', '/auth/admin/users', body, headers);
  }

  @Roles(UserRole.ADMIN)
  @ResponseMessage('Cập nhật tài khoản quản trị viên thành công')
  @Post('admin/users/:userId/update')
  async updateAdminUser(@Param('userId') userId: string, @Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('auth', 'POST', `/auth/admin/users/${userId}/update`, body, headers);
  }

  @ResponseMessage('Xóa tài khoản thành công')
  @Delete('account')
  async deleteMyAccount(@User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('auth', 'DELETE', `/auth/account/${user.user_id}`, undefined, headers);
  }

  @Public()
  @Sse('session-stream')
  sessionStream(@Req() req: Request): Observable<MessageEvent> {
    const rawToken = (req.query.token as string) || (req.headers.authorization?.replace('Bearer ', ''));
    if (!rawToken) {
      throw new UnauthorizedException('Thiếu token xác thực cho luồng SSE');
    }

    try {
      const secret = this.configService.getOrThrow<string>('jwt.accessSecret');
      const payload = this.jwtService.verify<{ user_id?: string; session_id?: string; role?: string }>(rawToken, { secret });
      if (!payload?.user_id || !payload?.session_id) {
        throw new UnauthorizedException('Token không hợp lệ');
      }

      return this.sessionStreamService.createStream(payload.user_id, payload.session_id, payload.role);
    } catch {
      throw new UnauthorizedException('Phiên đăng nhập không hợp lệ hoặc đã hết hạn');
    }
  }
}
