/**
 * @file discovery-server.service.ts
 * @description Service xử lý các logic nghiệp vụ chính cho dịch vụ discovery-server
 */

import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ServiceInstance } from '@apps/discovery-server/src/interfaces/service-instance.interface';

@Injectable()
export class DiscoveryServerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(DiscoveryServerService.name);
  private readonly registry = new Map<string, ServiceInstance[]>();
  private evictionTimer: NodeJS.Timeout;
  private readonly ttl: number;

  constructor(private readonly configService: ConfigService) {
    this.ttl = this.configService.getOrThrow<number>('discovery.ttl');
  }

  onModuleInit() {
    this.evictionTimer = setInterval(() => this.evictStaleServices(), 10000);
    this.logger.log(`Discovery Server initialized with TTL=${this.ttl}s`);
    console.log(`📡 [DISCOVERY SERVER] Started successfully on port ${this.configService.getOrThrow<number>('discovery.port')}`);
  }

  onModuleDestroy() {
    if (this.evictionTimer) {
      clearInterval(this.evictionTimer);
    }
  }

  register(name: string, host: string, port: number): ServiceInstance {
    let instances = this.registry.get(name);
    if (!instances) {
      instances = [];
    }
    const existingIndex = instances.findIndex(inst => inst.host === host && inst.port === port);

    const instance: ServiceInstance = {
      name,
      host,
      port,
      lastHeartbeat: Date.now(),
    };

    if (existingIndex >= 0) {
      instances[existingIndex] = instance;
    } else {
      instances.push(instance);
    }

    this.registry.set(name, instances);
    
    console.log(`🔌 [DISCOVERY SERVER] 👉 Service Connected & Registered: [${name}] -> http://${host}:${port}`);
    this.logger.log(`Registered service: ${name} at http://${host}:${port}`);
    return instance;
  }

  heartbeat(name: string, host: string, port: number): boolean {
    const instances = this.registry.get(name);
    if (!instances) return false;

    const instance = instances.find(inst => inst.host === host && inst.port === port);
    if (instance) {
      instance.lastHeartbeat = Date.now();
      return true;
    }

    this.register(name, host, port);
    return true;
  }

  deregister(name: string, host: string, port: number): boolean {
    const instances = this.registry.get(name);
    if (!instances) return false;

    const filtered = instances.filter(inst => !(inst.host === host && inst.port === port));
    if (filtered.length > 0) {
      this.registry.set(name, filtered);
    } else {
      this.registry.delete(name);
    }

    console.log(`❌ [DISCOVERY SERVER] 👈 Service Disconnected & Deregistered: [${name}] -> http://${host}:${port}`);
    this.logger.log(`Deregistered service: ${name} at http://${host}:${port}`);
    return true;
  }

  getAllServices(): Record<string, ServiceInstance[]> {
    const result: Record<string, ServiceInstance[]> = {};
    for (const [name, instances] of this.registry.entries()) {
      result[name] = instances;
    }
    return result;
  }

  getService(name: string): ServiceInstance[] {
    return this.registry.get(name) || [];
  }

  private evictStaleServices() {
    const now = Date.now();
    const ttlMs = this.ttl * 1000;

    for (const [name, instances] of this.registry.entries()) {
      const activeInstances = instances.filter(inst => now - inst.lastHeartbeat <= ttlMs);
      if (activeInstances.length !== instances.length) {
        if (activeInstances.length > 0) {
          this.registry.set(name, activeInstances);
        } else {
          this.registry.delete(name);
        }
        console.log(`⚠️ [DISCOVERY SERVER] Evicted stale instance(s) for service: [${name}]`);
        this.logger.warn(`Evicted stale instance(s) for service: ${name}`);
      }
    }
  }
}
