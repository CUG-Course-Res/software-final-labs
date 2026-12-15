import * as XLSX from "xlsx";
import type { ImportDeviceRow } from "../application/index.js";
import { ImportFileError, type ImportRowError } from "./errors.js";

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

export interface ParseImportFileResult {
  readonly rows: readonly ImportDeviceRow[];
  readonly errors: readonly ImportRowError[];
}

export function parseImportFile(
  buffer: Buffer,
  filename: string,
): ParseImportFileResult {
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
  const rowErrors: ImportRowError[] = [];
  let hasDataRow = false;

  dataRows.forEach((row, index) => {
    const rowNumber = index + 2;
    if (isBlankRow(row)) {
      return;
    }

    hasDataRow = true;
    const parsed = parseRow(row, rowNumber, columnIndexes);
    if (parsed.row) {
      parsedRows.push(parsed.row);
    }
    rowErrors.push(...parsed.errors);
  });

  if (!hasDataRow) {
    throw new ImportFileError("The import file must contain at least one data row.");
  }

  return {
    rows: parsedRows,
    errors: rowErrors,
  };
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

    const column = value.trim();
    return index === 0 ? column.replace(/^\uFEFF/, "") : column;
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
): {
  readonly row?: ImportDeviceRow;
  readonly errors: readonly ImportRowError[];
} {
  const errors: ImportRowError[] = [];
  let productNo: string | undefined;

  productNo = collectField(
    errors,
    rowNumber,
    "productNo",
    () => productNo,
    () => requiredText(row, columns.productNo, rowNumber, "productNo"),
  );
  const productName = collectField(
    errors,
    rowNumber,
    "productName",
    () => productNo,
    () => optionalText(row, columns.productName, rowNumber, "productName"),
  );
  const manufacturer = collectField(
    errors,
    rowNumber,
    "manufacturer",
    () => productNo,
    () => optionalText(row, columns.manufacturer, rowNumber, "manufacturer"),
  );
  const model = collectField(
    errors,
    rowNumber,
    "model",
    () => productNo,
    () => optionalText(row, columns.model, rowNumber, "model"),
  );
  const origin = collectField(
    errors,
    rowNumber,
    "origin",
    () => productNo,
    () => optionalText(row, columns.origin, rowNumber, "origin"),
  );
  const productionDate = collectField(
    errors,
    rowNumber,
    "productionDate",
    () => productNo,
    () =>
      optionalDate(
        row,
        columns.productionDate,
        rowNumber,
        "productionDate",
      ),
  );
  const inspectionAt = collectField(
    errors,
    rowNumber,
    "inspectionAt",
    () => productNo,
    () => requiredDate(row, columns.inspectionAt, rowNumber, "inspectionAt"),
  );
  const itemCode = collectField(
    errors,
    rowNumber,
    "itemCode",
    () => productNo,
    () => requiredText(row, columns.itemCode, rowNumber, "itemCode"),
  );
  const grade = collectField(
    errors,
    rowNumber,
    "grade",
    () => productNo,
    () => requiredText(row, columns.grade, rowNumber, "grade"),
  );
  const targetPoint = collectField(
    errors,
    rowNumber,
    "targetPoint",
    () => productNo,
    () =>
      requiredNumber(
        row,
        columns.targetPoint,
        rowNumber,
        "targetPoint",
      ),
  );
  const lowerBound = collectField(
    errors,
    rowNumber,
    "lowerBound",
    () => productNo,
    () =>
      requiredNumber(
        row,
        columns.lowerBound,
        rowNumber,
        "lowerBound",
      ),
  );
  const upperBound = collectField(
    errors,
    rowNumber,
    "upperBound",
    () => productNo,
    () =>
      requiredNumber(
        row,
        columns.upperBound,
        rowNumber,
        "upperBound",
      ),
  );
  const measuredValue = collectField(
    errors,
    rowNumber,
    "measuredValue",
    () => productNo,
    () =>
      requiredNumber(
        row,
        columns.measuredValue,
        rowNumber,
        "measuredValue",
      ),
  );

  if (errors.length > 0) {
    return { errors };
  }

  return {
    row: {
      rowNumber,
      productNo: productNo!,
      productName,
      manufacturer,
      model,
      origin,
      productionDate,
      inspectionAt: inspectionAt!,
      detail: {
        itemCode: itemCode!,
        grade: grade!,
        targetPoint: targetPoint!,
        lowerBound: lowerBound!,
        upperBound: upperBound!,
        measuredValue: measuredValue!,
      },
    },
    errors,
  };
}

function collectField<T>(
  errors: ImportRowError[],
  rowNumber: number,
  field: string,
  productNo: () => string | undefined,
  read: () => T,
): T | undefined {
  try {
    return read();
  } catch (error) {
    const issue = toRowError(error, rowNumber, field);
    const currentProductNo = productNo();
    errors.push(
      currentProductNo ? { ...issue, productNo: currentProductNo } : issue,
    );
    return undefined;
  }
}

function toRowError(
  error: unknown,
  rowNumber: number,
  field: string,
): ImportRowError {
  if (error instanceof ImportFileError) {
    return {
      rowNumber: error.rowNumber ?? rowNumber,
      field: error.field ?? field,
      message: error.message,
    };
  }

  return {
    rowNumber,
    field,
    message: "The field could not be parsed.",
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
