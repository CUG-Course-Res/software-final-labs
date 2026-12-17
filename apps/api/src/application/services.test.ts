import { describe, expect, it } from "vitest";
import { Device } from "@software-final/domain";
import type {
  DeviceRepository,
  DeviceSnapshot,
} from "@software-final/domain";
import {
  ApplicationError,
  createApplicationServices,
  type ApplicationPorts,
  type DeviceListQuery,
  type ImportDeviceRow,
  type SaveDeviceInput,
} from "./index.js";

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

  public listSnapshots(): readonly DeviceSnapshot[] {
    return Array.from(this.devices.values(), (device) => device.toSnapshot());
  }
}

class MemoryDeviceQuery {
  public constructor(private readonly store: MemoryDeviceStore) {}

  public async list(
    query: DeviceListQuery = {},
  ): Promise<readonly DeviceSnapshot[]> {
    return this.store.listSnapshots().filter((device) => {
      return (
        (!query.productNo || device.productNo === query.productNo) &&
        (!query.manufacturer || device.manufacturer === query.manufacturer) &&
        (!query.result || device.result === query.result)
      );
    });
  }
}

function createTestServices() {
  const store = new MemoryDeviceStore();
  const ports: ApplicationPorts = {
    deviceRepository: store,
    deviceQuery: new MemoryDeviceQuery(store),
    clock: {
      now: () => new Date("2026-12-16T09:00:00.000Z"),
    },
  };
  const services = createApplicationServices(ports);

  return { services, store };
}

function deviceInput(
  overrides: Partial<SaveDeviceInput> = {},
) {
  return {
    productNo: "PT-001",
    productName: "Precision Meter",
    manufacturer: "Acme",
    model: "M-1",
    origin: "China",
    inspectionAt: new Date("2026-12-16T08:00:00.000Z"),
    details: [
      {
        itemCode: "PT1",
        grade: "A",
        targetPoint: 5,
        lowerBound: 4.9,
        upperBound: 5.1,
        measuredValue: 5,
      },
    ],
    ...overrides,
  };
}

describe("application services", () => {
  it("creates then updates the current data for the same product number", async () => {
    const { services } = createTestServices();

    const created = await services.createOrUpdateDevice(deviceInput());
    const updated = await services.createOrUpdateDevice(
      deviceInput({
        details: [
          {
            itemCode: "PT1",
            grade: "A",
            targetPoint: 5,
            lowerBound: 4.9,
            upperBound: 5.1,
            measuredValue: 5.08,
          },
        ],
      }),
    );

    expect(created.action).toBe("created");
    expect(updated.action).toBe("updated");
    expect(updated.device.details[0]?.measuredValue).toBe(5.08);
    expect(updated.device.updatedAt).toEqual(
      new Date("2026-12-16T09:00:00.000Z"),
    );
  });

  it("deletes a device and its current data through the repository port", async () => {
    const { services } = createTestServices();
    await services.createOrUpdateDevice(deviceInput());

    await expect(services.deleteDevice("PT-001")).resolves.toEqual({
      productNo: "PT-001",
      deleted: true,
    });
    await expect(services.getDevice("PT-001")).resolves.toBeNull();
    await expect(services.deleteDevice("PT-001")).rejects.toMatchObject({
      code: "DEVICE_NOT_FOUND",
    } satisfies Partial<ApplicationError>);
  });

  it("generates a report from the latest saved device data", async () => {
    const { services } = createTestServices();
    await services.createOrUpdateDevice(deviceInput());
    await services.createOrUpdateDevice(
      deviceInput({
        details: [
          {
            itemCode: "PT1",
            grade: "A",
            targetPoint: 5,
            lowerBound: 4.9,
            upperBound: 5.1,
            measuredValue: 5.1,
          },
        ],
      }),
    );

    const report = await services.generateReport("PT-001");

    expect(report.productNo).toBe("PT-001");
    expect(report.details[0]?.measuredValue).toBe(5.1);
    expect(report.result).toBe("qualified");
  });

  it("calculates device-based statistics and monthly distinct workload", async () => {
    const { services } = createTestServices();
    await services.createOrUpdateDevice(deviceInput());
    await services.createOrUpdateDevice(
      deviceInput({
        productNo: "PT-002",
        manufacturer: "Acme",
        details: [
          {
            itemCode: "PT1",
            grade: "A",
            targetPoint: 5,
            lowerBound: 4.9,
            upperBound: 5.1,
            measuredValue: 5.2,
          },
        ],
      }),
    );
    await services.createOrUpdateDevice(
      deviceInput({
        productNo: "PT-003",
        manufacturer: "Other",
        inspectionAt: new Date("2026-11-30T08:00:00.000Z"),
        details: [
          {
            itemCode: "PT1",
            grade: "A",
            targetPoint: 5,
            lowerBound: 4.9,
            upperBound: 5.1,
            measuredValue: 5,
          },
        ],
      }),
    );
    await services.createOrUpdateDevice(
      deviceInput({
        details: [
          {
            itemCode: "PT1",
            grade: "A",
            targetPoint: 5,
            lowerBound: 4.9,
            upperBound: 5.1,
            measuredValue: 5.01,
          },
        ],
      }),
    );

    const statistics = await services.calculateStatistics({
      manufacturer: "Acme",
      workloadMonth: { year: 2026, month: 12 },
    });

    expect(statistics).toEqual({
      totalDevices: 2,
      qualifiedDevices: 1,
      unqualifiedDevices: 1,
      qualificationRate: 0.5,
      monthlyWorkload: 2,
      manufacturerRates: [
        {
          manufacturer: "Acme",
          totalDevices: 2,
          qualifiedDevices: 1,
          qualificationRate: 0.5,
        },
      ],
    });
  });

  it("groups date-filtered statistics by manufacturer including empty manufacturers", async () => {
    const { services } = createTestServices();
    await services.createOrUpdateDevice(
      deviceInput({
        productNo: "PT-001",
        manufacturer: "Acme",
        inspectionAt: new Date("2026-12-10T08:00:00.000Z"),
      }),
    );
    await services.createOrUpdateDevice(
      deviceInput({
        productNo: "PT-002",
        manufacturer: "Beta",
        inspectionAt: new Date("2026-12-11T08:00:00.000Z"),
        details: [
          {
            itemCode: "PT1",
            grade: "A",
            targetPoint: 5,
            lowerBound: 4.9,
            upperBound: 5.1,
            measuredValue: 5.2,
          },
        ],
      }),
    );
    await services.createOrUpdateDevice(
      deviceInput({
        productNo: "PT-003",
        manufacturer: undefined,
        inspectionAt: new Date("2026-12-12T08:00:00.000Z"),
      }),
    );
    await services.createOrUpdateDevice(
      deviceInput({
        productNo: "PT-004",
        manufacturer: "Beta",
        inspectionAt: new Date("2026-11-30T08:00:00.000Z"),
      }),
    );

    const statistics = await services.calculateStatistics({
      inspectionAtFrom: new Date("2026-12-01T00:00:00.000Z"),
      inspectionAtTo: new Date("2026-12-31T23:59:59.999Z"),
    });

    expect(statistics).toEqual({
      totalDevices: 3,
      qualifiedDevices: 2,
      unqualifiedDevices: 1,
      qualificationRate: 2 / 3,
      monthlyWorkload: 0,
      manufacturerRates: [
        {
          manufacturer: "Acme",
          totalDevices: 1,
          qualifiedDevices: 1,
          qualificationRate: 1,
        },
        {
          manufacturer: "Beta",
          totalDevices: 1,
          qualifiedDevices: 0,
          qualificationRate: 0,
        },
        {
          manufacturer: "未填写厂商",
          totalDevices: 1,
          qualifiedDevices: 1,
          qualificationRate: 1,
        },
      ],
    });

    await expect(
      services.calculateStatistics({
        manufacturer: "Beta",
        inspectionAtFrom: new Date("2026-12-01T00:00:00.000Z"),
        inspectionAtTo: new Date("2026-12-31T23:59:59.999Z"),
      }),
    ).resolves.toMatchObject({
      totalDevices: 1,
      qualifiedDevices: 0,
      manufacturerRates: [
        {
          manufacturer: "Beta",
          totalDevices: 1,
          qualifiedDevices: 0,
          qualificationRate: 0,
        },
      ],
    });
  });

  it("saves valid import groups while isolating an invalid device group", async () => {
    const { services } = createTestServices();
    const rows: readonly ImportDeviceRow[] = [
      importRow(1, "PT-001", "PT1", 5),
      importRow(2, "PT-001", "CT1", 1),
      importRow(3, "PT-002", "PT1", 6),
      importRow(4, "PT-002", "PT1", 6),
    ];

    const result = await services.importDevices(rows);

    expect(result.successes.map((item) => item.productNo)).toEqual(["PT-001"]);
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]?.productNo).toBe("PT-002");
    await expect(services.getDevice("PT-001")).resolves.toBeTruthy();
    await expect(services.getDevice("PT-002")).resolves.toBeNull();
  });

  it("rejects an invalid statistics date range", async () => {
    const { services } = createTestServices();

    await expect(
      services.calculateStatistics({
        inspectionAtFrom: new Date("2026-12-20T00:00:00.000Z"),
        inspectionAtTo: new Date("2026-12-01T00:00:00.000Z"),
      }),
    ).rejects.toMatchObject({
      code: "INVALID_DATE_RANGE",
    });
  });
});

function importRow(
  rowNumber: number,
  productNo: string,
  itemCode: string,
  measuredValue: number,
): ImportDeviceRow {
  return {
    rowNumber,
    productNo,
    productName: "Precision Meter",
    manufacturer: "Acme",
    model: "M-1",
    origin: "China",
    inspectionAt: new Date("2026-12-16T08:00:00.000Z"),
    detail: {
      itemCode,
      grade: "A",
      targetPoint: 5,
      lowerBound: 4.9,
      upperBound: 5.1,
      measuredValue,
    },
  };
}
