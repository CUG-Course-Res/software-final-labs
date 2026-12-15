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
const productNo = "VERIFY-PT-CT-001";

const firstDevice = Device.create({
  productNo,
  productName: "持久化验证设备",
  manufacturer: "验证厂商",
  model: "Model-1",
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
  await repository.save(firstDevice);
  const saved = await repository.findByProductNo(productNo);
  assert(saved?.result === "qualified", "initial save should be qualified");
  assert(saved?.currentDetails.length === 2, "initial save should have two details");

  firstDevice.updateCurrentData({
    productName: "持久化验证设备",
    manufacturer: "验证厂商",
    model: "Model-1",
    origin: "中国",
    inspectionAt: new Date("2026-12-17T08:00:00.000Z"),
    updatedAt: new Date("2026-12-17T08:01:00.000Z"),
    details: [
      {
        itemCode: "PT1",
        grade: "100 V",
        targetPoint: 20,
        lowerBound: 19.6,
        upperBound: 20.4,
        measuredValue: 21,
      },
    ],
  });

  await repository.save(firstDevice);
  const updated = await repository.findByProductNo(productNo);
  assert(updated?.result === "unqualified", "updated result should be unqualified");
  assert(updated?.currentDetails.length === 1, "update should replace details");
  assert(
    updated?.currentDetails[0]?.measuredValue === 21,
    "updated measured value should be persisted",
  );

  assert(
    await repository.deleteByProductNo(productNo),
    "delete should remove the device",
  );
  assert(
    (await repository.findByProductNo(productNo)) === null,
    "deleted device should not be found",
  );

  console.log("Persistence verification passed: save, update, and delete.");
} finally {
  await database.pool.end();
}

function assert(condition: boolean, message: string): asserts condition {
  if (!condition) {
    throw new Error(message);
  }
}
