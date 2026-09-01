/**
 * @file session-stream.service.ts
 * @description Service xử lý các logic nghiệp vụ chính cho dịch vụ session-stream
 */

import { RabbitMQService } from '@libs/common/src/rabbitmq/rabbitmq.service';
import { RedisService } from '@libs/common/src/redis/redis.service';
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

  constructor(
    private readonly rabbitMQService: RabbitMQService,
    private readonly redisService: RedisService,
  ) {}

  async onModuleInit() {
    await this.rabbitMQService.consume<{ event?: string; user_id?: string; new_session_id?: string }>(
      'auth_session_queue',
      async (data) => {
        if (data?.event === 'SESSION_TERMINATED' && data?.user_id && data?.new_session_id) {
          await this.terminateUserOldSessions(data.user_id, data.new_session_id);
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

  async terminateUserOldSessions(userId: string, newSessionId: string): Promise<void> {
    let terminatedCount = 0;
    const targetUserId = String(userId);
    const targetNewSession = String(newSessionId);

    let latestActiveSession: string | null = null;
    try {
      latestActiveSession = await this.redisService.get<string>(`active_session:${targetUserId}`);
    } catch {
      // Redis fallback
    }

    const safeActiveSession = latestActiveSession || targetNewSession;
    this.logger.log(`[terminateUserOldSessions] 🔍 checking userId=${userId}, newSessionId=${newSessionId}, latestInRedis=${safeActiveSession}. Active connections count=${this.connections.size}`);

    for (const [key, conn] of this.connections.entries()) {
      const isSameUser = String(conn.userId) === targetUserId;
      const isOldSession = String(conn.sessionId) !== targetNewSession && String(conn.sessionId) !== String(safeActiveSession);
      this.logger.log(`  -> Connection key=${key}, conn.userId=${conn.userId} (match=${isSameUser}), conn.sessionId=${conn.sessionId} (isOldSession=${isOldSession})`);

      if (isSameUser && isOldSession) {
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
