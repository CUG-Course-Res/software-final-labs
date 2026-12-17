export type DomainErrorCode =
  | "INVALID_PRODUCT_NUMBER"
  | "INVALID_ITEM_CODE"
  | "EMPTY_TEST_DETAILS"
  | "DUPLICATE_ITEM_CODE"
  | "INVALID_MEASUREMENT_RANGE"
  | "NON_FINITE_MEASUREMENT"
  | "INVALID_TIMESTAMP";

export class DomainError extends Error {
  public readonly code: DomainErrorCode;

  public constructor(code: DomainErrorCode, message: string) {
    super(message);
    this.name = "DomainError";
    this.code = code;
  }
}
