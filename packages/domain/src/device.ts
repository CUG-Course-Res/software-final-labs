import { DomainError } from "./errors.js";
import { calculateDeviceResult } from "./result.js";
import { TestDetail } from "./test-detail.js";
import type {
  DeviceInput,
  DeviceResult,
  DeviceSnapshot,
  DeviceUpdateInput,
  TestDetailInput,
  TestDetailSnapshot,
} from "./types.js";

export class Device {
  private currentData: CurrentDeviceData;

  private constructor(
    private readonly productNoValue: string,
    currentData: CurrentDeviceData,
  ) {
    this.currentData = currentData;
  }

  public static create(input: DeviceInput): Device {
    const productNo = normalizeProductNo(input.productNo);
    return new Device(
      productNo,
      createCurrentData({
        ...input,
        productNo,
      }),
    );
  }

  public get productNo(): string {
    return this.productNoValue;
  }

  public get result(): DeviceResult {
    return this.currentData.result;
  }

  public get currentDetails(): readonly TestDetailSnapshot[] {
    return this.currentData.details.map((detail) => detail.toSnapshot());
  }

  public updateCurrentData(input: DeviceUpdateInput): void {
    this.currentData = createCurrentData({
      ...input,
      productNo: this.productNoValue,
    });
  }

  public toSnapshot(): DeviceSnapshot {
    return {
      productNo: this.productNoValue,
      productName: this.currentData.productName,
      manufacturer: this.currentData.manufacturer,
      model: this.currentData.model,
      origin: this.currentData.origin,
      productionDate: cloneOptionalDate(this.currentData.productionDate),
      inspectionAt: cloneRequiredDate(this.currentData.inspectionAt),
      updatedAt: cloneRequiredDate(this.currentData.updatedAt),
      details: this.currentData.details.map((detail) => detail.toSnapshot()),
      result: this.currentData.result,
    };
  }
}

interface CurrentDeviceData {
  readonly productName?: string;
  readonly manufacturer?: string;
  readonly model?: string;
  readonly origin?: string;
  readonly productionDate?: Date;
  readonly inspectionAt: Date;
  readonly updatedAt: Date;
  readonly details: readonly TestDetail[];
  readonly result: DeviceResult;
}

function createCurrentData(
  input: DeviceInput,
): CurrentDeviceData {
  const details = createUniqueDetails(input.details);
  const inspectionAt = validateDate(input.inspectionAt, "inspectionAt");
  const updatedAt = validateDate(
    input.updatedAt ?? input.inspectionAt,
    "updatedAt",
  );

  return {
    productName: input.productName,
    manufacturer: input.manufacturer,
    model: input.model,
    origin: input.origin,
    productionDate: input.productionDate
      ? validateDate(input.productionDate, "productionDate")
      : undefined,
    inspectionAt,
    updatedAt,
    details,
    result: calculateDeviceResult(details),
  };
}

function createUniqueDetails(
  inputs: readonly TestDetailInput[],
): readonly TestDetail[] {
  if (inputs.length === 0) {
    throw new DomainError(
      "EMPTY_TEST_DETAILS",
      "At least one test detail is required.",
    );
  }

  const details: TestDetail[] = [];
  const itemCodes = new Set<string>();

  for (const input of inputs) {
    const detail = TestDetail.create(input);
    if (itemCodes.has(detail.itemCode)) {
      throw new DomainError(
        "DUPLICATE_ITEM_CODE",
        `itemCode "${detail.itemCode}" must be unique within a device.`,
      );
    }

    itemCodes.add(detail.itemCode);
    details.push(detail);
  }

  return details;
}

function normalizeProductNo(value: string): string {
  const productNo = value.trim();
  if (productNo.length === 0) {
    throw new DomainError(
      "INVALID_PRODUCT_NUMBER",
      "productNo must not be empty.",
    );
  }

  return productNo;
}

function validateDate(value: Date, fieldName: string): Date {
  const timestamp = value.getTime();
  if (!Number.isFinite(timestamp)) {
    throw new DomainError(
      "INVALID_TIMESTAMP",
      `${fieldName} must be a valid Date.`,
    );
  }

  return new Date(timestamp);
}

function cloneOptionalDate(value: Date | undefined): Date | undefined {
  return value ? new Date(value.getTime()) : undefined;
}

function cloneRequiredDate(value: Date): Date {
  return new Date(value.getTime());
}
