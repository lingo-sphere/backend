/**
 * @file discovery-client.service.ts
 * @description Cấu hình cổng dịch vụ và môi trường cho các microservices
 */

import { Injectable, Logger, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface DiscoveredInstance {
  name: string;
  host: string;
  port: number;
  lastHeartbeat: number;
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

  // In-memory cache for dynamic service resolution with 10s TTL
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
    } catch (err: any) {
      this.logger.warn(`Discovery Server connection error during registration: ${err.message}`);
    }
  }

  private async sendHeartbeat(): Promise<void> {
    try {
      await fetch(`${this.discoveryUrl}/heartbeat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: this.serviceName,
          host: this.host,
          port: this.port,
        }),
      });
    } catch (err: any) {
      this.logger.debug(`Discovery Server heartbeat failed for [${this.serviceName}]: ${err.message}`);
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
    } catch (err: any) {
      this.logger.warn(`Discovery Server connection error during deregistration: ${err.message}`);
    }
  }

  async resolveService(targetServiceName: string): Promise<DiscoveredInstance | null> {
    const namesToTry = targetServiceName.endsWith('-service')
      ? [targetServiceName, targetServiceName.replace(/-service$/, '')]
      : [`${targetServiceName}-service`, targetServiceName];

    for (const name of namesToTry) {
      // 1. Check in-memory cache first (latency < 0.1ms)
      const cached = this.serviceCache.get(name);
      if (cached && Date.now() < cached.expiresAt && cached.instances.length > 0) {
        const randomIndex = Math.floor(Math.random() * cached.instances.length);
        return cached.instances[randomIndex];
      }

      // 2. Fetch from Discovery Server if cache miss or expired
      try {
        const response = await fetch(`${this.discoveryUrl}/services/${name}`);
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
      } catch (err: any) {
        this.logger.warn(`Failed to resolve service [${name}] via Discovery Server: ${err.message}`);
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
    } catch (err: any) {
      this.logger.warn(`Failed to fetch all services from Discovery Server: ${err.message}`);
    }
    return {};
  }
}
