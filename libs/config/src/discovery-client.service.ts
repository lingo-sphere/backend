import { currentAiTrace, measureAiStage } from '@libs/common/src/utils/ai-telemetry.util';
import { budgetSignal } from '@libs/common/src/utils/request-budget.util';
// Cấu hình cổng dịch vụ và môi trường cho các microservices với tính năng gọi liên dịch vụ tổng quát.
import { Injectable, Logger, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface DiscoveredInstance {
  name: string;
  host: string;
  port: number;
  lastHeartbeat: number;
}

export interface CallServiceOptions {
  /** Opt in when a caller needs to distinguish access/quota denial from an outage. */
  throwOnHttpError?: boolean;
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  headers?: Record<string, string>;
  timeout?: number;
  deadlineAt?: number;
  signal?: AbortSignal;
  user?: { user_id?: string; email?: string; role?: string };
}

export class DiscoveryHttpError extends Error {
  constructor(public readonly status: number, public readonly responseBody: unknown) {
    super(`Inter-service request rejected (HTTP ${status})`);
    this.name = 'DiscoveryHttpError';
  }
}

interface CacheEntry {
  instances: DiscoveredInstance[];
  expiresAt: number;
}

@Injectable()
export class DiscoveryClientService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(DiscoveryClientService.name);
  private heartbeatTimer: NodeJS.Timeout;

  private readonly discoveryUrl: string;
  private readonly serviceName: string;
  private readonly host: string;
  private readonly port: number;
  private readonly ttl: number;

  private readonly serviceCache = new Map<string, CacheEntry>();
  private readonly cacheTtlMs = 10000;

  constructor(
    private readonly configService: ConfigService,
    serviceConfigKey: string,
  ) {
    this.discoveryUrl = this.configService.getOrThrow<string>('discovery.url');
    this.ttl = this.configService.getOrThrow<number>('discovery.ttl');

    this.serviceName = this.configService.getOrThrow<string>(`${serviceConfigKey}.name`);
    this.host = this.configService.getOrThrow<string>(`${serviceConfigKey}.host`);
    this.port = this.configService.getOrThrow<number>(`${serviceConfigKey}.port`);
  }

  async onApplicationBootstrap() {
    if (!this.discoveryUrl || !this.serviceName) return;

    await this.registerService();

    const intervalMs = Math.max(5, Math.floor(this.ttl / 2)) * 1000;
    this.heartbeatTimer = setInterval(() => this.sendHeartbeat(), intervalMs);
  }

  async onApplicationShutdown() {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
    }
    await this.deregisterService();
  }

  private async registerService(): Promise<void> {
    try {
      const response = await fetch(`${this.discoveryUrl}/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: this.serviceName,
          host: this.host,
          port: this.port,
        }),
      });

      if (response.ok) {
        this.logger.log(`Successfully registered [${this.serviceName}] with Discovery Server at ${this.discoveryUrl}`);
      } else {
        this.logger.warn(`Failed to register [${this.serviceName}] with Discovery Server: ${response.statusText}`);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unknown error';
      this.logger.warn(`Discovery Server connection error during registration: ${msg}`);
    }
  }

  private async sendHeartbeat(): Promise<void> {
    try {
      const response = await fetch(`${this.discoveryUrl}/heartbeat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: this.serviceName,
          host: this.host,
          port: this.port,
        }),
      });
      if (!response.ok) {
        await this.registerService();
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unknown error';
      this.logger.debug(`Discovery Server heartbeat failed for [${this.serviceName}]: ${msg}`);
    }
  }

  private async deregisterService(): Promise<void> {
    try {
      await fetch(`${this.discoveryUrl}/deregister`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: this.serviceName,
          host: this.host,
          port: this.port,
        }),
      });
      this.logger.log(`Deregistered [${this.serviceName}] from Discovery Server`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unknown error';
      this.logger.warn(`Discovery Server connection error during deregistration: ${msg}`);
    }
  }

  async resolveService(targetServiceName: string, signal?: AbortSignal): Promise<DiscoveredInstance | null> {
    const namesToTry = targetServiceName.endsWith('-service')
      ? [targetServiceName, targetServiceName.replace(/-service$/, '')]
      : [`${targetServiceName}-service`, targetServiceName];

    for (const name of namesToTry) {
      if (signal?.aborted) break;
      const cached = this.serviceCache.get(name);
      if (cached && Date.now() < cached.expiresAt && cached.instances.length > 0) {
        const randomIndex = Math.floor(Math.random() * cached.instances.length);
        return cached.instances[randomIndex];
      }

      try {
        const response = await fetch(`${this.discoveryUrl}/services/${name}`, { signal });
        if (response.ok) {
          const instances: DiscoveredInstance[] = await response.json();
          if (Array.isArray(instances) && instances.length > 0) {
            this.serviceCache.set(name, {
              instances,
              expiresAt: Date.now() + this.cacheTtlMs,
            });
            const randomIndex = Math.floor(Math.random() * instances.length);
            return instances[randomIndex];
          }
        }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Unknown error';
        this.logger.warn(`Failed to resolve service [${name}] via Discovery Server: ${msg}`);
      }
    }

    return null;
  }

  async getAllDiscoveredServices(): Promise<Record<string, DiscoveredInstance[]>> {
    try {
      const response = await fetch(`${this.discoveryUrl}/services`);
      if (response.ok) {
        return await response.json();
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unknown error';
      this.logger.warn(`Failed to fetch all services from Discovery Server: ${msg}`);
    }
    return {};
  }

  async callService<T = unknown>(
    targetServiceName: string,
    endpointPath: string,
    options?: CallServiceOptions,
  ): Promise<T | null> {
    const trace = currentAiTrace();
    if (trace && /\/ai\/evaluations\/(evaluate|explain-test-errors)\//.test(endpointPath)) {
      return measureAiStage('AI_SERVICE_REQUEST', () => this.callServiceRaw<T>(targetServiceName, endpointPath, options), 'AI_CLIENT');
    }
    return this.callServiceRaw<T>(targetServiceName, endpointPath, options);
  }

  private async callServiceRaw<T = unknown>(targetServiceName: string, endpointPath: string, options?: CallServiceOptions): Promise<T | null> {
    let method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' = 'GET';
    let timeout = 5000;

    if (options) {
      if (options.method) {
        method = options.method;
      }
      if (options.timeout) {
        timeout = options.timeout;
      }
    }

    const requestBudget = budgetSignal(timeout, options?.signal, options?.deadlineAt);
    try {
    const path = endpointPath.startsWith('/') ? endpointPath : `/${endpointPath}`;

    let host: string | null = null;
    let port: number | null = null;

    // Discovery must leave time to call the configured address if lookup stalls.
    const discoveryBudget = budgetSignal(
      Math.min(1000, Math.max(0, requestBudget.deadlineAt - Date.now()) / 2),
      requestBudget.signal,
    );
    let discovered: DiscoveredInstance | null;
    try {
      discovered = await this.resolveService(targetServiceName, discoveryBudget.signal);
    } finally {
      discoveryBudget.dispose();
    }
    if (discovered !== null) {
      host = discovered.host === '0.0.0.0' ? '127.0.0.1' : discovered.host;
      port = discovered.port;
    } else {
      const cleanName = targetServiceName.replace(/-service$/, '');
      try {
        const configHost = this.configService.get<string>(`${cleanName}.host`);
        const configPort = this.configService.get<number>(`${cleanName}.port`);
        if (configHost && configPort) {
          host = configHost === '0.0.0.0' ? '127.0.0.1' : configHost;
          port = configPort;
        }
      } catch {
        host = null;
        port = null;
      }
    }

    if (host === null || port === null) {
      this.logger.warn(`Cannot resolve target service [${targetServiceName}] for path [${path}]`);
      return null;
    }

    const url = `http://${host}:${port}${path}`;
    const internalSecret = this.configService.getOrThrow<string>('INTERNAL_GATEWAY_SECRET');
    const requestHeaders: Record<string, string> = {
      'x-ai-deadline-at': String(Math.min(requestBudget.deadlineAt, options?.deadlineAt ?? Infinity)),
      'x-internal-secret': internalSecret,
      authorization: `Bearer internal_${internalSecret}`,
    };

    if (options && options.user) {
      if (options.user.user_id) requestHeaders['x-user-id'] = options.user.user_id;
      if (options.user.email) requestHeaders['x-user-email'] = options.user.email;
      if (options.user.role) requestHeaders['x-user-role'] = options.user.role;
    }

    const trace = currentAiTrace();
    if (trace) requestHeaders['x-ai-trace-id'] = trace.trace_id;
    requestHeaders['x-ai-source-service'] = trace?.source_service || (this.serviceName.includes('practice') ? 'PRACTICE' : this.serviceName.includes('progress') ? 'COURSE' : this.serviceName.includes('exam') ? 'EXAM' : 'DIRECT');
    const isFormData =
      (typeof FormData !== 'undefined' && options?.body instanceof FormData) ||
      (options?.body && typeof (options.body as any).append === 'function');

    if (!isFormData) {
      requestHeaders['Content-Type'] = 'application/json';
    }

    if (options && options.headers) {
      Object.assign(requestHeaders, options.headers);
    }

    try {

      const fetchOptions: RequestInit = {
        method,
        headers: requestHeaders,
        signal: requestBudget.signal,
      };

      if (options && options.body !== undefined && method !== 'GET') {
        fetchOptions.body = isFormData
          ? (options.body as any)
          : typeof options.body === 'string'
          ? options.body
          : JSON.stringify(options.body);
      }

      const response = await fetch(url, fetchOptions);

      if (!response.ok) {
        this.logger.warn(`Inter-service call to [${url}] returned status ${response.status}`);
        if (options?.throwOnHttpError) {
          const body = await response.json().catch(() => null);
          throw new DiscoveryHttpError(response.status, body);
        }
        return null;
      }

      const data = await response.json();
      return data as T;
    } catch (err: unknown) {
      if (options?.throwOnHttpError && err instanceof DiscoveryHttpError) throw err;
      const msg = err instanceof Error ? err.message : 'Unknown error';
      this.logger.warn(`Inter-service call to [${url}] failed: ${msg}`);
      return null;
    }
    } finally { requestBudget.dispose(); }
  }
}
