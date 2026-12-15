import * as XLSX from "xlsx";
import type { ImportDeviceRow } from "../application/index.js";
import { ImportFileError } from "./errors.js";

export const IMPORT_FIELDS = [
  "productNo",
  "productName",
  "manufacturer",
  "model",
  "origin",
  "productionDate",
  "inspectionAt",
  "itemCode",
  "grade",
  "targetPoint",
  "lowerBound",
  "upperBound",
  "measuredValue",
] as const;

type ImportField = (typeof IMPORT_FIELDS)[number];
type SheetRow = readonly unknown[];

export function parseImportFile(
  buffer: Buffer,
  filename: string,
): ImportDeviceRow[] {
  assertSupportedFilename(filename);

  if (buffer.length === 0) {
    throw new ImportFileError("The import file must not be empty.");
  }

  let workbook: XLSX.WorkBook;
  try {
    const extension = filename.slice(filename.lastIndexOf(".")).toLowerCase();
    workbook = XLSX.read(
      extension === ".csv" ? buffer.toString("utf8") : buffer,
      {
        type: extension === ".csv" ? "string" : "buffer",
        cellDates: true,
        raw: true,
      },
    );
  } catch {
    throw new ImportFileError("The import file could not be read.");
  }

  const [sheetName] = workbook.SheetNames;
  if (!sheetName) {
    throw new ImportFileError("The import file must contain a worksheet.");
  }

  const worksheet = workbook.Sheets[sheetName];
  if (!worksheet) {
    throw new ImportFileError("The first worksheet could not be read.");
  }

  const rows = XLSX.utils.sheet_to_json<SheetRow>(worksheet, {
    header: 1,
    raw: true,
    defval: undefined,
    blankrows: true,
  });
  const [headerRow, ...dataRows] = rows;

  if (!headerRow || isBlankRow(headerRow)) {
    throw new ImportFileError("The import file must contain a header row.");
  }

  const columns = readColumns(headerRow);
  const columnIndexes = createColumnIndexes(columns);
  const parsedRows: ImportDeviceRow[] = [];

  dataRows.forEach((row, index) => {
    const rowNumber = index + 2;
    if (isBlankRow(row)) {
      return;
    }

    parsedRows.push(parseRow(row, rowNumber, columnIndexes));
  });

  if (parsedRows.length === 0) {
    throw new ImportFileError("The import file must contain at least one data row.");
  }

  return parsedRows;
}

function assertSupportedFilename(filename: string): void {
  const extension = filename.slice(filename.lastIndexOf(".")).toLowerCase();
  if (extension !== ".csv" && extension !== ".xlsx" && extension !== ".xls") {
    throw new ImportFileError(
      "Only .csv, .xlsx, and .xls files are supported.",
    );
  }
}

function readColumns(headerRow: SheetRow): readonly string[] {
  return headerRow.map((value, index) => {
    if (typeof value !== "string" || value.trim().length === 0) {
      throw new ImportFileError(
        `Header column ${index + 1} must be a non-empty string.`,
        { rowNumber: 1 },
      );
    }

    return value.trim();
  });
}

function createColumnIndexes(
  columns: readonly string[],
): Readonly<Record<ImportField, number>> {
  const indexes = {} as Record<ImportField, number>;

  for (const field of IMPORT_FIELDS) {
    const index = columns.indexOf(field);
    if (index < 0) {
      throw new ImportFileError(`Missing required column "${field}".`, {
        rowNumber: 1,
        field,
      });
    }

    indexes[field] = index;
  }

  return indexes;
}

function parseRow(
  row: SheetRow,
  rowNumber: number,
  columns: Readonly<Record<ImportField, number>>,
): ImportDeviceRow {
  return {
    rowNumber,
    productNo: requiredText(row, columns.productNo, rowNumber, "productNo"),
    productName: optionalText(row, columns.productName, rowNumber, "productName"),
    manufacturer: optionalText(
      row,
      columns.manufacturer,
      rowNumber,
      "manufacturer",
    ),
    model: optionalText(row, columns.model, rowNumber, "model"),
    origin: optionalText(row, columns.origin, rowNumber, "origin"),
    productionDate: optionalDate(
      row,
      columns.productionDate,
      rowNumber,
      "productionDate",
    ),
    inspectionAt: requiredDate(
      row,
      columns.inspectionAt,
      rowNumber,
      "inspectionAt",
    ),
    detail: {
      itemCode: requiredText(row, columns.itemCode, rowNumber, "itemCode"),
      grade: requiredText(row, columns.grade, rowNumber, "grade"),
      targetPoint: requiredNumber(
        row,
        columns.targetPoint,
        rowNumber,
        "targetPoint",
      ),
      lowerBound: requiredNumber(
        row,
        columns.lowerBound,
        rowNumber,
        "lowerBound",
      ),
      upperBound: requiredNumber(
        row,
        columns.upperBound,
        rowNumber,
        "upperBound",
      ),
      measuredValue: requiredNumber(
        row,
        columns.measuredValue,
        rowNumber,
        "measuredValue",
      ),
    },
  };
}

function requiredText(
  row: SheetRow,
  columnIndex: number,
  rowNumber: number,
  field: string,
): string {
  const value = optionalText(row, columnIndex, rowNumber, field);
  if (value === undefined) {
    throw rowError(rowNumber, field, "must not be empty.");
  }

  return value;
}

function optionalText(
  row: SheetRow,
  columnIndex: number,
  rowNumber: number,
  field: string,
): string | undefined {
  const value = row[columnIndex];
  if (value === undefined || value === null) {
    return undefined;
  }

  if (typeof value === "string") {
    const text = value.trim();
    return text.length === 0 ? undefined : text;
  }

  if (typeof value === "number" && Number.isFinite(value)) {
    return String(value);
  }

  throw rowError(rowNumber, field, "must be text.");
}

function requiredDate(
  row: SheetRow,
  columnIndex: number,
  rowNumber: number,
  field: string,
): Date {
  const value = row[columnIndex];
  if (value === undefined || value === null || value === "") {
    throw rowError(rowNumber, field, "must be an ISO date string.");
  }

  return parseDate(value, rowNumber, field);
}

function optionalDate(
  row: SheetRow,
  columnIndex: number,
  rowNumber: number,
  field: string,
): Date | undefined {
  const value = row[columnIndex];
  if (value === undefined || value === null || value === "") {
    return undefined;
  }

  return parseDate(value, rowNumber, field);
}

function parseDate(
  value: unknown,
  rowNumber: number,
  field: string,
): Date {
  if (value instanceof Date) {
    if (Number.isFinite(value.getTime())) {
      return new Date(value.getTime());
    }
  } else if (typeof value === "string") {
    const normalized = value.trim();
    if (isIsoDateString(normalized)) {
      const parsed = new Date(normalized);
      if (Number.isFinite(parsed.getTime())) {
        return parsed;
      }
    }
  }

  throw rowError(rowNumber, field, "must be a valid ISO date string.");
}

function requiredNumber(
  row: SheetRow,
  columnIndex: number,
  rowNumber: number,
  field: string,
): number {
  const value = row[columnIndex];
  if (typeof value === "number") {
    if (Number.isFinite(value)) {
      return value;
    }
  } else if (typeof value === "string") {
    const normalized = value.trim();
    if (isDecimalString(normalized)) {
      const parsed = Number(normalized);
      if (Number.isFinite(parsed)) {
        return parsed;
      }
    }
  }

  throw rowError(rowNumber, field, "must be a finite decimal number.");
}

function isIsoDateString(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})?)?$/.test(
    value,
  );
}

function isDecimalString(value: string): boolean {
  return /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(value);
}

function isBlankRow(row: SheetRow): boolean {
  return row.every((value) => {
    if (value === undefined || value === null) {
      return true;
    }

    return typeof value === "string" && value.trim().length === 0;
  });
}

function rowError(
  rowNumber: number,
  field: string,
  message: string,
): ImportFileError {
  return new ImportFileError(`Row ${rowNumber}, field "${field}" ${message}`, {
    rowNumber,
    field,
  });
}
