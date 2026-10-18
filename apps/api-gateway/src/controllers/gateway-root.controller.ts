// Controller tiếp nhận và xử lý các tuyến API HTTP cho API Gateway.

import { Body, Controller, Get, Headers, Post, Query, Req, Res } from '@nestjs/common';
import { Request, Response } from 'express';
import { IncomingHttpHeaders } from 'http';
import { existsSync } from 'fs';
import { join } from 'path';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { ApiGatewayService } from '@apps/api-gateway/src/api-gateway.service';
import { Public, ResponseMessage } from '@libs/common/src';

@Controller()
export class GatewayRootController {
  constructor(
    private readonly apiGatewayService: ApiGatewayService,
    private readonly configService: ConfigService,
    private readonly jwtService: JwtService,
  ) {}

  @Public()
  @Get()
  getLandingPage(@Res() res: Response) {
    return res.render('index', {
      title: 'LingoSphere Platform - Microservices API Gateway',
      totalServices: 13,
      discoveryUrl: '/discovery',
    });
  }

  @Public()
  @Get(['favicon.ico', 'assets/lingosphere-logo.png'])
  getFavicon(@Res() res: Response) {
    const iconPath = join(process.cwd(), 'apps', 'api-gateway', 'views', 'lingosphere-logo.png');
    if (existsSync(iconPath)) {
      return res.sendFile(iconPath);
    }
    return res.redirect('https://www.lingosphere.online/assets/lingosphere-logo.png');
  }

  @Public()
  @ResponseMessage('Kiểm tra trạng thái sức khỏe toàn bộ Microservices thành công')
  @Get(['health', 'system/health'])
  async healthCheck() {
    return this.apiGatewayService.getSystemHealth();
  }

  @Public()
  @ResponseMessage('Lấy danh sách các dịch vụ từ Discovery Server thành công')
  @Get(['discovery', 'system/discovery'])
  async getDiscovery() {
    return this.apiGatewayService.getDiscoveredServices();
  }

  @Public()
  @ResponseMessage('Lấy thông tin phiên bản ứng dụng di động thành công')
  @Get(['system/app-version', 'api/system/app-version'])
  getAppVersion(@Query('platform') platform?: string) {
    return this.apiGatewayService.getMobileAppVersion(platform);
  }

  @Public()
  @Get('api/docs/login')
  getDocsLoginPage(@Req() req: Request, @Res() res: Response) {
    const token = req.cookies?.admin_docs_token;
    if (token) {
      try {
        const payload = this.jwtService.verify(token, {
          secret: this.configService.getOrThrow<string>('jwt.accessSecret'),
        }) as { role?: string };
        if (payload?.role === 'ADMIN') {
          return res.redirect('/api/docs');
        }
      } catch {
        res.clearCookie('admin_docs_token', { path: '/' });
      }
    }
    return res.render('docs-login', {
      title: 'Đăng nhập Quản trị viên — Tài liệu API LingoSphere',
    });
  }

  @Public()
  @Post('api/docs/login')
  async handleDocsLogin(
    @Body() body: Record<string, string>,
    @Headers() headers: IncomingHttpHeaders,
    @Res() res: Response,
  ) {
    try {
      const result = (await this.apiGatewayService.forwardRequest(
        'auth',
        'POST',
        '/auth/login',
        body,
        headers,
      )) as { user?: { role?: string }; access_token?: string };

      const role = result?.user?.role;
      if (role !== 'ADMIN') {
        return res.status(403).json({
          success: false,
          message: 'Tài khoản của bạn không có quyền Quản trị viên (ADMIN) để xem tài liệu API.',
        });
      }

      const isProduction = this.configService.get<string>('gateway.nodeEnv') === 'production';
      res.cookie('admin_docs_token', result.access_token, {
        httpOnly: true,
        secure: isProduction,
        sameSite: 'lax',
        path: '/',
        maxAge: 86400000,
      });

      return res.json({
        success: true,
        message: 'Đăng nhập Quản trị viên thành công',
        redirect: '/api/docs',
      });
    } catch (err: unknown) {
      const status = (err && typeof err === 'object' && 'status' in err && typeof err.status === 'number') ? err.status : 401;
      const message = (err && typeof err === 'object' && 'response' in err && typeof err.response === 'object' && err.response && 'message' in err.response)
        ? String(err.response.message)
        : 'Email hoặc mật khẩu không chính xác';

      return res.status(status).json({
        success: false,
        message,
      });
    }
  }

  @Public()
  @Get('api/docs/logout')
  handleDocsLogout(@Res() res: Response) {
    const isProduction = this.configService.get<string>('gateway.nodeEnv') === 'production';
    res.clearCookie('admin_docs_token', {
      path: '/',
      httpOnly: true,
      secure: isProduction,
      sameSite: 'lax',
    });
    return res.redirect('/api/docs/login');
  }
}


