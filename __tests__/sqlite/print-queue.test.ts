import { describe, expect, test } from "vitest";

import { PrinterError } from "../../lib/index";
import type { Printer } from "../../lib/index";
import { createPrintQueue } from "../../lib/sqlite";
import type { PrintPayload, PrintSender } from "../../lib/sqlite";
import { openPrintFile, TSC, ZEBRA } from "../support/print-file";

const raw = (text: string): PrintPayload => ({ kind: "raw", data: text });

describe("createPrintQueue", () => {
  test("should send oldest first, fall back, keep failures and share a running drain", async () => {
    const { store } = openPrintFile();
    const tsc = store.savePrinter(TSC);
    store.savePrinter({ ...ZEBRA, fallbackPrinterId: tsc.id });
    const sent: string[] = [];
    let zebraUp = true;
    const send: PrintSender = async (printer: Printer, payload) => {
      await Promise.resolve();
      if (printer.name === "Depo Zebra" && !zebraUp) {
        throw new PrinterError("UNREACHABLE", "Zebra kapalı");
      }
      if (
        printer.name === "Kasa TSC" &&
        (payload as { data: Uint8Array }).data.length === 3
      ) {
        throw new Error("");
      }
      sent.push(
        `${printer.name}:${new TextDecoder().decode((payload as { data: Uint8Array }).data)}`
      );
    };
    const render = (text: string) => (printer: Printer | null) =>
      raw(printer?.name === "Kasa TSC" ? text.slice(0, 3) : text);
    store.enqueue({ kind: "label", render: render("first") });
    const queue = createPrintQueue(store, send);
    const running = queue.drain();
    expect(queue.drain()).toBe(running);
    expect(await running).toEqual({ sent: 1, redirected: 0, failed: 0 });

    zebraUp = false;
    store.enqueue({ kind: "label", render: () => raw("second") });
    const third = store.enqueue({ kind: "label", render: render("third") });
    expect(await queue.drain()).toEqual({ sent: 0, redirected: 1, failed: 1 });
    expect(sent).toEqual(["Depo Zebra:first", "Kasa TSC:second"]);
    // A sender's empty message is kept as FAILED.
    expect(store.getJob(third.id)).toMatchObject({
      status: "failed",
      error: "FAILED",
    });
    expect(await queue.drain()).toEqual({ sent: 0, redirected: 0, failed: 0 });
  });

  test("should keep the reason of a printer without a fallback", async () => {
    const { store } = openPrintFile();
    store.savePrinter(ZEBRA);
    const job = store.enqueue({ kind: "label", render: () => raw("x") });
    const failing = createPrintQueue(store, () =>
      Promise.reject(new PrinterError("TIMEOUT", "zaman aşımı"))
    );
    expect(await failing.drain()).toEqual({
      sent: 0,
      redirected: 0,
      failed: 1,
    });
    expect(store.getJob(job.id)).toMatchObject({
      status: "failed",
      error: "TIMEOUT",
    });
    store.retry(job.id);
    const message = createPrintQueue(store, () =>
      Promise.reject(new Error("kâğıt bitti"))
    );
    await message.drain();
    expect(store.getJob(job.id)).toMatchObject({ error: "kâğıt bitti" });
    store.retry(job.id);
    await createPrintQueue(store, () => Promise.reject("string")).drain();
    expect(store.getJob(job.id)).toMatchObject({ error: "FAILED" });
  });
});
