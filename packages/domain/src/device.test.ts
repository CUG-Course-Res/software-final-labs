import { describe, expect, it } from "vitest";
import {
  calculateDeviceResult,
  calculateItemResult,
  Device,
  DomainError,
  TestDetail,
} from "./index.js";
import type { DeviceInput, TestDetailInput } from "./index.js";

const inspectionAt = new Date("2026-12-16T08:00:00.000Z");

function createDetail(
  overrides: Partial<TestDetailInput> = {},
): TestDetailInput {
  return {
    itemCode: "PT1",
    grade: "100 V",
    targetPoint: 20,
    lowerBound: 19.6,
    upperBound: 20.4,
    measuredValue: 20,
    ...overrides,
  };
}

function createDeviceInput(
  overrides: Partial<DeviceInput> = {},
): DeviceInput {
  return {
    productNo: "PT-001",
    productName: "二次压降检测仪",
    manufacturer: "示例厂商",
    model: "Model-1",
    origin: "中国",
    inspectionAt,
    details: [
      createDetail(),
      createDetail({
        itemCode: "CT1",
        grade: "5 A",
        targetPoint: 5,
        lowerBound: 4.9,
        upperBound: 5.1,
        measuredValue: 4.99,
      }),
    ],
    ...overrides,
  };
}

describe("test detail rules", () => {
  it("accepts PT1 and CT1 example values", () => {
    const pt1 = TestDetail.create(createDetail());
    const ct1 = TestDetail.create(
      createDetail({
        itemCode: "CT1",
        grade: "5 A",
        targetPoint: 5,
        lowerBound: 4.9,
        upperBound: 5.1,
        measuredValue: 4.99,
      }),
    );

    expect(pt1.result).toBe("qualified");
    expect(ct1.result).toBe("qualified");
  });

  it("treats both bounds as inclusive", () => {
    expect(
      calculateItemResult({
        lowerBound: 0,
        upperBound: 1,
        measuredValue: 0,
      }),
    ).toBe("qualified");
    expect(
      calculateItemResult({
        lowerBound: 0,
        upperBound: 1,
        measuredValue: 1,
      }),
    ).toBe("qualified");
  });

  it("rejects an invalid range and non-finite values", () => {
    expect(() =>
      calculateItemResult({
        lowerBound: 2,
        upperBound: 1,
        measuredValue: 1,
      }),
    ).toThrowError(DomainError);
    expect(() =>
      calculateItemResult({
        lowerBound: 0,
        upperBound: 1,
        measuredValue: Number.NaN,
      }),
    ).toThrowError(DomainError);
  });
});

describe("device aggregate", () => {
  it("marks the device unqualified when one current detail is unqualified", () => {
    const device = Device.create(
      createDeviceInput({
        details: [
          createDetail(),
          createDetail({
            itemCode: "CT1",
            measuredValue: 5.2,
            lowerBound: 4.9,
            upperBound: 5.1,
          }),
        ],
      }),
    );

    expect(device.result).toBe("unqualified");
  });

  it("allows a partial set of experiment items", () => {
    const device = Device.create(
      createDeviceInput({ details: [createDetail()] }),
    );

    expect(device.currentDetails).toHaveLength(1);
    expect(device.result).toBe("qualified");
  });

  it("rejects empty and duplicate experiment items", () => {
    expect(() =>
      Device.create(createDeviceInput({ details: [] })),
    ).toThrowError(DomainError);
    expect(() =>
      Device.create(
        createDeviceInput({
          details: [createDetail(), createDetail()],
        }),
      ),
    ).toThrowError(DomainError);
  });

  it("recalculates the result after replacing current data", () => {
    const device = Device.create(createDeviceInput());

    device.updateCurrentData({
      inspectionAt: new Date("2026-12-17T08:00:00.000Z"),
      updatedAt: new Date("2026-12-17T08:01:00.000Z"),
      productName: "二次压降检测仪",
      manufacturer: "示例厂商",
      model: "Model-1",
      origin: "中国",
      details: [
        createDetail({
          measuredValue: 21,
        }),
      ],
    });

    expect(device.result).toBe("unqualified");
    expect(device.toSnapshot().details[0]?.measuredValue).toBe(21);
    expect(device.toSnapshot().updatedAt).toEqual(
      new Date("2026-12-17T08:01:00.000Z"),
    );
  });

  it("calculates an aggregate result only for a non-empty set", () => {
    expect(() =>
      calculateDeviceResult([]),
    ).toThrowError(DomainError);
  });

  it("normalizes the product number but keeps it immutable", () => {
    const device = Device.create(
      createDeviceInput({ productNo: "  PT-001  " }),
    );
    device.updateCurrentData(createDeviceInput());

    expect(device.productNo).toBe("PT-001");
    expect(device.toSnapshot().productNo).toBe("PT-001");
  });
});
