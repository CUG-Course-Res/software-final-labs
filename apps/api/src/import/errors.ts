export interface ImportFileIssue {
  readonly rowNumber?: number;
  readonly field?: string;
}

export class ImportFileError extends Error {
  public readonly code = "INVALID_IMPORT_FILE";
  public readonly rowNumber?: number;
  public readonly field?: string;

  public constructor(message: string, issue: ImportFileIssue = {}) {
    super(message);
    this.name = "ImportFileError";
    this.rowNumber = issue.rowNumber;
    this.field = issue.field;
  }
}
