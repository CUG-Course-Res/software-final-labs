export class ApiInputError extends Error {
  public readonly code = "INVALID_REQUEST";

  public constructor(message: string) {
    super(message);
    this.name = "ApiInputError";
  }
}

export class DatabaseNotConfiguredError extends Error {
  public readonly code = "DATABASE_NOT_CONFIGURED";

  public constructor() {
    super("DATABASE_URL is not configured.");
    this.name = "DatabaseNotConfiguredError";
  }
}
