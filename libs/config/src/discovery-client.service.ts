import { Injectable, Logger, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface DiscoveredInstance {
  name: string;
  host: string;
  port: number;
  lastHeartbeat: number;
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

  constructor(
    private readonly configService: ConfigService,
    serviceConfigKey: string,
  ) {
    this.discoveryUrl = this.configService.get<string>('discovery.url') || process.env.DISCOVERY_URL || 'http://localhost:8500';
    this.ttl = this.configService.get<number>('discovery.ttl') || 30;

    this.serviceName = this.configService.get<string>(`${serviceConfigKey}.name`) || serviceConfigKey;
    this.host = this.configService.get<string>(`${serviceConfigKey}.host`) || '0.0.0.0';
    this.port = this.configService.get<number>(`${serviceConfigKey}.port`) || 3000;
  }

  async onApplicationBootstrap() {
    if (!this.discoveryUrl || !this.serviceName) return;

    await this.registerService();

    // Send heartbeat every (TTL / 2) seconds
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
    try {
      const response = await fetch(`${this.discoveryUrl}/services/${targetServiceName}`);
      if (response.ok) {
        const instances: DiscoveredInstance[] = await response.json();
        if (instances && instances.length > 0) {
          // Return a random active instance (simple Round-Robin / Load Balancing)
          const randomIndex = Math.floor(Math.random() * instances.length);
          return instances[randomIndex];
        }
      }
    } catch (err: any) {
      this.logger.warn(`Failed to resolve service [${targetServiceName}] via Discovery Server: ${err.message}`);
    }
    return null;
  }
}
