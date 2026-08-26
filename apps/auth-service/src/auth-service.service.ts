import {
  AccountStatus,
  AuthAccount,
  AuthAccountDocument,
} from '@apps/auth-service/src/schemas/auth-account.schema';
import {
  AuthAuditAction,
  AuthAuditLog,
  AuthAuditLogDocument,
} from '@apps/auth-service/src/schemas/auth-audit-log.schema';
import {
  AuthRefreshToken,
  AuthRefreshTokenDocument,
} from '@apps/auth-service/src/schemas/auth-refresh-token.schema';
import { Permission, PermissionModel } from '@apps/auth-service/src/schemas/permission.schema';
import { Role, RoleModel } from '@apps/auth-service/src/schemas/role.schema';
import { BadRequestException, ConflictException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectModel } from '@nestjs/mongoose';
import * as bcrypt from 'bcrypt';
import { Model } from 'mongoose';
import { v4 as uuidv4 } from 'uuid';

import { ChangePasswordDto } from '@apps/auth-service/src/dto/change-password.dto';
import { ForgotPasswordDto } from '@apps/auth-service/src/dto/forgot-password.dto';
import { CreatePermissionDto, UpdatePermissionDto } from '@apps/auth-service/src/dto/permission.dto';
import { RefreshTokenDto } from '@apps/auth-service/src/dto/refresh-token.dto';
import { RegisterDto } from '@apps/auth-service/src/dto/register.dto';
import { ResetPasswordDto } from '@apps/auth-service/src/dto/reset-password.dto';
import { CreateRoleDto, UpdateRoleDto } from '@apps/auth-service/src/dto/role.dto';
import { ResendVerificationOtpDto, VerifyEmailOtpDto, VerifyEmailTokenDto } from '@apps/auth-service/src/dto/verify-email.dto';
import { OutboxService, RedisService, ValidateObjectId } from '@libs/common/src';

interface PendingRegistrationData {
  email: string;
  password_hash: string;
  full_name: string;
  role: string;
  otp: string;
  token: string;
}

@Injectable()
export class AuthServiceService {
  constructor(
    @InjectModel(AuthAccount.name) private authAccountModel: Model<AuthAccountDocument>,
    @InjectModel(AuthRefreshToken.name) private authRefreshTokenModel: Model<AuthRefreshTokenDocument>,
    @InjectModel(AuthAuditLog.name) private authAuditLogModel: Model<AuthAuditLogDocument>,
    @InjectModel(Role.name) private roleModel: RoleModel,
    @InjectModel(Permission.name) private permissionModel: PermissionModel,
    private jwtService: JwtService,
    private configService: ConfigService,
    private outboxService: OutboxService,
    private redisService: RedisService,
  ) {}

  async register(dto: RegisterDto) {
    const email = dto.email.toLowerCase().trim();

    const [existing, passwordHash] = await Promise.all([
      this.authAccountModel.findOne({ email }),
      bcrypt.hash(dto.password, 10),
    ]);

    if (existing) {
      throw new ConflictException('Email đã được đăng ký trong hệ thống');
    }

    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const token = uuidv4();
    const frontendUrl = this.configService.get<string>('FRONTEND_URL') || process.env.FRONTEND_URL || 'http://localhost:5174';
    const verificationUrl = `${frontendUrl}/verify-email?token=${token}&email=${encodeURIComponent(email)}`;

    const pendingData: PendingRegistrationData = {
      email,
      password_hash: passwordHash,
      full_name: dto.full_name,
      role: dto.role,
      otp,
      token,
    };

    await Promise.all([
      this.redisService.set(`register_pending:${email}`, JSON.stringify(pendingData), 300),
      this.redisService.set(`register_token:${token}`, email, 900),
      this.outboxService.createEvent('notification_queue', 'OTP_VERIFICATION', {
        event: 'OTP_VERIFICATION',
        email,
        full_name: dto.full_name,
        otp,
        expire_minutes: 5,
        verification_url: verificationUrl,
        timestamp: new Date().toISOString(),
      }),
    ]);

    return {
      message: 'Mã OTP và liên kết kích hoạt đã được gửi tới email của bạn. Vui lòng kiểm tra hộp thư.',
      email,
      expire_minutes: 5,
    };
  }

  async verifyEmailOtp(dto: VerifyEmailOtpDto, ipAddress?: string, userAgent?: string) {
    const email = dto.email.toLowerCase().trim();
    const cachedRaw = await this.redisService.get<string | PendingRegistrationData>(`register_pending:${email}`);

    if (!cachedRaw) {
      throw new BadRequestException('Mã OTP không tồn tại hoặc đã hết hạn. Vui lòng gửi lại mã mới.');
    }

    const cached: PendingRegistrationData = typeof cachedRaw === 'string' ? JSON.parse(cachedRaw) : cachedRaw;

    if (cached.otp !== dto.otp.trim()) {
      throw new BadRequestException('Mã OTP không chính xác. Vui lòng thử lại.');
    }

    const result = await this.completeRegistration(cached, ipAddress, userAgent);

    await Promise.all([
      this.redisService.del(`register_pending:${email}`),
      this.redisService.del(`register_token:${cached.token}`),
    ]);

    return result;
  }

  async verifyEmailToken(dto: VerifyEmailTokenDto, ipAddress?: string, userAgent?: string) {
    const token = dto.token.trim();
    const email = await this.redisService.get<string>(`register_token:${token}`);

    if (!email) {
      throw new BadRequestException('Đường dẫn kích hoạt không hợp lệ hoặc đã hết hạn.');
    }

    const cachedRaw = await this.redisService.get<string | PendingRegistrationData>(`register_pending:${email.toLowerCase()}`);
    if (!cachedRaw) {
      throw new BadRequestException('Thông tin phiên đăng ký đã hết hạn. Vui lòng thực hiện đăng ký lại.');
    }

    const cached: PendingRegistrationData = typeof cachedRaw === 'string' ? JSON.parse(cachedRaw) : cachedRaw;
    const result = await this.completeRegistration(cached, ipAddress, userAgent);

    await Promise.all([
      this.redisService.del(`register_pending:${email.toLowerCase()}`),
      this.redisService.del(`register_token:${token}`),
    ]);

    return result;
  }

  async resendVerificationOtp(dto: ResendVerificationOtpDto) {
    const email = dto.email.toLowerCase().trim();
    const cachedRaw = await this.redisService.get<string | PendingRegistrationData>(`register_pending:${email}`);

    if (!cachedRaw) {
      throw new BadRequestException('Phiên đăng ký đã hết hạn. Vui lòng thực hiện đăng ký lại.');
    }

    const cached: PendingRegistrationData = typeof cachedRaw === 'string' ? JSON.parse(cachedRaw) : cachedRaw;
    const newOtp = Math.floor(100000 + Math.random() * 900000).toString();
    const newToken = uuidv4();

    cached.otp = newOtp;
    cached.token = newToken;

    const frontendUrl = this.configService.get<string>('FRONTEND_URL') || 'http://localhost:5174';
    const verificationUrl = `${frontendUrl}/verify-email?token=${newToken}&email=${encodeURIComponent(email)}`;

    await Promise.all([
      this.redisService.set(`register_pending:${email}`, JSON.stringify(cached), 300),
      this.redisService.set(`register_token:${newToken}`, email, 900),
      this.outboxService.createEvent('notification_queue', 'OTP_VERIFICATION', {
        event: 'OTP_VERIFICATION',
        email,
        full_name: cached.full_name,
        otp: newOtp,
        expire_minutes: 5,
        verification_url: verificationUrl,
        timestamp: new Date().toISOString(),
      }),
    ]);

    return {
      message: 'Mã OTP mới và liên kết kích hoạt đã được gửi tới email của bạn.',
      email,
      expire_minutes: 5,
    };
  }

  private async completeRegistration(data: PendingRegistrationData, ipAddress?: string, userAgent?: string) {
    const existing = await this.authAccountModel.findOne({ email: data.email });
    if (existing) {
      throw new ConflictException('Tài khoản này đã được kích hoạt trước đó');
    }

    const userId = `usr_${uuidv4()}`;

    const account = await this.authAccountModel.create({
      user_id: userId,
      email: data.email,
      password_hash: data.password_hash,
      role: data.role,
      status: AccountStatus.ACTIVE,
    });

    const accountId = account._id.toString();
    const tokens = await this.generateTokens(accountId, account.user_id, account.email, account.role);

    await Promise.all([
      this.logAudit(accountId, AuthAuditAction.REGISTER, ipAddress, userAgent),
      this.saveRefreshToken(accountId, tokens.refresh_token, ipAddress),
      this.outboxService.createEvent('notification_queue', 'WELCOME_EMAIL', {
        event: 'WELCOME_EMAIL',
        user_id: account.user_id,
        email: account.email,
        full_name: data.full_name,
        timestamp: new Date().toISOString(),
      }),
      this.outboxService.createEvent('user_profile_queue', 'USER_REGISTERED', {
        event: 'USER_REGISTERED',
        user_id: account.user_id,
        email: account.email,
        full_name: data.full_name,
        timestamp: new Date().toISOString(),
      }),
    ]);

    return {
      user: {
        user_id: account.user_id,
        email: account.email,
        role: account.role,
      },
      ...tokens,
    };
  }

  async validateUser(email: string, password: string): Promise<any> {
    const account = await this.authAccountModel.findOne({ email: email.toLowerCase(), provider: 'LOCAL' });
    if (!account || account.status === AccountStatus.BLOCKED) {
      return null;
    }

    const isMatch = await bcrypt.compare(password, account.password_hash);
    if (!isMatch) {
      return null;
    }

    return account;
  }

  async login(user: any, ipAddress?: string, userAgent?: string) {
    const account = await this.authAccountModel.findById(user._id);
    if (!account || account.status === AccountStatus.BLOCKED) {
      throw new UnauthorizedException('Account is blocked or invalid');
    }

    account.last_login_at = new Date();
    if (ipAddress) account.last_login_ip = ipAddress;

    let roleId = account.role_id;
    if (!roleId) {
      const foundRole = await this.roleModel.findOne({ name: account.role });
      if (foundRole) {
        roleId = String(foundRole._id);
        account.role_id = roleId;
      }
    }

    const tokens = await this.generateTokens(account._id.toString(), account.user_id, account.email, account.role, roleId);

    await Promise.all([
      account.save(),
      this.logAudit(account._id.toString(), AuthAuditAction.LOGIN_SUCCESS, ipAddress, userAgent),
      this.saveRefreshToken(account._id.toString(), tokens.refresh_token, ipAddress),
    ]);

    return {
      user: {
        user_id: account.user_id,
        email: account.email,
        role: account.role,
        role_id: roleId,
      },
      ...tokens,
    };
  }

  async refreshToken(dto: RefreshTokenDto, ipAddress?: string) {
    let payload: any;
    try {
      const secret = this.configService.getOrThrow<string>('jwt.refreshSecret');
      payload = await this.jwtService.verifyAsync(dto.refresh_token, { secret });
    } catch (e) {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    const storedToken = await this.authRefreshTokenModel.findOne({
      account_id: payload.sub,
      token_hash: dto.refresh_token,
    });

    if (!storedToken) {
      throw new UnauthorizedException('Refresh token không tồn tại');
    }

    if (storedToken.is_revoked) {
      await this.authRefreshTokenModel.updateMany(
        { account_id: payload.sub },
        { $set: { is_revoked: true } },
      );
      throw new UnauthorizedException('Cảnh báo bảo mật: Refresh Token này đã bị sử dụng trước đó (Phát hiện Token bị đánh cắp)');
    }

    if (storedToken.expires_at < new Date()) {
      throw new UnauthorizedException('Refresh token đã hết hạn');
    }

    const account = await this.authAccountModel.findById(payload.sub);
    if (!account || account.status === AccountStatus.BLOCKED) {
      throw new UnauthorizedException('Invalid account or account blocked');
    }

    storedToken.is_revoked = true;

    const tokens = await this.generateTokens(account._id.toString(), account.user_id, account.email, account.role);

    await Promise.all([
      storedToken.save(),
      this.saveRefreshToken(account._id.toString(), tokens.refresh_token, ipAddress),
    ]);

    return tokens;
  }

  async logout(dto: RefreshTokenDto, ipAddress?: string, userAgent?: string) {
    let payload: any;
    try {
      const secret = this.configService.getOrThrow<string>('jwt.refreshSecret');
      payload = await this.jwtService.verifyAsync(dto.refresh_token, { secret });

      if (payload && payload.sub) {
        await Promise.all([
          this.authRefreshTokenModel.updateMany(
            { account_id: payload.sub, is_revoked: false },
            { $set: { is_revoked: true } },
          ),
          this.logAudit(payload.sub, AuthAuditAction.LOGOUT, ipAddress, userAgent),
        ]);
      }
    } catch (e) {
    }

    return { message: 'Logged out successfully' };
  }

  async changePassword(userId: string, dto: ChangePasswordDto, ipAddress?: string) {
    const account = await this.authAccountModel.findOne({ user_id: userId });
    if (!account) {
      throw new UnauthorizedException('User not found');
    }

    const isMatch = await bcrypt.compare(dto.old_password, account.password_hash);
    if (!isMatch) {
      throw new UnauthorizedException('Incorrect old password');
    }

    account.password_hash = await bcrypt.hash(dto.new_password, 10);

    await Promise.all([
      account.save(),
      this.authRefreshTokenModel.updateMany(
        { account_id: account._id.toString(), is_revoked: false },
        { $set: { is_revoked: true } },
      ),
      this.logAudit(account._id.toString(), AuthAuditAction.PASSWORD_CHANGE, ipAddress),
    ]);

    return { message: 'Password changed successfully' };
  }

  async forgotPassword(dto: ForgotPasswordDto, ipAddress?: string, userAgent?: string) {
    const email = dto.email.trim().toLowerCase();
    const account = await this.authAccountModel.findOne({
      email,
      status: AccountStatus.ACTIVE,
    });

    if (!account) {
      throw new NotFoundException(`Email [${dto.email}] chưa được đăng ký trong hệ thống. Vui lòng đăng ký tài khoản trước!`);
    }

    const otp = Math.floor(100000 + Math.random() * 900000).toString();

    await Promise.all([
      this.redisService.set(`forgot_pwd:${email}`, otp, 300),
      this.logAudit(account._id.toString(), AuthAuditAction.FORGOT_PASSWORD_REQUEST, ipAddress, userAgent),
      this.outboxService.createEvent('notification_queue', 'FORGOT_PASSWORD', {
        event: 'FORGOT_PASSWORD',
        user_id: account.user_id,
        email: account.email,
        full_name: account.email.split('@')[0],
        otp,
        expire_minutes: 5,
        timestamp: new Date().toISOString(),
      }),
    ]);

    return {
      message: `Mã OTP xác thực đã được gửi tới email ${email}. Mã có hiệu lực trong 5 phút.`,
      email,
    };
  }

  /**
   * Đặt lại mật khẩu bằng mã OTP
   */
  async resetPassword(dto: ResetPasswordDto, ipAddress?: string, userAgent?: string) {
    const email = dto.email.trim().toLowerCase();
    const account = await this.authAccountModel.findOne({
      email,
      status: AccountStatus.ACTIVE,
    });

    if (!account) {
      throw new NotFoundException(`Tài khoản với email [${dto.email}] không tồn tại hoặc đã bị khóa.`);
    }

    // 1. Kiểm tra OTP trong Redis
    const cachedOtp = await this.redisService.get<string>(`forgot_pwd:${email}`);
    if (!cachedOtp) {
      throw new UnauthorizedException('Mã OTP đã hết hạn hoặc bạn chưa yêu cầu mã mới. Vui lòng gọi POST /auth/forgot-password để lấy mã!');
    }

    if (cachedOtp.toString() !== dto.otp.trim()) {
      throw new UnauthorizedException('Mã OTP không chính xác. Vui lòng kiểm tra lại mã 6 số trong email của bạn!');
    }

    // 2. Cập nhật mật khẩu mới
    const passwordHash = await bcrypt.hash(dto.new_password, 10);
    account.password_hash = passwordHash;
    await account.save();

    // 3. Xóa OTP trong Redis sau khi đã dùng thành công
    await this.redisService.del(`forgot_pwd:${email}`);

    // 4. Thu hồi toàn bộ refresh token cũ để bảo mật
    await this.authRefreshTokenModel.deleteMany({ account_id: account._id });

    // 5. Ghi log audit
    await this.logAudit(account._id.toString(), AuthAuditAction.PASSWORD_RESET_SUCCESS, ipAddress, userAgent);

    return {
      message: 'Đặt lại mật khẩu thành công! Bạn có thể đăng nhập ngay bằng mật khẩu mới.',
    };
  }

  async getMe(userId: string) {
    const account = await this.authAccountModel.findOne({ user_id: userId }).select('-password_hash');
    if (!account) {
      throw new UnauthorizedException('User not found');
    }
    return account;
  }

  private async generateTokens(
    accountId: string,
    userId: string,
    email: string,
    role: string,
    roleId?: string,
  ) {
    const payload: any = { sub: accountId, user_id: userId, email, role };
    if (roleId) payload.role_id = roleId;

    const accessSecret = this.configService.getOrThrow<string>('jwt.accessSecret');
    const refreshSecret = this.configService.getOrThrow<string>('jwt.refreshSecret');
    const accessExpiresIn = this.configService.getOrThrow<string>('jwt.accessExpiresIn');
    const refreshExpiresIn = this.configService.getOrThrow<string>('jwt.refreshExpiresIn');

    const accessToken = await this.jwtService.signAsync(payload, {
      secret: accessSecret,
      expiresIn: accessExpiresIn,
    });

    const refreshToken = await this.jwtService.signAsync(payload, {
      secret: refreshSecret,
      expiresIn: refreshExpiresIn,
    });

    return {
      access_token: accessToken,
      refresh_token: refreshToken,
      token_type: 'Bearer',
    };
  }

  private async saveRefreshToken(accountId: string, token: string, ipAddress?: string) {
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7);

    await this.authRefreshTokenModel.create({
      account_id: accountId,
      token_hash: token,
      expires_at: expiresAt,
      created_by_ip: ipAddress,
    });
  }

  private async logAudit(accountId: string, action: AuthAuditAction, ipAddress?: string, userAgent?: string) {
    await this.authAuditLogModel.create({
      account_id: accountId,
      action,
      ip_address: ipAddress,
      user_agent: userAgent,
    });
  }

  // =========================================================================
  // DYNAMIC RBAC: PERMISSION CRUD
  // =========================================================================

  async createPermission(dto: CreatePermissionDto) {
    const existing = await this.permissionModel.findOne({
      api_path: dto.api_path,
      method: dto.method.toUpperCase(),
    });
    if (existing) {
      throw new ConflictException(`Quyền cho endpoint [${dto.method} ${dto.api_path}] đã tồn tại`);
    }

    return this.permissionModel.create({
      ...dto,
      method: dto.method.toUpperCase(),
      module: dto.module.toUpperCase(),
    });
  }

  async getAllPermissions(module?: string) {
    const filter: any = {};
    if (module) filter.module = module.toUpperCase();
    return this.permissionModel.find(filter).sort({ module: 1, api_path: 1 }).exec();
  }

  @ValidateObjectId()
  async getPermissionById(id: string) {
    const permission = await this.permissionModel.findById(id).exec();
    if (!permission) throw new NotFoundException(`Không tìm thấy Permission [${id}]`);
    return permission;
  }

  @ValidateObjectId()
  async updatePermission(id: string, dto: UpdatePermissionDto) {
    const updated = await this.permissionModel.findByIdAndUpdate(
      id,
      {
        $set: {
          ...dto,
          method: dto.method ? dto.method.toUpperCase() : undefined,
          module: dto.module ? dto.module.toUpperCase() : undefined,
        },
      },
      { new: true },
    );
    if (!updated) throw new NotFoundException(`Không tìm thấy Permission [${id}]`);
    return updated;
  }

  @ValidateObjectId()
  async deletePermission(id: string) {
    const deleted = await this.permissionModel.softDelete({ _id: id });
    return { message: 'Đã xóa quyền thành công', result: deleted };
  }

  // =========================================================================
  // DYNAMIC RBAC: ROLE CRUD & REDIS CACHE INVALIDATION
  // =========================================================================

  async createRole(dto: CreateRoleDto) {
    const existing = await this.roleModel.findOne({ name: dto.name.toUpperCase() });
    if (existing) {
      throw new ConflictException(`Vai trò (Role) [${dto.name}] đã tồn tại`);
    }

    return this.roleModel.create({
      ...dto,
      name: dto.name.toUpperCase(),
      is_active: dto.is_active !== undefined ? dto.is_active : true,
    });
  }

  async getAllRoles() {
    return this.roleModel.find().populate('permissions').sort({ created_at: -1 }).exec();
  }

  @ValidateObjectId()
  async getRoleById(id: string) {
    const role = await this.roleModel.findById(id).populate('permissions').exec();
    if (!role) throw new NotFoundException(`Không tìm thấy Role [${id}]`);
    return role;
  }

  @ValidateObjectId()
  async updateRole(id: string, dto: UpdateRoleDto) {
    const role = await this.roleModel.findById(id);
    if (!role) throw new NotFoundException(`Không tìm thấy Role [${id}]`);

    const oldName = role.name;
    if (dto.name) role.name = dto.name.toUpperCase();
    if (dto.description !== undefined) role.description = dto.description;
    if (dto.is_active !== undefined) role.is_active = dto.is_active;
    if (dto.permissions) role.permissions = dto.permissions as any;

    await role.save();

    // XÓA CACHE REDIS TỨC THÌ ĐỂ QUYỀN MỚI CÓ HIỆU LỰC NGAY
    await this.redisService.del(`role:permissions:${role._id}`);
    await this.redisService.del(`role:permissions:${role.name}`);
    if (oldName && oldName !== role.name) {
      await this.redisService.del(`role:permissions:${oldName}`);
    }

    return {
      message: 'Cập nhật vai trò & phân quyền thành công (Cache Redis đã được làm mới)',
      role,
    };
  }

  @ValidateObjectId()
  async deleteRole(id: string) {
    const role = await this.roleModel.findById(id);
    if (!role) throw new NotFoundException(`Không tìm thấy Role [${id}]`);

    await this.roleModel.softDelete({ _id: id });
    await this.redisService.del(`role:permissions:${role._id}`);
    await this.redisService.del(`role:permissions:${role.name}`);

    return { message: 'Đã xóa vai trò thành công', role_id: id };
  }

  /**
   * Lấy danh sách Permissions của Role (được gọi bởi API Gateway và lưu vào Redis)
   */
  async getRolePermissions(roleIdOrName: string) {
    let role = null;
    if (roleIdOrName.match(/^[0-9a-fA-F]{24}$/)) {
      role = await this.roleModel.findById(roleIdOrName).populate('permissions').exec();
    }
    if (!role) {
      role = await this.roleModel.findOne({ name: roleIdOrName.toUpperCase() }).populate('permissions').exec();
    }

    if (!role) {
      return [];
    }

    return role.permissions || [];
  }

  /**
   * Gán Role cho tài khoản người dùng
   */
  async assignUserRole(userId: string, roleIdOrName: string) {
    let role = null;
    if (roleIdOrName.match(/^[0-9a-fA-F]{24}$/)) {
      role = await this.roleModel.findById(roleIdOrName);
    }
    if (!role) {
      role = await this.roleModel.findOne({ name: roleIdOrName.toUpperCase() });
    }

    if (!role) {
      throw new NotFoundException(`Không tìm thấy Role [${roleIdOrName}]`);
    }

    const account = await this.authAccountModel.findOneAndUpdate(
      { user_id: userId },
      { $set: { role: role.name, role_id: String(role._id) } },
      { new: true },
    );
    if (!account) {
      throw new NotFoundException(`Không tìm thấy tài khoản người dùng [${userId}]`);
    }

    return {
      message: `Đã gán vai trò [${role.name}] cho người dùng thành công`,
      user_id: userId,
      role: account.role,
      role_id: account.role_id,
    };
  }

  // =========================================================================
  // SEEDER: TỰ ĐỘNG KHỞI TẠO CÁC ENDPOINT PERMISSION VÀ ROLES MẪU
  // =========================================================================

  async seedDefaultRolesAndPermissions() {
    const defaultPermissions = [
      // AUTH
      { name: 'Đăng ký tài khoản', api_path: '/auth/register', method: 'POST', module: 'AUTH' },
      { name: 'Đăng nhập hệ thống', api_path: '/auth/login', method: 'POST', module: 'AUTH' },
      { name: 'Làm mới Access Token', api_path: '/auth/refresh-token', method: 'POST', module: 'AUTH' },
      { name: 'Đổi mật khẩu', api_path: '/auth/change-password', method: 'POST', module: 'AUTH' },
      { name: 'Quên mật khẩu', api_path: '/auth/forgot-password', method: 'POST', module: 'AUTH' },
      { name: 'Lấy thông tin tài khoản', api_path: '/auth/me', method: 'GET', module: 'AUTH' },

      // COURSES
      { name: 'Xem danh sách khóa học', api_path: '/courses', method: 'GET', module: 'COURSES' },
      { name: 'Xem chi tiết khóa học', api_path: '/courses/:id', method: 'GET', module: 'COURSES' },
      { name: 'Xem khung chương trình', api_path: '/courses/:id/curriculum', method: 'GET', module: 'COURSES' },
      { name: 'Tạo khóa học mới', api_path: '/courses', method: 'POST', module: 'COURSES' },
      { name: 'Cập nhật khóa học', api_path: '/courses/:id', method: 'PUT', module: 'COURSES' },
      { name: 'Xóa khóa học', api_path: '/courses/:id', method: 'DELETE', module: 'COURSES' },
      { name: 'Duyệt khóa học', api_path: '/courses/:id/approval-status', method: 'PATCH', module: 'COURSES' },
      { name: 'Khóa học của giáo viên', api_path: '/courses/teacher/my-courses', method: 'GET', module: 'COURSES' },

      // PROGRESS
      { name: 'Ghi danh khóa học', api_path: '/progress/enroll', method: 'POST', module: 'PROGRESS' },
      { name: 'Lấy tiến độ khóa học', api_path: '/progress/courses', method: 'GET', module: 'PROGRESS' },
      { name: 'Lấy biểu đồ tăng trưởng', api_path: '/progress/courses/:courseId/growth-chart', method: 'GET', module: 'PROGRESS' },
      { name: 'Nộp bài Challenge Test', api_path: '/progress/courses/:courseId/modules/:moduleId/challenge', method: 'POST', module: 'PROGRESS' },
      { name: 'Nộp bài Post-mini Test', api_path: '/progress/courses/:courseId/modules/:moduleId/post-mini', method: 'POST', module: 'PROGRESS' },
      { name: 'Nộp bài Final Test', api_path: '/progress/courses/:courseId/final-test', method: 'POST', module: 'PROGRESS' },
      { name: 'Hoàn thành bài học', api_path: '/progress/lessons/complete', method: 'POST', module: 'PROGRESS' },
      { name: 'Xem tiến độ học viên cả lớp', api_path: '/progress/teacher/courses/:courseId/students', method: 'GET', module: 'PROGRESS' },
      { name: 'AI giải thích câu sai', api_path: '/progress/courses/:courseId/explain-errors', method: 'POST', module: 'PROGRESS' },

      // PRACTICE
      { name: 'Xem bài luyện viết', api_path: '/practice/writing/exercises', method: 'GET', module: 'PRACTICE' },
      { name: 'Nộp bài luyện viết', api_path: '/practice/writing/submissions/submit', method: 'POST', module: 'PRACTICE' },
      { name: 'Gợi ý chủ đề nhật ký', api_path: '/practice/writing/journal/daily-prompt', method: 'GET', module: 'PRACTICE' },
      { name: 'Nộp nhật ký tiếng Anh', api_path: '/practice/writing/journal/submit', method: 'POST', module: 'PRACTICE' },
      { name: 'Lịch sử nhật ký', api_path: '/practice/writing/journal/history', method: 'GET', module: 'PRACTICE' },
      { name: 'Nộp bài luyện nói', api_path: '/practice/speaking/attempts/submit', method: 'POST', module: 'PRACTICE' },

      // VOCABULARY
      { name: 'Khám phá bộ thẻ công khai', api_path: '/vocabulary/flashcards/decks/public/explore', method: 'GET', module: 'VOCABULARY' },
      { name: 'Tạo bộ thẻ flashcard', api_path: '/vocabulary/flashcards/decks', method: 'POST', module: 'VOCABULARY' },
      { name: 'Đăng ký học bộ thẻ', api_path: '/vocabulary/flashcards/decks/:deckId/enroll', method: 'POST', module: 'VOCABULARY' },
      { name: 'Đánh giá sao bộ thẻ', api_path: '/vocabulary/flashcards/decks/:deckId/rate', method: 'POST', module: 'VOCABULARY' },
      { name: 'Fork bộ thẻ cá nhân', api_path: '/vocabulary/flashcards/decks/:deckId/fork', method: 'POST', module: 'VOCABULARY' },
      { name: 'Bắt đầu phiên ôn tập SRS', api_path: '/vocabulary/reviews/start', method: 'POST', module: 'VOCABULARY' },
      { name: 'Nộp kết quả ôn tập SRS', api_path: '/vocabulary/reviews/:sessionId/submit', method: 'POST', module: 'VOCABULARY' },

      // EXAMS
      { name: 'Xem danh sách đề thi', api_path: '/exams', method: 'GET', module: 'EXAMS' },
      { name: 'Tạo đề thi TOEIC', api_path: '/exams', method: 'POST', module: 'EXAMS' },
      { name: 'Nộp bài thi TOEIC', api_path: '/exams/:id/submit', method: 'POST', module: 'EXAMS' },

      // AI
      { name: 'Trò chuyện Gia sư AI', api_path: '/ai/chat/sessions', method: 'POST', module: 'AI' },
      { name: 'AI sinh câu hỏi cho giáo viên', api_path: '/ai/teacher/generate-quiz', method: 'POST', module: 'AI' },

      // USERS & ADMIN
      { name: 'Xem thông tin cá nhân', api_path: '/users/profile', method: 'GET', module: 'USERS' },
      { name: 'Cập nhật thông tin cá nhân', api_path: '/users/profile', method: 'PUT', module: 'USERS' },
      { name: 'Khóa / Mở tài khoản', api_path: '/users/admin/:userId/status', method: 'PATCH', module: 'USERS' },
      { name: 'Thống kê Analytics Dashboard', api_path: '/users/admin/analytics/overview', method: 'GET', module: 'USERS' },
      { name: 'Kích hoạt Cron nhắc học', api_path: '/notifications/cron/run-daily-reminders', method: 'POST', module: 'NOTIFICATIONS' },

      // ROLES & PERMISSIONS MANAGEMENT
      { name: 'Quản lý Permissions', api_path: '/permissions', method: 'GET', module: 'PERMISSIONS' },
      { name: 'Quản lý Roles', api_path: '/roles', method: 'GET', module: 'ROLES' },
      { name: 'Tạo Role mới', api_path: '/roles', method: 'POST', module: 'ROLES' },
      { name: 'Cập nhật Role', api_path: '/roles/:id', method: 'PUT', module: 'ROLES' },
      { name: 'Gán Role cho User', api_path: '/roles/assign', method: 'POST', module: 'ROLES' },
    ];

    const permissionDocs: any[] = [];
    for (const p of defaultPermissions) {
      const doc = await this.permissionModel.findOneAndUpdate(
        { api_path: p.api_path, method: p.method },
        { $set: p },
        { upsert: true, new: true },
      );
      permissionDocs.push(doc);
    }

    const allPermissionIds = permissionDocs.map(p => p._id);

    // 1. SUPER_ADMIN Role (Full permissions)
    const superAdminRole = await this.roleModel.findOneAndUpdate(
      { name: 'SUPER_ADMIN' },
      {
        $set: {
          name: 'SUPER_ADMIN',
          description: 'Quản trị viên tối cao toàn quyền hệ thống',
          is_active: true,
          permissions: allPermissionIds,
        },
      },
      { upsert: true, new: true },
    );

    // 2. ADMIN Role
    const adminRole = await this.roleModel.findOneAndUpdate(
      { name: 'ADMIN' },
      {
        $set: {
          name: 'ADMIN',
          description: 'Quản trị viên vận hành hệ thống và phê duyệt nội dung',
          is_active: true,
          permissions: allPermissionIds,
        },
      },
      { upsert: true, new: true },
    );

    // 3. INSTRUCTOR Role
    const instructorPerms = permissionDocs.filter(p =>
      ['COURSES', 'EXAMS', 'PRACTICE', 'AI', 'PROGRESS'].includes(p.module) ||
      p.api_path.includes('/teacher') ||
      p.api_path === '/auth/me' ||
      p.api_path.startsWith('/users/profile'),
    ).map(p => p._id);

    const instructorRole = await this.roleModel.findOneAndUpdate(
      { name: 'INSTRUCTOR' },
      {
        $set: {
          name: 'INSTRUCTOR',
          description: 'Giáo viên giảng dạy, biên soạn khóa học và theo dõi học viên',
          is_active: true,
          permissions: instructorPerms,
        },
      },
      { upsert: true, new: true },
    );

    // 4. STUDENT Role
    const studentPerms = permissionDocs.filter(p =>
      !p.api_path.includes('/admin') &&
      !p.api_path.includes('/teacher') &&
      !['ROLES', 'PERMISSIONS'].includes(p.module) &&
      p.api_path !== '/courses/:id/approval-status',
    ).map(p => p._id);

    const studentRole = await this.roleModel.findOneAndUpdate(
      { name: 'STUDENT' },
      {
        $set: {
          name: 'STUDENT',
          description: 'Học viên tham gia học tập, luyện tập và thi thử TOEIC',
          is_active: true,
          permissions: studentPerms,
        },
      },
      { upsert: true, new: true },
    );

    return {
      message: 'Khởi tạo thành công danh mục Permission và các Role mặc định!',
      total_permissions: permissionDocs.length,
      roles: [superAdminRole.name, adminRole.name, instructorRole.name, studentRole.name],
    };
  }
}

