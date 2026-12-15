export type ApplicationErrorCode =
  | "DEVICE_NOT_FOUND"
  | "INVALID_DATE_RANGE"
  | "INVALID_MONTH"
  | "INVALID_IMPORT_ROW";

export class ApplicationError extends Error {
  public readonly code: ApplicationErrorCode;

  public constructor(code: ApplicationErrorCode, message: string) {
    super(message);
    this.name = "ApplicationError";
    this.code = code;
  }
}
