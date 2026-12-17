import type {
  DeviceListQuery,
  DeviceListSortBy,
  DeviceListSortOrder,
  ImportDeviceRow,
  SaveDeviceInput,
  StatisticsInput,
} from "../application/index.js";
import { ApiInputError } from "./errors.js";

type RecordValue = Record<string, unknown>;

export function parseSaveDeviceInput(value: unknown): SaveDeviceInput {
  const record = expectRecord(value, "request body");

  return {
    productNo: requiredString(record, "productNo"),
    productName: optionalString(record, "productName"),
    manufacturer: optionalString(record, "manufacturer"),
    model: optionalString(record, "model"),
    origin: optionalString(record, "origin"),
    productionDate: optionalDate(record, "productionDate"),
    inspectionAt: requiredDate(record, "inspectionAt"),
    details: parseDetails(record.details, "details"),
  };
}

export function parseDeviceListQuery(value: unknown): DeviceListQuery {
  const query = expectRecord(value, "query");
  const result = optionalQueryString(query, "result");
  const sortBy = optionalQueryString(query, "sortBy");
  const sortOrder = optionalQueryString(query, "sortOrder");

  if (result !== undefined && result !== "qualified" && result !== "unqualified") {
    throw new ApiInputError(
      'query parameter "result" must be "qualified" or "unqualified".',
    );
  }
  if (
    sortBy !== undefined &&
    sortBy !== "productNo" &&
    sortBy !== "inspectionAt" &&
    sortBy !== "updatedAt"
  ) {
    throw new ApiInputError(
      'query parameter "sortBy" must be "productNo", "inspectionAt", or "updatedAt".',
    );
  }
  if (sortOrder !== undefined && sortOrder !== "asc" && sortOrder !== "desc") {
    throw new ApiInputError(
      'query parameter "sortOrder" must be "asc" or "desc".',
    );
  }

  return {
    productNo: optionalQueryString(query, "productNo"),
    search: optionalQueryString(query, "search"),
    manufacturer: optionalQueryString(query, "manufacturer"),
    result,
    inspectionAtFrom: optionalQueryDate(query, "inspectionAtFrom"),
    inspectionAtTo: optionalQueryDate(query, "inspectionAtTo"),
    sortBy: sortBy as DeviceListSortBy | undefined,
    sortOrder: sortOrder as DeviceListSortOrder | undefined,
    page: parsePositiveIntegerQuery(query, "page"),
    pageSize: parsePositiveIntegerQuery(query, "pageSize"),
  };
}

export function parseStatisticsInput(value: unknown): StatisticsInput {
  const query = expectRecord(value, "query");
  const workloadYear = optionalIntegerQuery(query, "workloadYear");
  const workloadMonth = optionalIntegerQuery(query, "workloadMonth");

  if ((workloadYear === undefined) !== (workloadMonth === undefined)) {
    throw new ApiInputError(
      "workloadYear and workloadMonth must be provided together.",
    );
  }

  const baseInput: StatisticsInput = {
    manufacturer: optionalQueryString(query, "manufacturer"),
    inspectionAtFrom: optionalQueryDate(query, "inspectionAtFrom"),
    inspectionAtTo: optionalQueryDate(query, "inspectionAtTo"),
  };

  return workloadYear !== undefined && workloadMonth !== undefined
    ? {
        ...baseInput,
        workloadMonth: {
          year: workloadYear,
          month: workloadMonth,
        },
      }
    : baseInput;
}

export function parseImportRows(value: unknown): readonly ImportDeviceRow[] {
  if (!Array.isArray(value)) {
    throw new ApiInputError("request body must be an array of import rows.");
  }

  return value.map((row, index) => {
    const record = expectRecord(row, `rows[${index}]`);

    return {
      rowNumber: requiredInteger(record, "rowNumber", `rows[${index}]`),
      productNo: stringValue(record, "productNo", `rows[${index}]`),
      productName: optionalString(record, "productName"),
      manufacturer: optionalString(record, "manufacturer"),
      model: optionalString(record, "model"),
      origin: optionalString(record, "origin"),
      productionDate: optionalDate(record, "productionDate"),
      inspectionAt: requiredDate(record, "inspectionAt"),
      detail: parseDetail(record.detail, `rows[${index}].detail`),
    };
  });
}

function parseDetails(value: unknown, fieldName: string) {
  if (!Array.isArray(value)) {
    throw new ApiInputError(`${fieldName} must be an array.`);
  }

  return value.map((detail, index) =>
    parseDetail(detail, `${fieldName}[${index}]`),
  );
}

function parseDetail(value: unknown, fieldName: string) {
  const detail = expectRecord(value, fieldName);

  return {
    itemCode: requiredString(detail, "itemCode", fieldName),
    grade: requiredString(detail, "grade", fieldName),
    targetPoint: requiredFiniteNumber(detail, "targetPoint", fieldName),
    lowerBound: requiredFiniteNumber(detail, "lowerBound", fieldName),
    upperBound: requiredFiniteNumber(detail, "upperBound", fieldName),
    measuredValue: requiredFiniteNumber(detail, "measuredValue", fieldName),
  };
}

function expectRecord(value: unknown, fieldName: string): RecordValue {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new ApiInputError(`${fieldName} must be an object.`);
  }

  return value as RecordValue;
}

function requiredString(
  record: RecordValue,
  key: string,
  prefix = "request body",
): string {
  const value = record[key];
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new ApiInputError(`${prefix}.${key} must be a non-empty string.`);
  }

  return value;
}

function stringValue(
  record: RecordValue,
  key: string,
  prefix: string,
): string {
  const value = record[key];
  if (typeof value !== "string") {
    throw new ApiInputError(`${prefix}.${key} must be a string.`);
  }

  return value;
}

function optionalString(
  record: RecordValue,
  key: string,
): string | undefined {
  const value = record[key];
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value !== "string") {
    throw new ApiInputError(`${key} must be a string when provided.`);
  }

  return value;
}

function requiredDate(
  record: RecordValue,
  key: string,
  prefix = "request body",
): Date {
  const value = record[key];
  if (typeof value !== "string") {
    throw new ApiInputError(`${prefix}.${key} must be an ISO date string.`);
  }

  return parseDate(value, `${prefix}.${key}`);
}

function optionalDate(
  record: RecordValue,
  key: string,
): Date | undefined {
  const value = record[key];
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value !== "string") {
    throw new ApiInputError(`${key} must be an ISO date string when provided.`);
  }

  return parseDate(value, key);
}

function parseDate(value: string, fieldName: string): Date {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) {
    throw new ApiInputError(`${fieldName} must be a valid ISO date string.`);
  }

  return date;
}

function optionalQueryString(
  record: RecordValue,
  key: string,
): string | undefined {
  const value = record[key];
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== "string") {
    throw new ApiInputError(`query parameter "${key}" must be a string.`);
  }

  return value;
}

function optionalQueryDate(
  record: RecordValue,
  key: string,
): Date | undefined {
  const value = optionalQueryString(record, key);
  return value === undefined ? undefined : parseDate(value, `query.${key}`);
}

function optionalIntegerQuery(
  record: RecordValue,
  key: string,
): number | undefined {
  const value = optionalQueryString(record, key);
  if (value === undefined) {
    return undefined;
  }
  if (!/^-?\d+$/.test(value)) {
    throw new ApiInputError(`query parameter "${key}" must be an integer.`);
  }

  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed)) {
    throw new ApiInputError(`query parameter "${key}" must be an integer.`);
  }

  return parsed;
}

function parsePositiveIntegerQuery(
  record: RecordValue,
  key: string,
): number | undefined {
  const value = optionalIntegerQuery(record, key);
  if (value !== undefined && value < 1) {
    throw new ApiInputError(`query parameter "${key}" must be a positive integer.`);
  }
  return value;
}

function requiredInteger(
  record: RecordValue,
  key: string,
  prefix: string,
): number {
  const value = record[key];
  if (
    typeof value !== "number" ||
    !Number.isSafeInteger(value) ||
    value < 1
  ) {
    throw new ApiInputError(`${prefix}.${key} must be a positive integer.`);
  }

  return value;
}

function requiredFiniteNumber(
  record: RecordValue,
  key: string,
  prefix: string,
): number {
  const value = record[key];
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new ApiInputError(`${prefix}.${key} must be a finite number.`);
  }

  return value;
}

export function parsePathProductNo(value: unknown): string {
  const params = expectRecord(value, "path parameters");
  return requiredString(params, "productNo", "path parameters");
}
