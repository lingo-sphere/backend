// Kiểm thử ràng buộc tài khoản của request Settings và đăng ký push khi phiên đăng nhập thay đổi.
import { Test } from '@nestjs/testing';
import { ForbiddenException } from '@nestjs/common';
import { ApiGatewayService } from '@apps/api-gateway/src/api-gateway.service';
import { UserGatewayController } from '@apps/api-gateway/src/controllers/user-gateway.controller';
import { NotificationGatewayController } from '@apps/api-gateway/src/controllers/notification-gateway.controller';
import { IUser, UserRole } from '@libs/common/src';

describe('Mobile settings account binding', () => {
  const account: IUser = {
    _id: 'account-b',
    user_id: 'account-b',
    email: 'b@example.invalid',
    role: UserRole.STUDENT,
  };
  const forward = jest.fn().mockResolvedValue({});
  let users: UserGatewayController;
  let notifications: NotificationGatewayController;

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [UserGatewayController, NotificationGatewayController],
      providers: [
        { provide: ApiGatewayService, useValue: { forwardRequest: forward } },
      ],
    }).compile();
    users = module.get(UserGatewayController);
    notifications = module.get(NotificationGatewayController);
  });
  beforeEach(() => forward.mockClear());

  it('rejects a stale settings save before forwarding it under the next account', async () => {
    await expect(
      users.updateMySettings(
        account,
        { study_duration_minutes: 45, expected_user_id: 'account-a' },
        {},
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(forward).not.toHaveBeenCalled();
  });

  it('rejects stale push registration before it can reassign the device', async () => {
    await expect(
      notifications.registerDevice(
        account,
        { expected_user_id: 'account-a', device_id: 'test' },
        {},
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(forward).not.toHaveBeenCalled();
  });

  it('forwards the matching settings request without client-only metadata', async () => {
    await users.updateMySettings(
      account,
      { study_duration_minutes: 45, expected_user_id: 'account-b' },
      {},
    );
    expect(forward).toHaveBeenCalledWith(
      'user',
      'PUT',
      '/users/settings/account-b',
      { study_duration_minutes: 45 },
      {},
    );
  });

  it('keeps existing web clients compatible when they do not send account metadata', async () => {
    await users.updateMySettings(account, { study_duration_minutes: 25 }, {});
    expect(forward).toHaveBeenCalledWith(
      'user',
      'PUT',
      '/users/settings/account-b',
      { study_duration_minutes: 25 },
      {},
    );
  });
});
