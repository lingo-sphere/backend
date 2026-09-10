// Controller tiếp nhận và chuyển tiếp các yêu cầu REST API dịch vụ cộng đồng qua API Gateway.
import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { IncomingHttpHeaders } from 'http';
import { ApiGatewayService } from '@apps/api-gateway/src/api-gateway.service';
import { ResponseMessage, User, IUser, Public } from '@libs/common/src';

@Controller('community')
export class CommunityGatewayController {
  constructor(private readonly apiGatewayService: ApiGatewayService) {}

  @Get('eligibility')
  @ResponseMessage('Kiểm tra quyền gia nhập cộng đồng thành công')
  async checkEligibility(
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const customHeaders = {
      ...headers,
      'x-user-id': user.user_id,
      'x-user-email': user.email,
      'x-user-role': String(user.role),
    };
    return this.apiGatewayService.forwardRequest(
      'community',
      'GET',
      '/community/eligibility',
      undefined,
      customHeaders,
    );
  }

  @Public()
  @Get('room')
  @ResponseMessage('Lấy thông tin phòng chat thành công')
  async getRoom(@Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest(
      'community',
      'GET',
      '/community/room',
      undefined,
      headers,
    );
  }

  @Put('room/settings')
  @ResponseMessage('Cập nhật cài đặt phòng chat thành công')
  async updateRoomSettings(
    @Body() body: Record<string, unknown>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest(
      'community',
      'PUT',
      '/community/room/settings',
      body,
      headers,
    );
  }

  @Public()
  @Get('messages')
  @ResponseMessage('Lấy danh sách tin nhắn thành công')
  async getMessages(
    @Query('limit') limit?: string,
    @Query('before_id') beforeId?: string,
    @Query('order') order?: string,
    @Headers() headers?: IncomingHttpHeaders,
  ) {
    const params = new URLSearchParams();
    if (limit) params.append('limit', limit);
    if (beforeId) params.append('before_id', beforeId);
    if (order) params.append('order', order);
    const queryString = params.toString() ? `?${params.toString()}` : '';

    return this.apiGatewayService.forwardRequest(
      'community',
      'GET',
      `/community/messages${queryString}`,
      undefined,
      headers,
    );
  }

  @Public()
  @Get('messages/pinned')
  @ResponseMessage('Lấy danh sách tin nhắn ghim thành công')
  async getPinnedMessages(@Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest(
      'community',
      'GET',
      '/community/messages/pinned',
      undefined,
      headers,
    );
  }

  @Delete('messages/:id')
  @ResponseMessage('Xóa tin nhắn thành công')
  async deleteMessage(
    @Param('id') id: string,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const customHeaders = {
      ...headers,
      'x-user-id': user.user_id,
      'x-user-role': String(user.role),
    };
    return this.apiGatewayService.forwardRequest(
      'community',
      'DELETE',
      `/community/messages/${id}`,
      undefined,
      customHeaders,
    );
  }

  @Post('messages/:id/pin')
  @ResponseMessage('Ghim tin nhắn thành công')
  async pinMessage(
    @Param('id') id: string,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest(
      'community',
      'POST',
      `/community/messages/${id}/pin`,
      undefined,
      headers,
    );
  }

  @Post('messages/:id/unpin')
  @ResponseMessage('Bỏ ghim tin nhắn thành công')
  async unpinMessage(
    @Param('id') id: string,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest(
      'community',
      'POST',
      `/community/messages/${id}/unpin`,
      undefined,
      headers,
    );
  }

  @Post('moderators')
  @ResponseMessage('Bổ nhiệm phó nhóm thành công')
  async setModerator(
    @Body() body: Record<string, unknown>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest(
      'community',
      'POST',
      '/community/moderators',
      body,
      headers,
    );
  }

  @Delete('moderators/:userId')
  @ResponseMessage('Tước quyền phó nhóm thành công')
  async removeModerator(
    @Param('userId') userId: string,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest(
      'community',
      'DELETE',
      `/community/moderators/${userId}`,
      undefined,
      headers,
    );
  }

  @Get('moderators')
  @ResponseMessage('Lấy danh sách phó nhóm thành công')
  async getModerators(@Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest(
      'community',
      'GET',
      '/community/moderators',
      undefined,
      headers,
    );
  }

  @Get('banned-members')
  @ResponseMessage('Lấy danh sách thành viên bị cấm/phạt thành công')
  async getBannedMembers(@Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest(
      'community',
      'GET',
      '/community/banned-members',
      undefined,
      headers,
    );
  }

  @Post('ban')
  @ResponseMessage('Cấm học viên tham gia phòng chat thành công')
  async banMember(
    @Body() body: Record<string, unknown>,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const customHeaders = {
      ...headers,
      'x-user-id': user?.user_id || 'admin',
      'x-user-role': String(user?.role || 'ADMIN'),
    };
    return this.apiGatewayService.forwardRequest(
      'community',
      'POST',
      '/community/ban',
      body,
      customHeaders,
    );
  }

  @Post('mute')
  @ResponseMessage('Tắt tiếng thành viên thành công')
  async muteMember(
    @Body() body: Record<string, unknown>,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const customHeaders = {
      ...headers,
      'x-user-id': user?.user_id || 'admin',
      'x-user-role': String(user?.role || 'ADMIN'),
    };
    return this.apiGatewayService.forwardRequest(
      'community',
      'POST',
      '/community/mute',
      body,
      customHeaders,
    );
  }

  @Post('kick')
  @ResponseMessage('Trục xuất thành viên khỏi phòng chat thành công')
  async kickMember(
    @Body() body: Record<string, unknown>,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const customHeaders = {
      ...headers,
      'x-user-id': user?.user_id || 'admin',
      'x-user-role': String(user?.role || 'ADMIN'),
    };
    return this.apiGatewayService.forwardRequest(
      'community',
      'POST',
      '/community/kick',
      body,
      customHeaders,
    );
  }

  @Post('unban/:userId')
  @ResponseMessage('Gỡ cấm thành viên thành công')
  async unbanMember(
    @Param('userId') userId: string,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest(
      'community',
      'POST',
      `/community/unban/${userId}`,
      undefined,
      headers,
    );
  }

  @Post('unmute/:userId')
  @ResponseMessage('Mở khóa chat thành viên thành công')
  async unmuteMember(
    @Param('userId') userId: string,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest(
      'community',
      'POST',
      `/community/unmute/${userId}`,
      undefined,
      headers,
    );
  }
}
