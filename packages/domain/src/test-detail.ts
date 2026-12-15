import { DomainError } from "./errors.js";
import type {
  ItemResult,
  TestDetailInput,
  TestDetailSnapshot,
} from "./types.js";

export interface MeasurementInput {
  readonly lowerBound: number;
  readonly upperBound: number;
  readonly measuredValue: number;
}

export function calculateItemResult(
  input: MeasurementInput,
): ItemResult {
  assertFiniteMeasurement(input.lowerBound, "lowerBound");
  assertFiniteMeasurement(input.upperBound, "upperBound");
  assertFiniteMeasurement(input.measuredValue, "measuredValue");

  if (input.lowerBound > input.upperBound) {
    throw new DomainError(
      "INVALID_MEASUREMENT_RANGE",
      "lowerBound must be less than or equal to upperBound.",
    );
  }

  return input.measuredValue >= input.lowerBound &&
    input.measuredValue <= input.upperBound
    ? "qualified"
    : "unqualified";
}

export class TestDetail {
  private constructor(private readonly snapshot: TestDetailSnapshot) {}

  public static create(input: TestDetailInput): TestDetail {
    const itemCode = input.itemCode.trim();
    if (itemCode.length === 0) {
      throw new DomainError(
        "INVALID_ITEM_CODE",
        "itemCode must not be empty.",
      );
    }

    const result = calculateItemResult(input);

    return new TestDetail({
      itemCode,
      grade: input.grade,
      targetPoint: input.targetPoint,
      lowerBound: input.lowerBound,
      upperBound: input.upperBound,
      measuredValue: input.measuredValue,
      result,
    });
  }

  public get itemCode(): string {
    return this.snapshot.itemCode;
  }

  public get result(): ItemResult {
    return this.snapshot.result;
  }

  public toSnapshot(): TestDetailSnapshot {
    return { ...this.snapshot };
  }
}

function assertFiniteMeasurement(value: number, fieldName: string): void {
  if (!Number.isFinite(value)) {
    throw new DomainError(
      "NON_FINITE_MEASUREMENT",
      `${fieldName} must be a finite number.`,
    );
  }
}
