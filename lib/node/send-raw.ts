import { Buffer } from "node:buffer";
import { createConnection } from "node:net";

import { PrinterError, RAW_PORT } from "@handijitcom/print";
import type { PrinterErrorCode } from "@handijitcom/print";

/** What `sendRaw` needs of a socket: the part of `node:net`'s `Socket` it uses. */
type RawSocket = {
  once(event: "connect", listener: () => void): unknown;
  once(
    event: "error",
    listener: (error: Error & { code?: string }) => void
  ): unknown;
  end(data: Uint8Array, callback: () => void): unknown;
  destroy(): unknown;
};

/** Options of `sendRaw`. */
type SendRawOptions = {
  /** The printer's host name or address. */
  host: string;
  /** The printer's raw port. Default 9100 (`RAW_PORT`). */
  port?: number;
  /** The commands: a string is sent as UTF-8 (ZPL under `^CI28`, TSPL `CODEPAGE UTF-8`). */
  data: string | Uint8Array;
  /**
   * Connecting and writing together, in milliseconds; a printer that does not answer fails
   * within this with `TIMEOUT`. Default 5000; a value that is not a positive number of at most
   * 2^31 − 1 ms falls back to it.
   */
  timeoutMs?: number;
  /** Opens the socket; `node:net`'s `createConnection` by default. For tests and proxies. */
  connect?: (options: { host: string; port: number }) => RawSocket;
};

const DEFAULT_TIMEOUT_MS = 5000;
/** The largest delay a timer takes; above it Node fires the timer at once. */
const MAX_TIMEOUT_MS = 2 ** 31 - 1;

const errorCode = (code: string | undefined): PrinterErrorCode => {
  switch (code) {
    case "ECONNREFUSED":
      return "REFUSED";
    case "ETIMEDOUT":
      return "TIMEOUT";
    case "EHOSTUNREACH":
    case "ENETUNREACH":
    case "ENOTFOUND":
    case "EAI_AGAIN":
    case "EHOSTDOWN":
      return "UNREACHABLE";
    default:
      return "FAILED";
  }
};

const timeoutOf = (timeoutMs: number): number =>
  timeoutMs > 0 && timeoutMs <= MAX_TIMEOUT_MS ? timeoutMs : DEFAULT_TIMEOUT_MS;

/**
 * Sends commands (ZPL, TSPL, ESC/POS) to a printer's raw TCP port and resolves once they have
 * left this computer. Rejects with a `PrinterError`: `REFUSED`, `UNREACHABLE`, `TIMEOUT` or
 * `FAILED`. The socket is closed either way.
 */
const sendRaw = ({
  host,
  port = RAW_PORT,
  data,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  connect = (options) => createConnection(options),
}: SendRawOptions): Promise<void> =>
  new Promise((resolve, reject) => {
    let isSettled = false;
    let socket: RawSocket | null = null;
    const finish = (error?: PrinterError): void => {
      if (isSettled) return;
      isSettled = true;
      clearTimeout(timer);
      socket?.destroy();
      if (error === undefined) resolve();
      else reject(error);
    };
    const timer = setTimeout(() => {
      finish(new PrinterError("TIMEOUT", `${host}:${port} did not answer`));
    }, timeoutOf(timeoutMs));
    try {
      socket = connect({ host, port });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      finish(new PrinterError("FAILED", message));
      return;
    }
    const opened = socket;
    opened.once("error", (error) => {
      finish(new PrinterError(errorCode(error.code), error.message));
    });
    opened.once("connect", () => {
      const bytes = typeof data === "string" ? Buffer.from(data, "utf8") : data;
      opened.end(bytes, () => finish());
    });
  });

export type { RawSocket, SendRawOptions };
export { sendRaw };
