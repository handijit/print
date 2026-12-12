import { describe, expect, test } from "vitest";

import { labelTargetOf, renderLabelPayload } from "../../lib/index";
import type { LabelTemplate, Printer } from "../../lib/index";
import {
  migratePrintSchema,
  PRINT_SCHEMA_VERSION,
  PrintStoreError,
  printSchemaVersion,
} from "../../lib/sqlite";
import type { PrintJobInput, PrintPayload } from "../../lib/sqlite";
import {
  LASER,
  openPrintFile,
  RECEIPT,
  TSC,
  ZEBRA,
} from "../support/print-file";

const SHELF: LabelTemplate = {
  widthMm: 40,
  heightMm: 30,
  items: [
    {
      id: "b",
      type: "barcode",
      x: 2,
      y: 2,
      width: 36,
      height: 20,
      symbology: "auto",
      value: "{barcode}",
      showText: true,
    },
  ],
};
const PAGES = [{ data: { barcode: "8690001000011" }, copies: 3 }];

/** Renders the shelf label for whatever printer the store hands over (a PDF page for none). */
const labelJob = (overrides: Partial<PrintJobInput> = {}): PrintJobInput => ({
  kind: "label",
  title: "Raf etiketi",
  render: (printer: Printer | null): PrintPayload =>
    renderLabelPayload(
      SHELF,
      PAGES,
      printer === null
        ? { language: "page", css: "" }
        : (labelTargetOf(printer, { css: "" }) ?? { language: "page", css: "" })
    ),
  labels: 1,
  copies: 3,
  items: [{ variantId: "019a0000-0000-7000-8000-000000000001", copies: 3 }],
  ...overrides,
});

const refusal = (work: () => unknown): string => {
  try {
    work();
    return "none";
  } catch (error) {
    if (!(error instanceof PrintStoreError)) throw error;
    return [
      error.code,
      ...error.problems.map((p) => `${p.field}:${p.code}`),
    ].join(" ");
  }
};

describe("printers", () => {
  test("should keep a printer with its paper in micrometres and read it back in millimetres", () => {
    const { store, db } = openPrintFile();
    const saved = store.savePrinter({
      ...ZEBRA,
      name: "  Depo Zebra  ",
      address: " 192.168.1.40 ",
    });
    expect(saved).toMatchObject({
      id: 1,
      name: "Depo Zebra",
      address: "192.168.1.40",
      paper: { widthMm: 40, heightMm: 30, gapMm: 2 },
      isDefault: true,
      createdAt: "2026-11-13T09:00:01.000Z",
    });
    expect(
      db.prepare("SELECT width_um, height_um, gap_um FROM print_printer").get()
    ).toEqual({
      width_um: 40000,
      height_um: 30000,
      gap_um: 2000,
    });
    expect(store.getPrinter(1)).toEqual(saved);
    expect(store.getPrinter(9)).toBeNull();
  });

  test("should keep one default per media and list defaults first", () => {
    const { store } = openPrintFile();
    const zebra = store.savePrinter(ZEBRA);
    const tsc = store.savePrinter({ ...TSC, isDefault: true });
    const receipt = store.savePrinter(RECEIPT);
    expect(store.getPrinter(zebra.id)?.isDefault).toBe(false);
    expect(store.choosePrinter("label")?.id).toBe(tsc.id);
    expect(store.choosePrinter("receipt")?.id).toBe(receipt.id);
    expect(store.choosePrinter("sheet")).toBeNull();
    store.savePrinter({
      ...TSC,
      id: tsc.id,
      status: "passive",
      isDefault: true,
    });
    expect(store.choosePrinter("label")).toBeNull();
    expect(store.listPrinters().map((printer) => printer.name)).toEqual([
      "Kasa TSC",
      "Kasa fiş",
      "Depo Zebra",
    ]);
  });

  test("should change a printer and remember the paper it was last used with", () => {
    const { store } = openPrintFile();
    const zebra = store.savePrinter(ZEBRA);
    const changed = store.savePrinter({
      ...ZEBRA,
      id: zebra.id,
      dpi: 300,
      name: "Zebra 300",
    });
    expect(changed).toMatchObject({
      dpi: 300,
      name: "Zebra 300",
      createdAt: zebra.createdAt,
    });
    expect(changed.updatedAt > zebra.updatedAt).toBe(true);
    expect(
      store.rememberPaper(zebra.id, { widthMm: 60, heightMm: 40, gapMm: 3 })
        .paper
    ).toEqual({
      widthMm: 60,
      heightMm: 40,
      gapMm: 3,
    });
    expect(
      refusal(() =>
        store.rememberPaper(zebra.id, { widthMm: 60, heightMm: 0, gapMm: 3 })
      )
    ).toBe("INVALID paper:INVALID_PAPER");
    expect(
      refusal(() =>
        store.rememberPaper(99, { widthMm: 60, heightMm: 40, gapMm: 3 })
      )
    ).toBe("NOT_FOUND");
    const receipt = store.savePrinter(RECEIPT);
    expect(
      store.rememberPaper(receipt.id, { widthMm: 58, heightMm: 0, gapMm: 0 })
        .paper.widthMm
    ).toBe(58);
  });

  test("should refuse settings that cannot be and a fallback that is not there", () => {
    const { store } = openPrintFile();
    expect(
      refusal(() =>
        store.savePrinter({ ...ZEBRA, address: "192.168.1.40:99999" })
      )
    ).toBe("INVALID address:INVALID_ADDRESS");
    expect(
      refusal(() => store.savePrinter({ ...ZEBRA, fallbackPrinterId: 7 }))
    ).toBe("INVALID fallbackPrinterId:FALLBACK_NOT_FOUND");
    expect(refusal(() => store.savePrinter({ ...ZEBRA, id: 3 }))).toBe(
      "NOT_FOUND"
    );
    const zebra = store.savePrinter(ZEBRA);
    expect(
      refusal(() =>
        store.savePrinter({
          ...ZEBRA,
          id: zebra.id,
          fallbackPrinterId: zebra.id,
        })
      )
    ).toBe("INVALID fallbackPrinterId:FALLBACK_IS_ITSELF");
  });

  test("should delete a printer, unlinking the printers and jobs that pointed at it", () => {
    const { store } = openPrintFile();
    const tsc = store.savePrinter(TSC);
    const zebra = store.savePrinter({ ...ZEBRA, fallbackPrinterId: tsc.id });
    const job = store.enqueue(labelJob({ printerId: zebra.id }));
    store.removePrinter(tsc.id);
    expect(store.getPrinter(zebra.id)?.fallbackPrinterId).toBeNull();
    expect(store.claimNext()?.fallback).toBeNull();
    store.fail(job.id, "TIMEOUT");
    store.removePrinter(zebra.id);
    expect(store.getJob(job.id)).toMatchObject({
      printerId: null,
      printerName: "Depo Zebra",
    });
    expect(refusal(() => store.removePrinter(zebra.id))).toBe("NOT_FOUND");
  });
});

describe("the print queue", () => {
  test("should queue a job rendered for its printer and its fallback, with who asked", () => {
    const { store, db } = openPrintFile();
    const tsc = store.savePrinter(TSC);
    store.savePrinter({ ...ZEBRA, fallbackPrinterId: tsc.id });
    const job = store.enqueue(
      labelJob({
        template: { id: "019a0000-0000-7000-8000-0000000000aa", revision: 3 },
        source: {
          type: "workorder.work_order",
          id: "019a0000-0000-7000-8000-0000000000bb",
        },
        origin: "document",
        device: "Depo telefonu",
      })
    );
    expect(job).toMatchObject({
      id: 1,
      kind: "label",
      title: "Raf etiketi",
      template: { id: "019a0000-0000-7000-8000-0000000000aa", revision: 3 },
      printerName: "Depo Zebra",
      target: "printer",
      copies: 3,
      origin: "document",
      source: {
        type: "workorder.work_order",
        id: "019a0000-0000-7000-8000-0000000000bb",
      },
      userId: "user-ayse",
      device: "Depo telefonu",
      status: "queued",
      attempts: 0,
      hasPayload: true,
      items: [{ variantId: "019a0000-0000-7000-8000-000000000001", copies: 3 }],
    });
    expect(store.queueLength()).toBe(1);
    const claimed = store.claimNext();
    expect(claimed?.printer.name).toBe("Depo Zebra");
    const zpl = new TextDecoder().decode(
      (claimed?.payload as { data: Uint8Array }).data
    );
    expect(zpl).toContain("^PQ3,0,1,Y");
    expect(claimed?.fallback?.printer.name).toBe("Kasa TSC");
    const tspl = new TextDecoder().decode(
      (claimed?.fallback?.payload as { data: Uint8Array }).data
    );
    expect(tspl).toContain("PRINT 1,3");
    expect(claimed?.job).toMatchObject({ status: "printing", attempts: 1 });
    expect(store.claimNext()).toBeNull();
    const done = store.complete(job.id, { redirected: true });
    expect(done).toMatchObject({
      status: "redirected",
      printerName: "Kasa TSC",
      hasPayload: false,
    });
    expect(
      db.prepare("SELECT payload, fallback_payload FROM print_job").get()
    ).toEqual({
      payload: null,
      fallback_payload: null,
    });
  });

  test("should take the default printer of the kind's media, or say there is none", () => {
    const { store } = openPrintFile();
    expect(refusal(() => store.enqueue(labelJob()))).toBe("NOT_FOUND");
    store.savePrinter(RECEIPT);
    const receipt = store.enqueue({
      kind: "receipt",
      render: () => ({ kind: "raw", data: new Uint8Array([0x1b, 0x40]) }),
      userId: null,
    });
    expect(receipt).toMatchObject({
      printerName: "Kasa fiş",
      title: "",
      origin: "manual",
      labels: 1,
      copies: 1,
      userId: null,
      device: null,
      items: [],
      template: null,
      source: null,
    });
    expect(store.claimNext()?.payload).toEqual({
      kind: "raw",
      data: new Uint8Array([0x1b, 0x40]),
    });
    store.savePrinter(LASER);
    store.enqueue({
      kind: "document",
      render: () => ({
        kind: "html",
        html: "<p>A4</p>",
        widthMm: 210,
        heightMm: 297,
      }),
    });
    expect(store.claimNext()?.payload).toEqual({
      kind: "html",
      html: "<p>A4</p>",
      widthMm: 210,
      heightMm: 297,
    });
  });

  test("should keep a roll page's length as its content's", () => {
    const { store } = openPrintFile();
    const laser = store.savePrinter({
      ...LASER,
      media: "receipt",
      paper: { widthMm: 80, heightMm: 0, gapMm: 0 },
    });
    store.enqueue({
      kind: "receipt",
      printerId: laser.id,
      render: () => ({
        kind: "html",
        html: "<p>fiş</p>",
        widthMm: 80,
        heightMm: "content",
      }),
    });
    expect(store.claimNext()?.payload).toEqual({
      kind: "html",
      html: "<p>fiş</p>",
      widthMm: 80,
      heightMm: "content",
    });
  });

  test("should give a raw printer's fallback page job the job's page size", () => {
    const { store } = openPrintFile();
    const laser = store.savePrinter({
      ...LASER,
      media: "label",
      paper: { widthMm: 40, heightMm: 30, gapMm: 0 },
    });
    store.savePrinter({ ...ZEBRA, fallbackPrinterId: laser.id });
    store.enqueue(labelJob());
    expect(store.claimNext()?.fallback?.payload).toMatchObject({
      kind: "html",
      widthMm: 40,
      heightMm: 30,
    });
  });

  test("should log a PDF job without queueing it for a printer", () => {
    const { store } = openPrintFile();
    const pdf = store.enqueue(labelJob({ printerId: null }));
    expect(pdf).toMatchObject({
      target: "pdf",
      printerId: null,
      printerName: "",
    });
    expect(store.queueLength()).toBe(0);
    expect(store.claimNext()).toBeNull();
    expect(store.complete(pdf.id)).toMatchObject({
      status: "sent",
      hasPayload: false,
    });
    const failed = store.enqueue(labelJob({ printerId: null }));
    expect(store.fail(failed.id, "the disk is full")).toMatchObject({
      status: "failed",
      error: "the disk is full",
    });
  });

  test("should refuse a passive printer, a missing one and counts that are not whole", () => {
    const { store } = openPrintFile();
    const zebra = store.savePrinter({ ...ZEBRA, status: "passive" });
    expect(
      refusal(() => store.enqueue(labelJob({ printerId: zebra.id })))
    ).toBe("WRONG_STATUS");
    expect(refusal(() => store.enqueue(labelJob({ printerId: 42 })))).toBe(
      "NOT_FOUND"
    );
    expect(
      refusal(() =>
        store.enqueue(labelJob({ printerId: null, labels: -1, copies: 1.5 }))
      )
    ).toBe("INVALID labels:INVALID_COUNT copies:INVALID_COUNT");
  });

  test("should fail a queued job whose printer went away or became passive", () => {
    const { store } = openPrintFile();
    const zebra = store.savePrinter(ZEBRA);
    const tsc = store.savePrinter(TSC);
    const first = store.enqueue(labelJob({ printerId: zebra.id }));
    const second = store.enqueue(labelJob({ printerId: tsc.id }));
    store.removePrinter(zebra.id);
    store.savePrinter({ ...TSC, id: tsc.id, status: "passive" });
    expect(store.claimNext()).toBeNull();
    expect(store.getJob(first.id)).toMatchObject({
      status: "failed",
      error: "PRINTER_GONE",
    });
    expect(store.getJob(second.id)).toMatchObject({
      status: "failed",
      error: "PRINTER_PASSIVE",
    });
  });

  test("should skip a fallback that became passive or lost its payload", () => {
    const { store } = openPrintFile();
    const tsc = store.savePrinter(TSC);
    const zebra = store.savePrinter({ ...ZEBRA, fallbackPrinterId: tsc.id });
    store.enqueue(labelJob({ printerId: zebra.id }));
    store.savePrinter({ ...TSC, id: tsc.id, status: "passive" });
    expect(store.claimNext()?.fallback).toBeNull();
    // A passive fallback renders nothing when the job is queued.
    const late = store.enqueue(labelJob({ printerId: zebra.id }));
    store.savePrinter({ ...TSC, id: tsc.id, status: "active" });
    expect(store.getJob(late.id)?.status).toBe("queued");
    expect(store.claimNext()?.fallback).toBeNull();
  });

  test("should retry, cancel and recover jobs, and refuse the wrong state", () => {
    const { store } = openPrintFile();
    store.savePrinter(ZEBRA);
    const job = store.enqueue(labelJob());
    expect(refusal(() => store.complete(job.id))).toBe("WRONG_STATUS");
    expect(refusal(() => store.retry(job.id))).toBe("WRONG_STATUS");
    store.claimNext();
    expect(refusal(() => store.cancel(job.id))).toBe("WRONG_STATUS");
    expect(store.fail(job.id, "UNREACHABLE")).toMatchObject({
      status: "failed",
      hasPayload: true,
    });
    expect(store.retry(job.id)).toMatchObject({
      status: "queued",
      error: null,
      finishedAt: null,
    });
    expect(store.cancel(job.id)).toMatchObject({ status: "cancelled" });
    expect(store.retry(job.id).status).toBe("queued");
    store.claimNext();
    expect(store.recover()).toBe(1);
    expect(store.getJob(job.id)).toMatchObject({
      status: "failed",
      error: "INTERRUPTED",
      attempts: 2,
    });
    expect(store.recover()).toBe(0);
    store.retry(job.id);
    store.claimNext();
    store.complete(job.id);
    expect(store.getJob(job.id)).toMatchObject({
      status: "sent",
      hasPayload: false,
    });
    expect(refusal(() => store.retry(job.id))).toBe("WRONG_STATUS");
    expect(refusal(() => store.getJob(99) ?? store.cancel(99))).toBe(
      "NOT_FOUND"
    );
  });

  test("should refuse to retry a job whose payload is gone", () => {
    const { store, db } = openPrintFile();
    store.savePrinter(ZEBRA);
    const job = store.enqueue(labelJob());
    store.cancel(job.id);
    db.prepare("UPDATE print_job SET payload = NULL").run();
    expect(refusal(() => store.retry(job.id))).toBe("WRONG_STATUS");
  });

  test("should page the history newest first, filter by state and prune old jobs", () => {
    const { store } = openPrintFile();
    store.savePrinter(ZEBRA);
    const ids = Array.from({ length: 5 }, () => store.enqueue(labelJob()).id);
    store.cancel(ids[0] as number);
    const first = store.listJobs({ limit: 2 });
    expect(first.rows.map((job) => job.id)).toEqual([5, 4]);
    expect(first.next).toBe(4);
    const last = store.listJobs({ limit: 10, before: 2 });
    expect(last).toEqual({
      rows: [expect.objectContaining({ id: 1 })],
      next: null,
    });
    expect(
      store.listJobs({ status: ["cancelled"] }).rows.map((job) => job.id)
    ).toEqual([1]);
    expect(store.listJobs({ limit: 0, before: null }).rows).toHaveLength(1);
    expect(store.listJobs().rows).toHaveLength(5);
    expect(store.pruneJobs("2026-11-14T00:00:00.000Z")).toBe(1);
    expect(store.listJobs().rows.map((job) => job.id)).toEqual([5, 4, 3, 2]);
    expect(store.pruneJobs("2026-11-13T00:00:00.000Z")).toBe(0);
  });
});

describe("the print tables' migration", () => {
  test("should be idempotent and report its version", () => {
    const { db } = openPrintFile();
    expect(printSchemaVersion(db)).toBe(PRINT_SCHEMA_VERSION);
    expect(migratePrintSchema(db)).toEqual({ from: 1, to: 1 });
    expect(
      migratePrintSchema(db, {
        transaction: (work) => work(),
      })
    ).toEqual({ from: 1, to: 1 });
  });
});
