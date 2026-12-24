import { Buffer } from "node:buffer";

import { describe, expect, test } from "vitest";

import { PrinterError } from "@handijitcom/print";

import { htmlDataUrl } from "../../lib/electron/html-data-url";
import { listSystemPrinters } from "../../lib/electron/list-system-printers";
import {
  loadHtmlRoll,
  measureHtmlHeight,
  printHtmlSilently,
  printHtmlToPdf,
} from "../../lib/electron/print-html";
import { PRINT_WINDOW_OPTIONS } from "../../lib/electron/print-window";
import type { PrintWindow } from "../../lib/electron/print-window";

type Calls = {
  url?: string;
  print?: unknown;
  pdf?: unknown;
  destroyed: boolean;
};

const fakeWindow = (outcome: {
  success: boolean;
  reason?: string;
  loadError?: Error;
}): { window: PrintWindow; calls: Calls } => {
  const calls: Calls = { destroyed: false };
  const window: PrintWindow = {
    loadURL: (url) => {
      calls.url = url;
      return outcome.loadError === undefined
        ? Promise.resolve()
        : Promise.reject(outcome.loadError);
    },
    webContents: {
      print: (options, callback) => {
        calls.print = options;
        callback(outcome.success, outcome.reason ?? "");
      },
      printToPDF: (options) => {
        calls.pdf = options;
        return Promise.resolve(new Uint8Array([37, 80, 68, 70]));
      },
    },
    destroy: () => {
      calls.destroyed = true;
    },
  };
  return { window, calls };
};

const failure = async (work: Promise<unknown>): Promise<string> => {
  try {
    await work;
    return "resolved";
  } catch (error) {
    return error instanceof PrinterError ? error.code : "OTHER";
  }
};

describe("printHtmlSilently", () => {
  test("should print without a dialog at the page size and close the window", async () => {
    const { window, calls } = fakeWindow({ success: true });
    await printHtmlSilently(() => window, {
      html: "<p>Ş</p>",
      deviceName: "Zebra_GK420d",
      widthMm: 40,
      heightMm: 30,
    });
    expect(
      Buffer.from(calls.url?.split(",")[1] ?? "", "base64").toString("utf8")
    ).toBe("<p>Ş</p>");
    expect(calls.print).toEqual({
      silent: true,
      deviceName: "Zebra_GK420d",
      printBackground: true,
      margins: { marginType: "none" },
      pageSize: { width: 40_000, height: 30_000 },
    });
    expect(calls.destroyed).toBe(true);
  });

  test("should print to the system default printer when no device is named", async () => {
    const { window, calls } = fakeWindow({ success: true });
    await printHtmlSilently(() => window, {
      html: "",
      widthMm: 40.0004,
      heightMm: 30,
    });
    expect(calls.print).not.toHaveProperty("deviceName");
    expect(calls.print).toMatchObject({
      pageSize: { width: 40_000, height: 30_000 },
    });
  });

  test("should report a failed print with Electron's reason and still close the window", async () => {
    const failed = fakeWindow({ success: false, reason: "Printer offline" });
    const job = { html: "", deviceName: "x", widthMm: 40, heightMm: 30 };
    await expect(printHtmlSilently(() => failed.window, job)).rejects.toThrow(
      "Printer offline"
    );
    expect(await failure(printHtmlSilently(() => failed.window, job))).toBe(
      "FAILED"
    );
    expect(failed.calls.destroyed).toBe(true);
    const silent = fakeWindow({ success: false });
    await expect(printHtmlSilently(() => silent.window, job)).rejects.toThrow(
      "The print job failed"
    );
  });

  test("should close the window when the page does not load", async () => {
    const broken = fakeWindow({ success: true, loadError: new Error("boom") });
    await expect(
      printHtmlSilently(() => broken.window, {
        html: "",
        widthMm: 1,
        heightMm: 1,
      })
    ).rejects.toThrow("boom");
    expect(broken.calls.destroyed).toBe(true);
    expect(broken.calls.print).toBeUndefined();
  });
});

describe("printHtmlToPdf", () => {
  test("should render PDF bytes at the page size in inches and close the window", async () => {
    const { window, calls } = fakeWindow({ success: true });
    const bytes = await printHtmlToPdf(() => window, {
      html: "<p/>",
      widthMm: 50.8,
      heightMm: 25.4,
    });
    expect([...bytes]).toEqual([37, 80, 68, 70]);
    expect(calls.pdf).toEqual({
      pageSize: { width: 2, height: 1 },
      margins: { top: 0, bottom: 0, left: 0, right: 0 },
      printBackground: true,
      preferCSSPageSize: true,
    });
    expect(calls.destroyed).toBe(true);
  });

  test("should close the window when the page does not load", async () => {
    const broken = fakeWindow({ success: true, loadError: new Error("boom") });
    await expect(
      printHtmlToPdf(() => broken.window, { html: "", widthMm: 1, heightMm: 1 })
    ).rejects.toThrow("boom");
    expect(broken.calls.destroyed).toBe(true);
  });
});

describe("listSystemPrinters", () => {
  const source = {
    getPrintersAsync: () =>
      Promise.resolve([
        { name: "Zebra_ZD220", displayName: "Zebra ZD220", description: "USB" },
        { name: "Brother_QL", displayName: "", description: "" },
        { name: "Isik", displayName: "Işık Termal", description: "" },
        { name: "Ic", displayName: "İç ofis", description: "" },
      ]),
  };

  test("should list printers by the name to show, in Turkish order by default", async () => {
    const printers = await listSystemPrinters(source);
    expect(printers.map((printer) => printer.displayName)).toEqual([
      "Brother_QL",
      "Işık Termal",
      "İç ofis",
      "Zebra ZD220",
    ]);
    expect(printers[0]).toEqual({
      name: "Brother_QL",
      displayName: "Brother_QL",
      description: "",
    });
  });

  test("should sort in the given locale", async () => {
    const printers = await listSystemPrinters(source, { locale: "en" });
    expect(printers.map((printer) => printer.name)).toEqual([
      "Brother_QL",
      "Ic",
      "Isik",
      "Zebra_ZD220",
    ]);
  });
});

describe("the print window", () => {
  test("should run without script or Node and never show", () => {
    expect(PRINT_WINDOW_OPTIONS.show).toBe(false);
    expect(PRINT_WINDOW_OPTIONS.webPreferences).toMatchObject({
      javascript: false,
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
    });
  });

  test("should load HTML from a UTF-8 base64 data URL, however long", () => {
    expect(htmlDataUrl("a")).toBe("data:text/html;charset=utf-8;base64,YQ==");
    const long = `<p>${"ş".repeat(40_000)}</p>`;
    const url = htmlDataUrl(long);
    expect(
      Buffer.from(url.slice(url.indexOf(",") + 1), "base64").toString("utf8")
    ).toBe(long);
  });
});

describe("a receipt roll at its content's length", () => {
  type Sent = { method: string; params?: Record<string, unknown> };

  /** A window whose DevTools protocol reports `heightPx` (or fails with `error`). */
  const rollWindow = (
    metrics: unknown,
    {
      attached = false,
      error,
      pagesAt = () => 0,
      sheets = [],
    }: {
      attached?: boolean;
      error?: unknown;
      /** How many pages the document prints on at a page length. */
      pagesAt?: (heightMm: number) => number;
      /** The boxes of the merged document's records. */
      sheets?: unknown[];
    } = {}
  ) => {
    const sent: Sent[] = [];
    const urls: string[] = [];
    const state = {
      attached,
      detached: 0,
      destroyed: false,
      print: undefined as unknown,
      pdf: undefined as unknown,
    };
    const window: PrintWindow = {
      loadURL: (url) => {
        urls.push(url);
        return Promise.resolve();
      },
      webContents: {
        print: (options, callback) => {
          state.print = options;
          callback(true, "");
        },
        printToPDF: (options) => {
          state.pdf = options;
          const pages = pagesAt(options.pageSize.height * 25.4);
          return Promise.resolve(
            new TextEncoder().encode(
              `<</Type /Pages>>${"<</Type /Page\n>>".repeat(pages)}`
            )
          );
        },
        debugger: {
          attach: () => {
            state.attached = true;
          },
          detach: () => {
            state.attached = false;
            state.detached += 1;
          },
          isAttached: () => state.attached,
          sendCommand: (method, params) => {
            sent.push({ method, ...(params === undefined ? {} : { params }) });
            if (error !== undefined && method === "Page.getLayoutMetrics") {
              return Promise.reject(error);
            }
            const answers: Record<string, unknown> = {
              "Page.getLayoutMetrics": metrics,
              "DOM.getDocument": { root: { nodeId: 1 } },
              "DOM.querySelectorAll": {
                nodeIds: sheets.map((_, index) => index),
              },
              "DOM.getBoxModel": sheets[Number(params?.["nodeId"])],
            };
            return Promise.resolve(answers[method] ?? {});
          },
        },
      },
      destroy: () => {
        state.destroyed = true;
      },
    };
    const page = (index: number): string =>
      Buffer.from(urls[index]?.split(",")[1] ?? "", "base64").toString("utf8");
    const count = (): number => urls.length;
    return { window, sent, state, page, count };
  };

  test("should keep the page's room for the last line (document-theme 1.8)", async () => {
    const { pageStyle } = await import("@handijitcom/document-theme");
    for (const [widthMm, margin] of [
      [80, "3mm 3.7mm 3mm 4mm"],
      [58, "3mm 4.7mm 3mm 5mm"],
      // Not a roll the theme knows: edge to edge, with nothing to give.
      [76, "0mm 0mm 0mm 0mm"],
    ] as const) {
      const roll = rollWindow({ cssContentSize: { height: 378 } });
      await printHtmlSilently(() => roll.window, {
        html: `<html><head><style>${pageStyle("receipt-80")}</style></head><body class="hd-doc">Fiş</body></html>`,
        widthMm,
        heightMm: "content",
      });
      expect(roll.page(1)).toContain(`margin:${margin}}</style></head>`);
    }
  });

  test("should lay an 80 mm roll out between the theme's margins and print it that long", async () => {
    // 378 CSS px is 100.0125 mm: 100.1 rounded up to a tenth, 1 mm to spare, 3 + 3 mm margins.
    const roll = rollWindow({ cssContentSize: { height: 378 } });
    await printHtmlSilently(() => roll.window, {
      html: "<html><head></head><body>Fiş</body></html>",
      widthMm: 80,
      heightMm: "content",
    });
    // Laid out at the printable 72 mm (272 px), with JavaScript off: the protocol, not a script.
    expect(roll.sent.map((command) => command.method)).toEqual([
      "Emulation.setEmulatedMedia",
      "Emulation.setDeviceMetricsOverride",
      "Page.getLayoutMetrics",
      "DOM.getDocument",
      "DOM.querySelectorAll",
      "Emulation.clearDeviceMetricsOverride",
      "Emulation.setEmulatedMedia",
    ]);
    expect(roll.sent[1]?.params).toMatchObject({ width: 272, height: 1 });
    expect(roll.page(1)).toBe(
      "<html><head><style>@page{size:80mm 107.1mm;margin:3mm 4mm 3mm 4mm}</style></head><body>Fiş</body></html>"
    );
    expect(roll.state.print).toMatchObject({
      pageSize: { width: 80_000, height: 107_100 },
    });
    expect(roll.state).toMatchObject({
      attached: false,
      detached: 1,
      destroyed: true,
    });
  });

  test("sentinel: a roll whose last line spills in print grows until it stands on one page", async () => {
    // Print lays the boxes out taller than measured: 107.1 mm, and 110 are needed.
    const roll = rollWindow(
      { cssContentSize: { height: 378 } },
      { pagesAt: (height) => (height < 110 ? 2 : 1) }
    );
    await printHtmlSilently(() => roll.window, {
      html: "<p>Fiş</p>",
      widthMm: 80,
      heightMm: "content",
    });
    expect(roll.state.print).toMatchObject({ pageSize: { height: 111_100 } });
    // What is printed is what was loaded last, at that length.
    expect(roll.page(roll.count() - 1)).toContain("size:80mm 111.1mm");
  });

  test("should leave receipts merged into one document on their own pages", async () => {
    const merged = rollWindow(
      { cssContentSize: { height: 378 } },
      { pagesAt: () => 3 }
    );
    expect(
      await measureHtmlHeight(() => merged.window, { html: "", widthMm: 80 })
    ).toBe(107.1);
    expect(merged.page(merged.count() - 1)).toContain("size:80mm 107.1mm");
  });

  test("sentinel: merged receipts print as long as the tallest, not as all of them", async () => {
    const box = (height: number) => ({ model: { height } });
    const lengthOf = (sheets: unknown[]) =>
      measureHtmlHeight(
        () =>
          rollWindow({ cssContentSize: { height: 1890 } }, { sheets }).window,
        { html: "", widthMm: 80 }
      );
    expect(await lengthOf([box(200), box(378), box(100)])).toBe(107.1);
    // One record is the document itself; sheets without a box are not measured by.
    expect(await lengthOf([box(200)])).toBe(507.1);
    expect(await lengthOf([{}, {}])).toBe(507.1);
  });

  test("should load a roll into the host's own window and leave it open", async () => {
    const roll = rollWindow({ cssContentSize: { height: 378 } });
    expect(
      await loadHtmlRoll(roll.window, { html: "<p>Fiş</p>", widthMm: 80 })
    ).toBe(107.1);
    expect(roll.page(roll.count() - 1)).toContain("size:80mm 107.1mm");
    expect(roll.state.destroyed).toBe(false);
  });

  test("should stop at the longest page there is", async () => {
    const endless = rollWindow(
      { cssContentSize: { height: 18_800 } },
      { pagesAt: (height) => (height > 5079 && height < 5081 ? 1 : 2) }
    );
    expect(
      await measureHtmlHeight(() => endless.window, { html: "", widthMm: 80 })
    ).toBe(5080);
  });

  test("should print a roll the theme does not know edge to edge, measured as reported", async () => {
    const roll = rollWindow(
      { contentSize: { height: 10 } },
      { attached: true }
    );
    const bytes = await printHtmlToPdf(() => roll.window, {
      html: "<p>no head</p>",
      widthMm: 76,
      heightMm: "content",
    });
    expect(bytes).toBeInstanceOf(Uint8Array);
    // A short receipt prints at least 10 mm long; a debugger the host attached stays attached.
    expect(roll.page(1)).toBe(
      "<style>@page{size:76mm 10mm;margin:0mm 0mm 0mm 0mm}</style><p>no head</p>"
    );
    expect(roll.state.pdf).toMatchObject({
      pageSize: { width: 76 / 25.4, height: 10 / 25.4 },
    });
    expect(roll.state).toMatchObject({ attached: true, detached: 0 });
    // A huge one at most 5 m (plus a 58 mm roll's margins).
    const long = rollWindow({ cssContentSize: { height: 10_000_000 } });
    expect(
      await measureHtmlHeight(() => long.window, { html: "", widthMm: 58 })
    ).toBe(5006);
    expect(long.sent[1]?.params).toMatchObject({ width: 181 });
    expect(long.state.destroyed).toBe(true);
  });

  test("should fail as FAILED without a debugger, a height or a working protocol", async () => {
    const { window } = fakeWindow({ success: true });
    expect(
      await failure(measureHtmlHeight(() => window, { html: "", widthMm: 80 }))
    ).toBe("FAILED");
    for (const metrics of [{}, { cssContentSize: { height: Number.NaN } }]) {
      const roll = rollWindow(metrics);
      expect(
        await failure(
          printHtmlSilently(() => roll.window, {
            html: "",
            widthMm: 80,
            heightMm: "content",
          })
        )
      ).toBe("FAILED");
      expect(roll.state.destroyed).toBe(true);
    }
    for (const error of [new Error("protocol"), "detached"]) {
      const roll = rollWindow({}, { error });
      await expect(
        measureHtmlHeight(() => roll.window, { html: "", widthMm: 80 })
      ).rejects.toThrow(error instanceof Error ? "protocol" : "detached");
      expect(
        await failure(
          measureHtmlHeight(() => roll.window, { html: "", widthMm: 80 })
        )
      ).toBe("FAILED");
    }
  });
});
