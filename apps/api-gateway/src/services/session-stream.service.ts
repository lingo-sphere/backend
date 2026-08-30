import { RabbitMQService } from '@libs/common/src/rabbitmq/rabbitmq.service';
import { Injectable, Logger, MessageEvent, OnModuleInit } from '@nestjs/common';
import { Observable, Subject } from 'rxjs';

interface SessionStreamConnection {
  userId: string;
  sessionId: string;
  subject: Subject<MessageEvent>;
}

@Injectable()
export class SessionStreamService implements OnModuleInit {
  private readonly logger = new Logger(SessionStreamService.name);
  private readonly connections = new Map<string, SessionStreamConnection>();

  constructor(private readonly rabbitMQService: RabbitMQService) {}

  async onModuleInit() {
    await this.rabbitMQService.consume<{ event?: string; user_id?: string; new_session_id?: string }>(
      'auth_session_queue',
      async (data) => {
        if (data?.event === 'SESSION_TERMINATED' && data?.user_id && data?.new_session_id) {
          this.terminateUserOldSessions(data.user_id, data.new_session_id);
        }
      },
    );
  }

  createStream(userId: string, sessionId: string): Observable<MessageEvent> {
    const connectionKey = `${userId}_${sessionId}_${Date.now()}`;
    const subject = new Subject<MessageEvent>();

    this.connections.set(connectionKey, { userId: String(userId), sessionId: String(sessionId), subject });
    this.logger.log(`[SSE] 🟢 Đã kết nối Stream cho User [${userId}] (Session: ${sessionId})`);

    return new Observable<MessageEvent>((observer) => {
      observer.next({
        data: JSON.stringify({ type: 'CONNECTED', session_id: sessionId, timestamp: Date.now() }),
      });

      const subscription = subject.subscribe(observer);

      return () => {
        subscription.unsubscribe();
        this.connections.delete(connectionKey);
        this.logger.log(`[SSE] 🔴 Đã ngắt kết nối Stream cho User [${userId}]`);
      };
    });
  }

  terminateUserOldSessions(userId: string, newSessionId: string): void {
    let terminatedCount = 0;
    const targetUserId = String(userId);
    const targetNewSession = String(newSessionId);

    for (const [key, conn] of this.connections.entries()) {
      if (String(conn.userId) === targetUserId && String(conn.sessionId) !== targetNewSession) {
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
      this.logger.warn(`[SSE Kickout] 🚨 Đã bắn tín hiệu đá văng ${terminatedCount} thiết bị cũ của User [${userId}]!`);
    }
  }
}
