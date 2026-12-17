import {
  and,
  asc,
  eq,
  inArray,
} from "drizzle-orm";
import {
  Device,
  type DeviceSnapshot,
} from "@software-final/domain";
import type {
  DeviceListQuery,
  DeviceQueryPort,
} from "../application/index.js";
import type { AppDatabase } from "./db/client.js";
import { devices, testDetails } from "./db/schema.js";

export class DrizzleDeviceQuery implements DeviceQueryPort {
  public constructor(private readonly db: AppDatabase) {}

  public async list(
    query: DeviceListQuery = {},
  ): Promise<readonly DeviceSnapshot[]> {
    const conditions = [];

    if (query.productNo) {
      conditions.push(eq(devices.productNo, query.productNo.trim()));
    }
    if (query.manufacturer) {
      conditions.push(eq(devices.manufacturer, query.manufacturer));
    }
    if (query.result) {
      conditions.push(eq(devices.result, query.result));
    }

    const deviceRows = await this.db
      .select()
      .from(devices)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(asc(devices.productNo));

    if (deviceRows.length === 0) {
      return [];
    }

    const productNos = deviceRows.map((device) => device.productNo);
    const detailRows = await this.db
      .select()
      .from(testDetails)
      .where(inArray(testDetails.productNo, productNos));
    const detailsByProductNo = new Map<string, typeof detailRows>();

    for (const detail of detailRows) {
      const current = detailsByProductNo.get(detail.productNo) ?? [];
      current.push(detail);
      detailsByProductNo.set(detail.productNo, current);
    }

    return deviceRows.map((deviceRow) =>
      toDeviceSnapshot(
        deviceRow,
        detailsByProductNo.get(deviceRow.productNo) ?? [],
      ),
    );
  }
}

function toDeviceSnapshot(
  deviceRow: typeof devices.$inferSelect,
  detailRows: readonly (typeof testDetails.$inferSelect)[],
): DeviceSnapshot {
  return Device.create({
    productNo: deviceRow.productNo,
    productName: deviceRow.productName ?? undefined,
    manufacturer: deviceRow.manufacturer ?? undefined,
    model: deviceRow.model ?? undefined,
    origin: deviceRow.origin ?? undefined,
    productionDate: deviceRow.productionDate ?? undefined,
    inspectionAt: deviceRow.inspectionAt,
    updatedAt: deviceRow.updatedAt,
    details: detailRows.map((detail) => ({
      itemCode: detail.itemCode,
      grade: detail.grade,
      targetPoint: detail.targetPoint,
      lowerBound: detail.lowerBound,
      upperBound: detail.upperBound,
      measuredValue: detail.measuredValue,
    })),
  }).toSnapshot();
}
