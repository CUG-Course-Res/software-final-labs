import { afterEach, describe, expect, it } from "vitest";
import {
  Device,
  type DeviceRepository,
  type DeviceSnapshot,
} from "@software-final/domain";
import {
  createApplicationServices,
  type DeviceListQuery,
} from "./application/index.js";
import { buildApp } from "./app.js";

const openApps: Array<Awaited<ReturnType<typeof buildApp>>> = [];

afterEach(async () => {
  await Promise.all(openApps.splice(0).map((app) => app.close()));
});

describe("health endpoint", () => {
  it("works without a configured database", async () => {
    const app = buildApp({ databaseUrl: "", logger: false });
    openApps.push(app);

    const response = await app.inject({
      method: "GET",
      url: "/health",
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      status: "ok",
      service: "software-final-api",
    });
  });

  it("returns a configuration error for business routes without a database", async () => {
    const app = buildApp({ databaseUrl: "", logger: false });
    openApps.push(app);

    const response = await app.inject({
      method: "GET",
      url: "/api/devices",
    });

    expect(response.statusCode).toBe(503);
    expect(response.json()).toEqual({
      error: {
        code: "DATABASE_NOT_CONFIGURED",
        message: "DATABASE_URL is not configured.",
      },
    });
  });
});

describe("device HTTP API", () => {
  it("creates, updates, queries, reports, and deletes a device", async () => {
    const app = createTestApp();

    const created = await app.inject({
      method: "POST",
      url: "/api/devices",
      payload: devicePayload(),
    });
    expect(created.statusCode).toBe(201);
    expect(created.json()).toMatchObject({
      action: "created",
      device: {
        productNo: "PT-001",
        result: "qualified",
      },
    });

    const updated = await app.inject({
      method: "POST",
      url: "/api/devices",
      payload: devicePayload({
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
      }),
    });
    expect(updated.statusCode).toBe(200);
    expect(updated.json()).toMatchObject({
      action: "updated",
      device: {
        productNo: "PT-001",
        result: "unqualified",
        details: [{ measuredValue: 21, result: "unqualified" }],
      },
    });

    const list = await app.inject({
      method: "GET",
      url: "/api/devices?manufacturer=Acme&result=unqualified",
    });
    expect(list.statusCode).toBe(200);
    expect(list.json().devices).toHaveLength(1);
    expect(list.json().devices[0].productNo).toBe("PT-001");

    const mismatch = await app.inject({
      method: "PUT",
      url: "/api/devices/PT-001",
      payload: devicePayload({ productNo: "PT-002" }),
    });
    expect(mismatch.statusCode).toBe(400);
    expect(mismatch.json()).toEqual({
      error: {
        code: "INVALID_REQUEST",
        message: "The body productNo must match the path productNo.",
      },
    });

    const report = await app.inject({
      method: "GET",
      url: "/api/devices/PT-001/report",
    });
    expect(report.statusCode).toBe(200);
    expect(report.json()).toMatchObject({
      productNo: "PT-001",
      result: "unqualified",
      details: [{ measuredValue: 21 }],
    });

    const deleted = await app.inject({
      method: "DELETE",
      url: "/api/devices/PT-001",
    });
    expect(deleted.statusCode).toBe(200);
    expect(deleted.json()).toEqual({
      productNo: "PT-001",
      deleted: true,
    });

    const missing = await app.inject({
      method: "GET",
      url: "/api/devices/PT-001",
    });
    expect(missing.statusCode).toBe(404);
    expect(missing.json()).toEqual({
      error: {
        code: "DEVICE_NOT_FOUND",
        message: 'Device "PT-001" was not found.',
      },
    });
  });

  it("calculates device statistics and imports grouped rows", async () => {
    const app = createTestApp();

    await app.inject({
      method: "POST",
      url: "/api/devices",
      payload: devicePayload(),
    });
    await app.inject({
      method: "POST",
      url: "/api/devices",
      payload: devicePayload({
        productNo: "PT-002",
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
      }),
    });

    const statistics = await app.inject({
      method: "GET",
      url: "/api/statistics?manufacturer=Acme&inspectionAtFrom=2026-12-01T00:00:00.000Z&inspectionAtTo=2026-12-31T23:59:59.999Z&workloadYear=2026&workloadMonth=12",
    });
    expect(statistics.statusCode).toBe(200);
    expect(statistics.json()).toEqual({
      totalDevices: 2,
      qualifiedDevices: 1,
      unqualifiedDevices: 1,
      qualificationRate: 0.5,
      monthlyWorkload: 2,
    });

    const imported = await app.inject({
      method: "POST",
      url: "/api/import/rows",
      payload: [
        importRow(1, "PT-003", "PT1", 20),
        importRow(2, "PT-003", "CT1", 5),
      ],
    });
    expect(imported.statusCode).toBe(200);
    expect(imported.json().successes).toHaveLength(1);
    expect(imported.json().successes[0]).toMatchObject({
      productNo: "PT-003",
      action: "created",
    });

    const importedDevice = await app.inject({
      method: "GET",
      url: "/api/devices/PT-003",
    });
    expect(importedDevice.statusCode).toBe(200);
    expect(importedDevice.json().details).toHaveLength(2);
  });

  it("maps malformed input and missing reports to the documented error shape", async () => {
    const app = createTestApp();

    const invalid = await app.inject({
      method: "POST",
      url: "/api/devices",
      payload: {
        productNo: "PT-001",
        inspectionAt: "not-a-date",
        details: [],
      },
    });
    expect(invalid.statusCode).toBe(400);
    expect(invalid.json()).toEqual({
      error: {
        code: "INVALID_REQUEST",
        message: "request body.inspectionAt must be a valid ISO date string.",
      },
    });

    const missingReport = await app.inject({
      method: "GET",
      url: "/api/devices/MISSING/report",
    });
    expect(missingReport.statusCode).toBe(404);
    expect(missingReport.json()).toEqual({
      error: {
        code: "DEVICE_NOT_FOUND",
        message: 'Device "MISSING" was not found.',
      },
    });
  });
});

function createTestApp() {
  const store = new MemoryDeviceStore();
  const services = createApplicationServices({
    deviceRepository: store,
    deviceQuery: new MemoryDeviceQuery(store),
    clock: {
      now: () => new Date("2026-12-16T09:00:00.000Z"),
    },
  });
  const app = buildApp({ services, logger: false });
  openApps.push(app);
  return app;
}

class MemoryDeviceStore implements DeviceRepository {
  private readonly devices = new Map<string, Device>();

  public async findByProductNo(productNo: string): Promise<Device | null> {
    return this.devices.get(productNo.trim()) ?? null;
  }

  public async save(device: Device): Promise<void> {
    this.devices.set(device.productNo, device);
  }

  public async deleteByProductNo(productNo: string): Promise<boolean> {
    return this.devices.delete(productNo.trim());
  }

  public snapshots(): readonly DeviceSnapshot[] {
    return Array.from(this.devices.values(), (device) => device.toSnapshot());
  }
}

class MemoryDeviceQuery {
  public constructor(private readonly store: MemoryDeviceStore) {}

  public async list(
    query: DeviceListQuery = {},
  ): Promise<readonly DeviceSnapshot[]> {
    return this.store.snapshots().filter((device) => {
      return (
        (!query.productNo || device.productNo === query.productNo) &&
        (!query.manufacturer || device.manufacturer === query.manufacturer) &&
        (!query.result || device.result === query.result)
      );
    });
  }
}

function devicePayload(
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    productNo: "PT-001",
    productName: "二次压降检测仪",
    manufacturer: "Acme",
    model: "Model-1",
    origin: "中国",
    productionDate: "2026-01-01",
    inspectionAt: "2026-12-16T08:00:00.000Z",
    details: [
      {
        itemCode: "PT1",
        grade: "100 V",
        targetPoint: 20,
        lowerBound: 19.6,
        upperBound: 20.4,
        measuredValue: 20,
      },
    ],
    ...overrides,
  };
}

function importRow(
  rowNumber: number,
  productNo: string,
  itemCode: string,
  measuredValue: number,
): Record<string, unknown> {
  return {
    rowNumber,
    productNo,
    productName: "二次压降检测仪",
    manufacturer: "Acme",
    model: "Model-1",
    origin: "中国",
    inspectionAt: "2026-12-16T08:00:00.000Z",
    detail: {
      itemCode,
      grade: itemCode === "PT1" ? "100 V" : "5 A",
      targetPoint: itemCode === "PT1" ? 20 : 5,
      lowerBound: itemCode === "PT1" ? 19.6 : 4.9,
      upperBound: itemCode === "PT1" ? 20.4 : 5.1,
      measuredValue,
    },
  };
}
