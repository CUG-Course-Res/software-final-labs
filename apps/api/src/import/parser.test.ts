import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import { ImportFileError, parseImportFile } from "./index.js";

const headers = [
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
];

describe("parseImportFile", () => {
  it("parses CSV rows and preserves source row numbers", () => {
    const rows = parseImportFile(
      csvBuffer([
        headers,
        values("PT-001", "PT1", "20", "19.6", "20.4", "20"),
        values("PT-001", "CT1", "5", "4.9", "5.1", "5"),
      ]),
      "inspection.csv",
    );

    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      rowNumber: 2,
      productNo: "PT-001",
      productName: "二次压降检测仪",
      manufacturer: "Acme",
      inspectionAt: new Date("2026-12-16T08:00:00.000Z"),
      detail: {
        itemCode: "PT1",
        targetPoint: 20,
        lowerBound: 19.6,
        upperBound: 20.4,
        measuredValue: 20,
      },
    });
    expect(rows[1]).toMatchObject({
      rowNumber: 3,
      detail: {
        itemCode: "CT1",
        measuredValue: 5,
      },
    });
  });

  it("parses XLSX rows", () => {
    const workbook = XLSX.utils.book_new();
    const worksheet = XLSX.utils.aoa_to_sheet([
      headers,
      values("PT-002", "PT1", 20, 19.6, 20.4, 20),
    ]);
    XLSX.utils.book_append_sheet(workbook, worksheet, "Inspection");

    const buffer = XLSX.write(workbook, {
      type: "buffer",
      bookType: "xlsx",
    });
    const [row] = parseImportFile(buffer, "inspection.xlsx");

    expect(row).toMatchObject({
      rowNumber: 2,
      productNo: "PT-002",
      detail: {
        itemCode: "PT1",
        targetPoint: 20,
        measuredValue: 20,
      },
    });
  });

  it("rejects an unsupported extension", () => {
    expect(() => parseImportFile(Buffer.from("content"), "inspection.txt"))
      .toThrowError(ImportFileError);
  });

  it("rejects an empty file", () => {
    expect(() => parseImportFile(Buffer.alloc(0), "inspection.csv"))
      .toThrowError("The import file must not be empty.");
  });

  it("reports a missing required column", () => {
    expect(() =>
      parseImportFile(
        csvBuffer([headers.filter((field) => field !== "measuredValue")]),
        "inspection.csv",
      ),
    ).toThrowError('Missing required column "measuredValue".');
  });

  it("reports the row and field for malformed decimal values", () => {
    let error: unknown;
    try {
      parseImportFile(
        csvBuffer([
          headers,
          values("PT-003", "PT1", "not-a-number", "19.6", "20.4", "20"),
        ]),
        "inspection.csv",
      );
    } catch (caught) {
      error = caught;
    }

    expect(error).toMatchObject({
      code: "INVALID_IMPORT_FILE",
      rowNumber: 2,
      field: "targetPoint",
    });
    expect(error).toHaveProperty(
      "message",
      'Row 2, field "targetPoint" must be a finite decimal number.',
    );
  });
});

function values(
  productNo: string,
  itemCode: string,
  targetPoint: string | number,
  lowerBound: string | number,
  upperBound: string | number,
  measuredValue: string | number,
): (string | number)[] {
  return [
    productNo,
    "二次压降检测仪",
    "Acme",
    "Model-1",
    "中国",
    "2026-01-01",
    "2026-12-16T08:00:00.000Z",
    itemCode,
    itemCode === "PT1" ? "100 V" : "5 A",
    targetPoint,
    lowerBound,
    upperBound,
    measuredValue,
  ];
}

function csvBuffer(rows: readonly (readonly unknown[])[]): Buffer {
  return Buffer.from(
    rows
      .map((row) =>
        row
          .map((value) => {
            const text = String(value ?? "");
            return /[",\n]/.test(text)
              ? `"${text.replaceAll('"', '""')}"`
              : text;
          })
          .join(","),
      )
      .join("\n"),
  );
}
