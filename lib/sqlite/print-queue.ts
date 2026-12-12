import { PrinterError } from "@handijitcom/print";
import type { Printer } from "@handijitcom/print";

import type { PrintJob, PrintPayload, PrintStore } from "./print-store";

/**
 * Sends one payload to one printer: `sendRaw` for a network printer, `printHtmlSilently` (in
 * Electron's main process) for a driver printer. Rejects when the printer did not take it,
 * preferably with a `PrinterError`, whose code the job's history keeps.
 */
type PrintSender = (
  printer: Printer,
  payload: PrintPayload,
  job: PrintJob
) => Promise<void>;

/** What one drain did. */
type DrainResult = {
  /** Jobs printed on their own printer. */
  sent: number;
  /** Jobs printed on their printer's fallback. */
  redirected: number;
  /** Jobs that failed (kept with their payload for `retry`). */
  failed: number;
};

/** The persistent queue's runner. */
type PrintQueue = {
  /**
   * Sends queued jobs one at a time, oldest first, until none is left: each to its printer, then
   * to the fallback when its printer fails. A call while a drain runs returns that drain.
   */
  drain(): Promise<DrainResult>;
};

const reasonOf = (error: unknown): string =>
  error instanceof PrinterError
    ? error.code
    : error instanceof Error && error.message !== ""
      ? error.message
      : "FAILED";

/**
 * The runner of the persistent print queue over a store and the host's sender. Nothing runs
 * until `drain` is called: the host calls it after queueing a job and once at start (after
 * `store.recover()`), so jobs a closed program left queued are printed when it opens again.
 */
const createPrintQueue = (store: PrintStore, send: PrintSender): PrintQueue => {
  let running: Promise<DrainResult> | null = null;
  const work = async (): Promise<DrainResult> => {
    const result: DrainResult = { sent: 0, redirected: 0, failed: 0 };
    for (;;) {
      const claimed = store.claimNext();
      if (claimed === null) return result;
      const { job, printer, payload, fallback } = claimed;
      try {
        await send(printer, payload, job);
        store.complete(job.id);
        result.sent += 1;
        continue;
      } catch (error) {
        if (fallback === null) {
          store.fail(job.id, reasonOf(error));
          result.failed += 1;
          continue;
        }
      }
      try {
        await send(fallback.printer, fallback.payload, job);
        store.complete(job.id, { redirected: true });
        result.redirected += 1;
      } catch (error) {
        store.fail(job.id, reasonOf(error));
        result.failed += 1;
      }
    }
  };
  return {
    drain: () => {
      running ??= work().finally(() => {
        running = null;
      });
      return running;
    },
  };
};

export type { DrainResult, PrintQueue, PrintSender };
export { createPrintQueue };
