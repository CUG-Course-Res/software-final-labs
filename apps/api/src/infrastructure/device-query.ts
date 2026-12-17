import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  inArray,
  ilike,
  lte,
  or,
  type SQL,
} from "drizzle-orm";
import {
  Device,
  type DeviceSnapshot,
} from "@software-final/domain";
import type {
  DeviceListItem,
  DeviceListPage,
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
    const conditions = buildConditions(query);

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

  public async listPage(
    query: DeviceListQuery = {},
  ): Promise<DeviceListPage> {
    const conditions = buildConditions(query);
    const where = conditions.length > 0 ? and(...conditions) : undefined;
    const pageSize = normalizePageSize(query.pageSize);
    const requestedPage = normalizePage(query.page);
    const [{ total }] = await this.db
      .select({ total: count() })
      .from(devices)
      .where(where);
    const totalDevices = Number(total);
    const totalPages = Math.max(1, Math.ceil(totalDevices / pageSize));
    const page = Math.min(requestedPage, totalPages);
    const sortColumn =
      query.sortBy === "inspectionAt"
        ? devices.inspectionAt
        : query.sortBy === "productNo"
          ? devices.productNo
          : devices.updatedAt;
    const orderBy =
      query.sortOrder === "asc" ? asc(sortColumn) : desc(sortColumn);

    const deviceRows = await this.db
      .select({
        productNo: devices.productNo,
        productName: devices.productName,
        manufacturer: devices.manufacturer,
        model: devices.model,
        inspectionAt: devices.inspectionAt,
        updatedAt: devices.updatedAt,
        result: devices.result,
      })
      .from(devices)
      .where(where)
      .orderBy(orderBy, asc(devices.productNo))
      .limit(pageSize)
      .offset((page - 1) * pageSize);
    const items = deviceRows.map(toDeviceListItem);

    return {
      items,
      devices: items,
      total: totalDevices,
      page,
      pageSize,
      totalPages,
    };
  }
}

function buildConditions(query: DeviceListQuery): SQL<unknown>[] {
  const conditions: SQL<unknown>[] = [];

  if (query.productNo) {
    conditions.push(eq(devices.productNo, query.productNo.trim()));
  }
  if (query.search?.trim()) {
    const keyword = `%${query.search.trim()}%`;
    conditions.push(
      or(
        ilike(devices.productNo, keyword),
        ilike(devices.productName, keyword),
        ilike(devices.manufacturer, keyword),
        ilike(devices.model, keyword),
      )!,
    );
  }
  if (query.manufacturer?.trim()) {
    conditions.push(eq(devices.manufacturer, query.manufacturer.trim()));
  }
  if (query.result) {
    conditions.push(eq(devices.result, query.result));
  }
  if (query.inspectionAtFrom) {
    conditions.push(gte(devices.inspectionAt, query.inspectionAtFrom));
  }
  if (query.inspectionAtTo) {
    conditions.push(lte(devices.inspectionAt, query.inspectionAtTo));
  }

  return conditions;
}

function normalizePage(value: number | undefined): number {
  return typeof value === "number" && Number.isInteger(value) && value > 0
    ? value
    : 1;
}

function normalizePageSize(value: number | undefined): number {
  return typeof value === "number" && Number.isInteger(value) && value > 0
    ? Math.min(value, 100)
    : 20;
}

function toDeviceListItem(
  deviceRow: Pick<
    typeof devices.$inferSelect,
    | "productNo"
    | "productName"
    | "manufacturer"
    | "model"
    | "inspectionAt"
    | "updatedAt"
    | "result"
  >,
): DeviceListItem {
  return {
    productNo: deviceRow.productNo,
    productName: deviceRow.productName ?? undefined,
    manufacturer: deviceRow.manufacturer ?? undefined,
    model: deviceRow.model ?? undefined,
    inspectionAt: new Date(deviceRow.inspectionAt.getTime()),
    updatedAt: new Date(deviceRow.updatedAt.getTime()),
    result: deviceRow.result,
  };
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
