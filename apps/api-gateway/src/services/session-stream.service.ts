// Service điều phối SSE stream và xử lý kết thúc phiên đăng nhập đa thiết bị
import { RabbitMQService } from '@libs/common/src/rabbitmq/rabbitmq.service';
import { RedisService } from '@libs/common/src/redis/redis.service';
import { Injectable, Logger, MessageEvent, OnModuleInit } from '@nestjs/common';
import { Observable, Subject } from 'rxjs';

interface SessionStreamConnection {
  userId: string;
  sessionId: string;
  isStaff: boolean;
  subject: Subject<MessageEvent>;
}

@Injectable()
export class SessionStreamService implements OnModuleInit {
  private readonly logger = new Logger(SessionStreamService.name);
  private readonly connections = new Map<string, SessionStreamConnection>();

  constructor(
    private readonly rabbitMQService: RabbitMQService,
    private readonly redisService: RedisService,
  ) {}

  async onModuleInit() {
    await this.rabbitMQService.consume<{ event?: string; user_id?: string; new_session_id?: string; role?: string }>(
      'auth_session_queue',
      async (data) => {
        if (data?.event === 'SESSION_TERMINATED' && data?.user_id && data?.new_session_id) {
          await this.terminateUserOldSessions(data.user_id, data.new_session_id, data.role);
        }
      },
    );
  }

  createStream(userId: string, sessionId: string, role?: string): Observable<MessageEvent> {
    const isStaff = role === 'ADMIN' || role === 'INSTRUCTOR';
    const connectionKey = `${userId}_${sessionId}_${Date.now()}`;
    const subject = new Subject<MessageEvent>();

    this.connections.set(connectionKey, { userId: String(userId), sessionId: String(sessionId), isStaff, subject });
    this.logger.log(`[SSE] Đã kết nối Stream cho User [${userId}] (Session: ${sessionId}, isStaff: ${isStaff})`);

    return new Observable<MessageEvent>((observer) => {
      observer.next({
        data: JSON.stringify({ type: 'CONNECTED', session_id: sessionId, timestamp: Date.now() }),
      });

      const subscription = subject.subscribe(observer);

      return () => {
        subscription.unsubscribe();
        this.connections.delete(connectionKey);
        this.logger.log(`[SSE] Đã ngắt kết nối Stream cho User [${userId}]`);
      };
    });
  }

  async terminateUserOldSessions(userId: string, newSessionId: string, role?: string): Promise<void> {
    let terminatedCount = 0;
    const targetUserId = String(userId);
    const targetNewSession = String(newSessionId);
    const hasRoleFilter = typeof role === 'string' && role.length > 0;
    const isTargetStaff = role === 'ADMIN' || role === 'INSTRUCTOR';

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
        conn.subject.next({
          data: JSON.stringify({
            type: 'SESSION_TERMINATED',
            message: 'Tài khoản của bạn vừa được đăng nhập trên một thiết bị khác. Bạn đã bị đăng xuất.',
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
