/**
 * Why a printer could not be reached or did not print. The package never throws
 * `INVALID_ADDRESS`; it is there for the caller, for an address `parseNetworkAddress` refused.
 */
type PrinterErrorCode =
  "INVALID_ADDRESS" | "UNREACHABLE" | "REFUSED" | "TIMEOUT" | "FAILED";

/**
 * A print job that did not reach its printer or failed there. The code says why; the caller
 * words it for its user. Thrown by `@handijitcom/print/node` and `@handijitcom/print/electron`;
 * import the class from `@handijitcom/print` to test with `instanceof`.
 */
class PrinterError extends Error {
  /** Why the job failed. */
  readonly code: PrinterErrorCode;

  constructor(code: PrinterErrorCode, message: string) {
    super(message);
    this.name = "PrinterError";
    this.code = code;
  }
}

export type { PrinterErrorCode };
export { PrinterError };
