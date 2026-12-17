import {
  Device,
  DomainError,
  type DeviceSnapshot,
} from "@software-final/domain";
import { ApplicationError } from "./errors.js";
import type {
  ApplicationPorts,
  ClockPort,
  CreateOrUpdateDeviceOutput,
  DeleteDeviceOutput,
  DeviceListItem,
  DeviceListPage,
  DeviceListQuery,
  ImportDeviceError,
  ImportDeviceRow,
  ImportDevicesOutput,
  ImportDeviceSuccess,
  ManufacturerRate,
  ReportOutput,
  SaveDeviceInput,
  StatisticsInput,
  StatisticsOutput,
  YearMonth,
} from "./types.js";

export interface ApplicationServices {
  createOrUpdateDevice(
    input: SaveDeviceInput,
  ): Promise<CreateOrUpdateDeviceOutput>;
  getDevice(productNo: string): Promise<DeviceSnapshot | null>;
  listDevices(query?: DeviceListQuery): Promise<DeviceListPage>;
  deleteDevice(productNo: string): Promise<DeleteDeviceOutput>;
  calculateStatistics(input?: StatisticsInput): Promise<StatisticsOutput>;
  generateReport(productNo: string): Promise<ReportOutput>;
  importDevices(
    rows: readonly ImportDeviceRow[],
  ): Promise<ImportDevicesOutput>;
}

export function createApplicationServices(
  ports: ApplicationPorts,
): ApplicationServices {
  const clock = ports.clock ?? systemClock;

  return {
    createOrUpdateDevice: async (input) => {
      const now = clock.now();
      const existing = await ports.deviceRepository.findByProductNo(
        input.productNo,
      );

      if (existing) {
        existing.updateCurrentData({
          ...input,
          updatedAt: now,
        });
        await ports.deviceRepository.save(existing);

        return {
          action: "updated",
          device: existing.toSnapshot(),
        };
      }

      const device = Device.create({
        ...input,
        updatedAt: now,
      });
      await ports.deviceRepository.save(device);

      return {
        action: "created",
        device: device.toSnapshot(),
      };
    },

    getDevice: async (productNo) => {
      const device = await ports.deviceRepository.findByProductNo(productNo);
      return device?.toSnapshot() ?? null;
    },

    listDevices: async (query) => {
      if (ports.deviceQuery.listPage) {
        return ports.deviceQuery.listPage(query);
      }

      const devices = await ports.deviceQuery.list(query);
      return toDeviceListPage(devices, query);
    },

    deleteDevice: async (productNo) => {
      const normalizedProductNo = productNo.trim();
      const deleted = await ports.deviceRepository.deleteByProductNo(
        normalizedProductNo,
      );

      if (!deleted) {
        throw new ApplicationError(
          "DEVICE_NOT_FOUND",
          `Device "${normalizedProductNo}" was not found.`,
        );
      }

      return {
        productNo: normalizedProductNo,
        deleted: true,
      };
    },

    calculateStatistics: async (input = {}) => {
      validateStatisticsInput(input);
      const devices = await ports.deviceQuery.list({
        manufacturer: input.manufacturer,
      });
      const scopedDevices = devices.filter((device) =>
        isWithinRange(
          device.inspectionAt,
          input.inspectionAtFrom,
          input.inspectionAtTo,
        ),
      );
      const qualifiedDevices = scopedDevices.filter(
        (device) => device.result === "qualified",
      ).length;

      return {
        totalDevices: scopedDevices.length,
        qualifiedDevices,
        unqualifiedDevices: scopedDevices.length - qualifiedDevices,
        qualificationRate:
          scopedDevices.length === 0
            ? 0
            : qualifiedDevices / scopedDevices.length,
        monthlyWorkload: input.workloadMonth
          ? countMonthlyWorkload(devices, input.workloadMonth)
          : 0,
        manufacturerRates: groupManufacturerRates(scopedDevices),
      };
    },

    generateReport: async (productNo) => {
      const device = await ports.deviceRepository.findByProductNo(productNo);
      if (!device) {
        throw new ApplicationError(
          "DEVICE_NOT_FOUND",
          `Device "${productNo.trim()}" was not found.`,
        );
      }

      return toReportOutput(device.toSnapshot(), clock.now());
    },

    importDevices: async (rows) =>
      importDevices(rows, ports.deviceRepository, clock),
  };
}

const systemClock: ClockPort = {
  now: () => new Date(),
};

const EMPTY_MANUFACTURER_LABEL = "未填写厂商";

function toDeviceListPage(
  devices: readonly DeviceSnapshot[],
  query: DeviceListQuery = {},
): DeviceListPage {
  const items = devices.map(toDeviceListItem);
  const pageSize = normalizePageSize(query.pageSize);
  const page = normalizePage(query.page);
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
  const normalizedPage = Math.min(page, totalPages);
  const start = (normalizedPage - 1) * pageSize;
  const pageItems = items.slice(start, start + pageSize);

  return {
    items: pageItems,
    devices: pageItems,
    total: items.length,
    page: normalizedPage,
    pageSize,
    totalPages,
  };
}

function toDeviceListItem(device: DeviceSnapshot): DeviceListItem {
  return {
    productNo: device.productNo,
    productName: device.productName,
    manufacturer: device.manufacturer,
    model: device.model,
    inspectionAt: new Date(device.inspectionAt.getTime()),
    updatedAt: new Date(device.updatedAt.getTime()),
    result: device.result,
  };
}

function normalizePage(value: number | undefined): number {
  return Number.isInteger(value) && value && value > 0 ? value : 1;
}

function normalizePageSize(value: number | undefined): number {
  return Number.isInteger(value) && value && value > 0 ? Math.min(value, 100) : 20;
}

function groupManufacturerRates(
  devices: readonly DeviceSnapshot[],
): readonly ManufacturerRate[] {
  const groups = new Map<
    string,
    { readonly manufacturer: string; totalDevices: number; qualifiedDevices: number }
  >();

  for (const device of devices) {
    const manufacturer = normalizeManufacturer(device.manufacturer);
    const current = groups.get(manufacturer) ?? {
      manufacturer,
      totalDevices: 0,
      qualifiedDevices: 0,
    };

    current.totalDevices += 1;
    if (device.result === "qualified") {
      current.qualifiedDevices += 1;
    }
    groups.set(manufacturer, current);
  }

  return Array.from(groups.values())
    .sort((left, right) => compareStrings(left.manufacturer, right.manufacturer))
    .map((group) => ({
      manufacturer: group.manufacturer,
      totalDevices: group.totalDevices,
      qualifiedDevices: group.qualifiedDevices,
      qualificationRate:
        group.totalDevices === 0
          ? 0
          : group.qualifiedDevices / group.totalDevices,
    }));
}

function normalizeManufacturer(manufacturer: string | undefined): string {
  const normalized = manufacturer?.trim();
  return normalized && normalized.length > 0
    ? normalized
    : EMPTY_MANUFACTURER_LABEL;
}

function compareStrings(left: string, right: string): number {
  if (left < right) {
    return -1;
  }
  if (left > right) {
    return 1;
  }
  return 0;
}

async function importDevices(
  rows: readonly ImportDeviceRow[],
  repository: ApplicationPorts["deviceRepository"],
  clock: ClockPort,
): Promise<ImportDevicesOutput> {
  const groups = groupImportRows(rows);
  const successes: ImportDeviceSuccess[] = [];
  const errors: ImportDeviceError[] = groups.invalidRows.map((invalidRow) => ({
    productNo: invalidRow.productNo || undefined,
    rowNumbers: [invalidRow.rowNumber],
    message: "productNo must not be empty.",
  }));

  for (const group of groups.validGroups) {
    try {
      const input = toDeviceInput(group.rows);
      const now = clock.now();
      const candidate = Device.create({
        ...input,
        updatedAt: now,
      });
      const existing = await repository.findByProductNo(candidate.productNo);

      if (existing) {
        existing.updateCurrentData({
          ...input,
          updatedAt: now,
        });
        await repository.save(existing);
        successes.push({
          productNo: candidate.productNo,
          action: "updated",
          device: existing.toSnapshot(),
        });
      } else {
        await repository.save(candidate);
        successes.push({
          productNo: candidate.productNo,
          action: "created",
          device: candidate.toSnapshot(),
        });
      }
    } catch (error) {
      errors.push(toImportError(error, group));
    }
  }

  return { successes, errors };
}

function groupImportRows(rows: readonly ImportDeviceRow[]): {
  readonly validGroups: readonly ImportRowGroup[];
  readonly invalidRows: readonly ImportDeviceRow[];
} {
  const groups = new Map<string, ImportDeviceRow[]>();
  const invalidRows: ImportDeviceRow[] = [];

  for (const row of rows) {
    const productNo = row.productNo.trim();
    if (productNo.length === 0) {
      invalidRows.push(row);
      continue;
    }

    const group = groups.get(productNo) ?? [];
    group.push({ ...row, productNo });
    groups.set(productNo, group);
  }

  return {
    validGroups: Array.from(groups.values()).map((group) => ({
      productNo: group[0].productNo,
      rows: group,
    })),
    invalidRows,
  };
}

interface ImportRowGroup {
  readonly productNo: string;
  readonly rows: readonly ImportDeviceRow[];
}

function toDeviceInput(
  rows: readonly ImportDeviceRow[],
): SaveDeviceInput {
  const [firstRow] = rows;
  if (!firstRow) {
    throw new ApplicationError(
      "INVALID_IMPORT_ROW",
      "An import group must contain at least one row.",
    );
  }

  for (const row of rows.slice(1)) {
    if (!sameDeviceMetadata(firstRow, row)) {
      throw new ApplicationError(
        "INVALID_IMPORT_ROW",
        `Rows for productNo "${firstRow.productNo}" contain inconsistent device data.`,
      );
    }
  }

  return {
    productNo: firstRow.productNo,
    productName: firstRow.productName,
    manufacturer: firstRow.manufacturer,
    model: firstRow.model,
    origin: firstRow.origin,
    productionDate: firstRow.productionDate,
    inspectionAt: firstRow.inspectionAt,
    details: rows.map((row) => row.detail),
  };
}

function sameDeviceMetadata(
  first: ImportDeviceRow,
  current: ImportDeviceRow,
): boolean {
  return (
    first.productName === current.productName &&
    first.manufacturer === current.manufacturer &&
    first.model === current.model &&
    first.origin === current.origin &&
    sameDate(first.productionDate, current.productionDate) &&
    sameDate(first.inspectionAt, current.inspectionAt)
  );
}

function toImportError(
  error: unknown,
  group: ImportRowGroup,
): ImportDeviceError {
  const message =
    error instanceof DomainError || error instanceof ApplicationError
      ? error.message
      : "The device could not be imported.";

  return {
    productNo: group.productNo,
    rowNumbers: group.rows.map((row) => row.rowNumber),
    message,
  };
}

function toReportOutput(
  snapshot: DeviceSnapshot,
  generatedAt: Date,
): ReportOutput {
  return {
    generatedAt: new Date(generatedAt.getTime()),
    productNo: snapshot.productNo,
    productName: snapshot.productName,
    manufacturer: snapshot.manufacturer,
    model: snapshot.model,
    origin: snapshot.origin,
    productionDate: cloneOptionalDate(snapshot.productionDate),
    inspectionAt: new Date(snapshot.inspectionAt.getTime()),
    updatedAt: new Date(snapshot.updatedAt.getTime()),
    details: snapshot.details.map((detail) => ({ ...detail })),
    result: snapshot.result,
  };
}

function countMonthlyWorkload(
  devices: readonly DeviceSnapshot[],
  month: YearMonth,
): number {
  const start = monthStart(month);
  const end = monthStart(nextMonth(month));
  return new Set(
    devices
      .filter(
        (device) =>
          isWithinHalfOpenRange(device.inspectionAt, start, end) ||
          isWithinHalfOpenRange(device.updatedAt, start, end),
      )
      .map((device) => device.productNo),
  ).size;
}

function validateStatisticsInput(input: StatisticsInput): void {
  if (
    (input.inspectionAtFrom && !isValidDate(input.inspectionAtFrom)) ||
    (input.inspectionAtTo && !isValidDate(input.inspectionAtTo))
  ) {
    throw new ApplicationError(
      "INVALID_DATE_RANGE",
      "Statistics date range must contain valid dates.",
    );
  }

  if (
    input.inspectionAtFrom &&
    input.inspectionAtTo &&
    input.inspectionAtFrom.getTime() > input.inspectionAtTo.getTime()
  ) {
    throw new ApplicationError(
      "INVALID_DATE_RANGE",
      "inspectionAtFrom must be earlier than or equal to inspectionAtTo.",
    );
  }

  if (input.workloadMonth) {
    validateMonth(input.workloadMonth);
  }
}

function validateMonth(month: YearMonth): void {
  if (
    !Number.isInteger(month.year) ||
    !Number.isInteger(month.month) ||
    month.month < 1 ||
    month.month > 12
  ) {
    throw new ApplicationError(
      "INVALID_MONTH",
      "workloadMonth must contain a valid year and month.",
    );
  }
}

function isWithinRange(
  value: Date,
  from: Date | undefined,
  to: Date | undefined,
): boolean {
  return (
    (!from || value.getTime() >= from.getTime()) &&
    (!to || value.getTime() <= to.getTime())
  );
}

function isWithinHalfOpenRange(
  value: Date,
  from: Date,
  to: Date,
): boolean {
  return value.getTime() >= from.getTime() && value.getTime() < to.getTime();
}

function monthStart(month: YearMonth): Date {
  return new Date(Date.UTC(month.year, month.month - 1, 1));
}

function nextMonth(month: YearMonth): YearMonth {
  return month.month === 12
    ? { year: month.year + 1, month: 1 }
    : { year: month.year, month: month.month + 1 };
}

function isValidDate(value: Date): boolean {
  return Number.isFinite(value.getTime());
}

function sameDate(left: Date | undefined, right: Date | undefined): boolean {
  return left?.getTime() === right?.getTime();
}

function cloneOptionalDate(value: Date | undefined): Date | undefined {
  return value ? new Date(value.getTime()) : undefined;
}
