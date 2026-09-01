/**
 * @file service-instance.interface.ts
 * @description Mã nguồn thành phần service-instance.interface.ts
 */

export interface ServiceInstance {
  name: string;
  host: string;
  port: number;
  lastHeartbeat: number;
}
