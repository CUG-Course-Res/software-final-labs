import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";
import { Device } from "@software-final/domain";
import { createDb } from "./db/client.js";
import { DrizzleDeviceRepository } from "./device-repository.js";

const envFile = new URL("../../../../.env", import.meta.url);

if (existsSync(envFile)) {
  loadEnvFile(envFile);
}

const database = createDb();
const repository = new DrizzleDeviceRepository(database.db);

const device = Device.create({
  productNo: "SEED-PT-CT-001",
  productName: "二次压降检测仪",
  manufacturer: "示例厂商",
  model: "Model-1",
  origin: "中国",
  inspectionAt: new Date("2026-12-16T08:00:00.000Z"),
  updatedAt: new Date("2026-12-16T08:00:00.000Z"),
  details: [
    {
      itemCode: "PT1",
      grade: "100 V",
      targetPoint: 20,
      lowerBound: 19.6,
      upperBound: 20.4,
      measuredValue: 20,
    },
    {
      itemCode: "CT1",
      grade: "5 A",
      targetPoint: 5,
      lowerBound: 4.9,
      upperBound: 5.1,
      measuredValue: 4.99,
    },
  ],
});

try {
  await repository.save(device);
  console.log(`Seeded ${device.productNo}.`);
} finally {
  await database.pool.end();
}
