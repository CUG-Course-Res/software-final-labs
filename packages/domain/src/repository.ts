import type { Device } from "./device.js";

export interface DeviceRepository {
  findByProductNo(productNo: string): Promise<Device | null>;
  save(device: Device): Promise<void>;
  deleteByProductNo(productNo: string): Promise<boolean>;
}
