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
    const result = parseImportFile(
      csvBuffer([
        headers,
        values("PT-001", "PT1", "20", "19.6", "20.4", "20"),
        values("PT-001", "CT1", "5", "4.9", "5.1", "5"),
      ]),
      "inspection.csv",
    );

    expect(result.errors).toEqual([]);
    expect(result.rows).toHaveLength(2);
    expect(result.rows[0]).toMatchObject({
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
    expect(result.rows[1]).toMatchObject({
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
    const [row] = parseImportFile(buffer, "inspection.xlsx").rows;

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

  it("collects malformed rows while preserving valid rows", () => {
    const result = parseImportFile(
      csvBuffer([
        headers,
        values("PT-003", "PT1", "not-a-number", "19.6", "20.4", "20"),
        values("PT-004", "PT1", "20", "19.6", "20.4", "20"),
      ]),
      "inspection.csv",
    );

    expect(result.rows).toHaveLength(1);
    expect(result.rows[0]?.productNo).toBe("PT-004");
    expect(result.errors).toEqual([
      {
        productNo: "PT-003",
        rowNumber: 2,
        field: "targetPoint",
        message:
          'Row 2, field "targetPoint" must be a finite decimal number.',
      },
    ]);
  });

  it("keeps UTF-8 Chinese headers and values readable", () => {
    const result = parseImportFile(
      Buffer.concat([
        Buffer.from([0xef, 0xbb, 0xbf]),
        csvBuffer([
          headers,
          values("PT-005", "PT1", "20", "19.6", "20.4", "20"),
        ]),
      ]),
      "inspection.csv",
    );

    expect(result.rows[0]).toMatchObject({
      productNo: "PT-005",
      productName: "二次压降检测仪",
      manufacturer: "Acme",
      origin: "中国",
    });
    expect(result.errors).toEqual([]);
  });

  it("collects missing values and invalid dates for the same row", () => {
    const result = parseImportFile(
      csvBuffer([
        headers,
        [
          "",
          "二次压降检测仪",
          "Acme",
          "Model-1",
          "中国",
          "2026-01-01",
          "not-a-date",
          "",
          "100 V",
          "",
          "19.6",
          "20.4",
          "20",
        ],
      ]),
      "inspection.csv",
    );

    expect(result.rows).toEqual([]);
    expect(result.errors).toEqual([
      {
        rowNumber: 2,
        field: "productNo",
        message: 'Row 2, field "productNo" must not be empty.',
      },
      {
        rowNumber: 2,
        field: "inspectionAt",
        message:
          'Row 2, field "inspectionAt" must be a valid ISO date string.',
      },
      {
        rowNumber: 2,
        field: "itemCode",
        message: 'Row 2, field "itemCode" must not be empty.',
      },
      {
        rowNumber: 2,
        field: "targetPoint",
        message:
          'Row 2, field "targetPoint" must be a finite decimal number.',
      },
    ]);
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
