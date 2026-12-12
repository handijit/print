/**
 * Why a value cannot be encoded. `UNKNOWN_AI`, `INVALID_DATE` and `INVALID_COMBINATION` come
 * from the GS1 element strings (GS1-128, GS1 DataMatrix): an application identifier outside the
 * package's table, a date field that is not a day of the calendar, two identifiers GS1 forbids
 * together (`01` with `02` or `37`, two net weights) or one given twice.
 */
type BarcodeErrorCode =
  | "EMPTY"
  | "INVALID_CHARACTERS"
  | "INVALID_LENGTH"
  | "INVALID_CHECK_DIGIT"
  | "TOO_LONG"
  | "UNKNOWN_AI"
  | "INVALID_DATE"
  | "INVALID_COMBINATION";

/** A value the symbology cannot carry. The code says why; the caller words it for its user. */
class BarcodeError extends Error {
  /** Why the value was refused. */
  readonly code: BarcodeErrorCode;

  constructor(code: BarcodeErrorCode, message: string) {
    super(message);
    this.name = "BarcodeError";
    this.code = code;
  }
}

export type { BarcodeErrorCode };
export { BarcodeError };
