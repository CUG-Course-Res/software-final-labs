import {
  and,
  eq,
} from "drizzle-orm";
import type { Device, DeviceRepository as DeviceRepositoryPort } from "@software-final/domain";
import { Device as DeviceAggregate } from "@software-final/domain";
import type { AppDatabase } from "./db/client.js";
import { devices, testDetails } from "./db/schema.js";

export class DrizzleDeviceRepository implements DeviceRepositoryPort {
  public constructor(private readonly db: AppDatabase) {}

  public async findByProductNo(productNo: string): Promise<Device | null> {
    const normalizedProductNo = productNo.trim();
    const [deviceRow] = await this.db
      .select()
      .from(devices)
      .where(eq(devices.productNo, normalizedProductNo));

    if (!deviceRow) {
      return null;
    }

    const detailRows = await this.db
      .select()
      .from(testDetails)
      .where(eq(testDetails.productNo, normalizedProductNo));

    return toDeviceAggregate(deviceRow, detailRows);
  }

  public async save(device: Device): Promise<void> {
    const snapshot = device.toSnapshot();

    await this.db.transaction(async (transaction) => {
      await transaction
        .insert(devices)
        .values({
          productNo: snapshot.productNo,
          productName: snapshot.productName ?? null,
          manufacturer: snapshot.manufacturer ?? null,
          model: snapshot.model ?? null,
          origin: snapshot.origin ?? null,
          productionDate: snapshot.productionDate ?? null,
          inspectionAt: snapshot.inspectionAt,
          updatedAt: snapshot.updatedAt,
          result: snapshot.result,
        })
        .onConflictDoUpdate({
          target: devices.productNo,
          set: {
            productName: snapshot.productName ?? null,
            manufacturer: snapshot.manufacturer ?? null,
            model: snapshot.model ?? null,
            origin: snapshot.origin ?? null,
            productionDate: snapshot.productionDate ?? null,
            inspectionAt: snapshot.inspectionAt,
            updatedAt: snapshot.updatedAt,
            result: snapshot.result,
          },
        });

      await transaction
        .delete(testDetails)
        .where(eq(testDetails.productNo, snapshot.productNo));

      await transaction.insert(testDetails).values(
        snapshot.details.map((detail) => ({
          productNo: snapshot.productNo,
          itemCode: detail.itemCode,
          grade: detail.grade,
          targetPoint: detail.targetPoint,
          lowerBound: detail.lowerBound,
          upperBound: detail.upperBound,
          measuredValue: detail.measuredValue,
          result: detail.result,
        })),
      );
    });
  }

  public async deleteByProductNo(productNo: string): Promise<boolean> {
    const deletedRows = await this.db
      .delete(devices)
      .where(eq(devices.productNo, productNo.trim()))
      .returning({ productNo: devices.productNo });

    return deletedRows.length > 0;
  }
}

function toDeviceAggregate(
  deviceRow: typeof devices.$inferSelect,
  detailRows: (typeof testDetails.$inferSelect)[],
): Device {
  return DeviceAggregate.create({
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
  });
}
