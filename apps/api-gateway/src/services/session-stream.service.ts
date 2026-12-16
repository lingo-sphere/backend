// Service điều phối SSE stream và xử lý kết thúc phiên đăng nhập đa thiết bị
import { RabbitMQService } from '@libs/common/src/rabbitmq/rabbitmq.service';
import { RedisService } from '@libs/common/src/redis/redis.service';
import { isStaffRole } from '@libs/common/src/constants/rbac.constants';
import { Injectable, Logger, MessageEvent, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Observable, Subject } from 'rxjs';
import Redis from 'ioredis';

interface SessionStreamConnection {
  userId: string;
  sessionId: string;
  isStaff: boolean;
  subject: Subject<MessageEvent>;
}

@Injectable()
export class SessionStreamService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(SessionStreamService.name);
  private readonly connections = new Map<string, SessionStreamConnection>();
  private subscriberClient: Redis | null = null;
  private readonly KICKOUT_CHANNEL = 'lingo_session_kickout';
  private readonly USER_REALTIME_CHANNEL = 'lingo_user_realtime_event';

  constructor(
    private readonly rabbitMQService: RabbitMQService,
    private readonly redisService: RedisService,
  ) {}

  async onModuleInit() {
    await this.initRedisSubscriber();

    await this.rabbitMQService.consume<{ event?: string; user_id?: string; new_session_id?: string; role?: string; message?: string; reason?: string }>(
      'auth_session_queue',
      async (data) => {
        if (data?.event === 'SESSION_TERMINATED' && data?.user_id && data?.new_session_id) {
          await this.terminateUserOldSessions(data.user_id, data.new_session_id, data.role, data.message, data.reason);
        }
      },
    );
  }

  async onModuleDestroy() {
    if (this.subscriberClient) {
      await this.subscriberClient.quit().catch(() => null);
      this.subscriberClient = null;
    }
  }

  private async initRedisSubscriber() {
    try {
      this.subscriberClient = this.redisService.getClient().duplicate();
      await this.subscriberClient.subscribe(
        this.KICKOUT_CHANNEL,
        this.USER_REALTIME_CHANNEL,
      );

      this.subscriberClient.on('message', async (channel, message) => {
        if (channel === this.KICKOUT_CHANNEL) {
          try {
            const data = JSON.parse(message) as { user_id?: string; new_session_id?: string; role?: string; message?: string; reason?: string };
            if (data?.user_id && data?.new_session_id) {
              await this.terminateLocalSessions(data.user_id, data.new_session_id, data.role, data.message, data.reason);
            }
          } catch {
          }
        } else if (channel === this.USER_REALTIME_CHANNEL) {
          try {
            const data = JSON.parse(message) as Record<string, unknown> & {
              user_id?: string;
              type?: string;
            };
            if (data?.user_id && data?.type) {
              const { user_id, ...eventPayload } = data;
              this.pushUserEvent(String(user_id), eventPayload);
            }
          } catch {
          }
        }
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.warn(`[Redis Subscriber Error]: ${msg}`);
    }
  }

  private pushUserEvent(userId: string, payload: Record<string, unknown>): void {
    const targetUserId = String(userId);
    const serialized = JSON.stringify({
      ...payload,
      timestamp: typeof payload.timestamp === 'number' ? payload.timestamp : Date.now(),
    });
    for (const conn of this.connections.values()) {
      if (String(conn.userId) !== targetUserId) continue;
      try {
        conn.subject.next({ data: serialized });
      } catch {
      }
    }
  }

  createStream(userId: string, sessionId: string, role?: string): Observable<MessageEvent> {
    const isStaff = isStaffRole(role);
    const connectionKey = `${userId}_${sessionId}_${Date.now()}`;
    const subject = new Subject<MessageEvent>();

    this.connections.set(connectionKey, { userId: String(userId), sessionId: String(sessionId), isStaff, subject });
    this.logger.log(`[SSE] Đã kết nối Stream cho User [${userId}] (Session: ${sessionId}, isStaff: ${isStaff})`);

    return new Observable<MessageEvent>((observer) => {
      observer.next({
        data: JSON.stringify({ type: 'CONNECTED', session_id: sessionId, timestamp: Date.now() }),
      });

      const heartbeat = setInterval(() => {
        try {
          observer.next({
            data: JSON.stringify({ type: 'PING', timestamp: Date.now() }),
          });
        } catch {
          clearInterval(heartbeat);
        }
      }, 15000);

      const subscription = subject.subscribe(observer);

      return () => {
        clearInterval(heartbeat);
        subscription.unsubscribe();
        this.connections.delete(connectionKey);
        this.logger.log(`[SSE] Đã ngắt kết nối Stream cho User [${userId}]`);
      };
    });
  }

  async terminateUserOldSessions(userId: string, newSessionId: string, role?: string, customMessage?: string, reason?: string): Promise<void> {
    try {
      await this.redisService.getClient().publish(
        this.KICKOUT_CHANNEL,
        JSON.stringify({ user_id: userId, new_session_id: newSessionId, role, message: customMessage, reason }),
      );
    } catch {
    }
    await this.terminateLocalSessions(userId, newSessionId, role, customMessage, reason);
  }

  private async terminateLocalSessions(userId: string, newSessionId: string, role?: string, customMessage?: string, reason?: string): Promise<void> {
    let terminatedCount = 0;
    const targetUserId = String(userId);
    const targetNewSession = String(newSessionId);
    const hasRoleFilter = typeof role === 'string' && role.length > 0;
    const isTargetStaff = isStaffRole(role);

    const sessionKey = hasRoleFilter
      ? isTargetStaff ? `active_session:${targetUserId}:admin` : `active_session:${targetUserId}:client`
      : `active_session:${targetUserId}`;

    let latestActiveSession: string | null = null;
    try {
      latestActiveSession = await this.redisService.get<string>(sessionKey);
      if (!latestActiveSession && hasRoleFilter) {
        latestActiveSession = await this.redisService.get<string>(`active_session:${targetUserId}`);
      }
    } catch {
    }

    const safeActiveSession = latestActiveSession || targetNewSession;

    for (const [key, conn] of this.connections.entries()) {
      const isSameUser = String(conn.userId) === targetUserId;
      if (!isSameUser) continue;

      if (hasRoleFilter && conn.isStaff !== isTargetStaff) {
        continue;
      }

      const isOldSession = String(conn.sessionId) !== targetNewSession && String(conn.sessionId) !== String(safeActiveSession);

      if (isOldSession) {
        const isAccountBlocked =
          reason === 'ACCOUNT_BLOCKED' ||
          targetNewSession.startsWith('account_blocked_') ||
          Boolean(customMessage && customMessage.toLowerCase().includes('khóa'));
        const resolvedReason = isAccountBlocked ? 'ACCOUNT_BLOCKED' : 'OTHER_DEVICE';
        const resolvedMessage =
          customMessage ||
          (isAccountBlocked
            ? 'Tài khoản của bạn đã bị tạm khóa bởi Quản trị viên. Bạn đã bị đăng xuất.'
            : 'Tài khoản của bạn vừa được đăng nhập trên một thiết bị khác. Bạn đã bị đăng xuất.');
        conn.subject.next({
          data: JSON.stringify({
            type: 'SESSION_TERMINATED',
            reason: resolvedReason,
            message: resolvedMessage,
            timestamp: Date.now(),
          }),
        });
        conn.subject.complete();
        this.connections.delete(key);
        terminatedCount++;
      }
    }

    if (terminatedCount > 0) {
      this.logger.warn(`[SSE Kickout] Đã bắn tín hiệu đá văng ${terminatedCount} thiết bị cũ của User [${userId}]!`);
    }
  }
}
