import { describe, expect, test } from "vitest";

import { encodeLinear } from "../../../lib/shared/barcode/linear";
import { encodeDataMatrix } from "../../../lib/shared/barcode/datamatrix";
import { chequeFields } from "../../../lib/shared/form/instruments";
import { offsetTemplate } from "../../../lib/shared/form/offsets";
import { renderLabelPayload } from "../../../lib/shared/label/label-payload";
import type { LabelTarget } from "../../../lib/shared/label/label-payload";
import { layoutLabel } from "../../../lib/shared/label/layout-label";
import { renderTspl } from "../../../lib/shared/label/tspl";
import { renderZpl } from "../../../lib/shared/label/zpl";
import {
  labelTargetOf,
  printerProblems,
} from "../../../lib/shared/printer/printer";
import type {
  Printer,
  PrinterInput,
} from "../../../lib/shared/printer/printer";
import { renderBarcodeSvg } from "../../../lib/shared/render/barcode-svg";
import type { LabelTemplate } from "../../../lib/types/label";
import { SHELF } from "../../support/label";

const ZEBRA: PrinterInput = {
  name: "Zebra",
  connection: "network",
  address: "192.168.1.40",
  language: "zpl",
  media: "label",
  dpi: 203,
  paper: { widthMm: 40, heightMm: 30, gapMm: 2 },
  codePage: null,
  direction: null,
  fallbackPrinterId: null,
  isDefault: false,
  status: "active",
};

const problems = (input: Partial<PrinterInput>): string[] =>
  printerProblems({ ...ZEBRA, ...input }).map((p) => `${p.field}:${p.code}`);

describe("printerProblems", () => {
  test("should check every field of a printer's settings", () => {
    expect(problems({})).toEqual([]);
    expect(problems({ name: " ", address: "a b" })).toEqual([
      "name:NAME_REQUIRED",
      "address:INVALID_ADDRESS",
    ]);
    expect(problems({ language: "page" })).toEqual([
      "language:LANGUAGE_NEEDS_DRIVER",
    ]);
    expect(problems({ connection: "driver", address: " " })).toEqual([
      "address:ADDRESS_REQUIRED",
      "language:LANGUAGE_NEEDS_NETWORK",
    ]);
    expect(problems({ media: "receipt" })).toEqual([
      "language:LANGUAGE_MEDIA_MISMATCH",
    ]);
    expect(problems({ language: "escpos" })).toEqual([
      "language:LANGUAGE_MEDIA_MISMATCH",
    ]);
    expect(problems({ language: "epl", dpi: 600 })).toEqual([
      "dpi:INVALID_DPI",
    ]);
    expect(problems({ dpi: 150 as 203 })).toEqual(["dpi:INVALID_DPI"]);
    expect(
      problems({ paper: { widthMm: 0.5, heightMm: 30, gapMm: 2 } })
    ).toEqual(["paper:INVALID_PAPER"]);
    expect(problems({ paper: { widthMm: 40, heightMm: 0, gapMm: 2 } })).toEqual(
      ["paper:INVALID_PAPER"]
    );
    expect(
      problems({ paper: { widthMm: 40, heightMm: 30, gapMm: Number.NaN } })
    ).toEqual(["paper:INVALID_PAPER"]);
    expect(
      problems({ paper: { widthMm: 2001, heightMm: 30, gapMm: 0 } })
    ).toEqual(["paper:INVALID_PAPER"]);
    expect(
      problems({
        language: "escpos",
        media: "receipt",
        paper: { widthMm: 80, heightMm: 0, gapMm: 0 },
      })
    ).toEqual([]);
    expect(problems({ codePage: "cp1252" as "pc857" })).toEqual([
      "codePage:INVALID_CODE_PAGE",
    ]);
    expect(problems({ id: 4, fallbackPrinterId: 4 })).toEqual([
      "fallbackPrinterId:FALLBACK_IS_ITSELF",
    ]);
    expect(problems({ id: null, fallbackPrinterId: 4 })).toEqual([]);
  });
});

describe("labelTargetOf and renderLabelPayload", () => {
  const printer = (input: Partial<Omit<PrinterInput, "id">>): Printer => ({
    ...ZEBRA,
    id: 1,
    createdAt: "2026-11-13T09:00:00.000Z",
    updatedAt: "2026-11-13T09:00:00.000Z",
    ...input,
  });

  test("should describe each printer language, a page printer with its stylesheet", () => {
    expect(labelTargetOf(printer({}))).toEqual({ language: "zpl", dpi: 203 });
    expect(labelTargetOf(printer({ language: "tspl", direction: 1 }))).toEqual({
      language: "tspl",
      dpi: 203,
      gapMm: 2,
      direction: 1,
    });
    expect(
      labelTargetOf(printer({ language: "epl", dpi: 600, codePage: "wpc1254" }))
    ).toEqual({
      language: "epl",
      dpi: 203,
      gapMm: 2,
      codePage: "wpc1254",
    });
    expect(labelTargetOf(printer({ language: "epl", dpi: 300 }))).toMatchObject(
      { dpi: 300 }
    );
    expect(labelTargetOf(printer({ language: "escpos" }))).toBeNull();
    expect(
      labelTargetOf(printer({ language: "page", dpi: 600 }), { css: "x" })
    ).toEqual({
      language: "page",
      css: "x",
      dpi: 600,
    });
    expect(() => labelTargetOf(printer({ language: "page" }))).toThrow(
      TypeError
    );
  });

  test("should render a page without snapping and refuse a language it does not know", () => {
    const payload = renderLabelPayload(SHELF, [{ data: {}, copies: 1 }], {
      language: "page",
      css: ".a{}",
    });
    expect(payload).toMatchObject({ kind: "html", widthMm: 40, heightMm: 30 });
    const epl = renderLabelPayload(SHELF, [{ data: {}, copies: 1 }], {
      language: "epl",
      dpi: 203,
    });
    expect(epl.kind === "raw" && epl.data instanceof Uint8Array).toBe(true);
    expect(() =>
      renderLabelPayload(SHELF, [], {
        language: "pdf",
      } as unknown as LabelTarget)
    ).toThrow(TypeError);
  });
});

describe("what the other suites leave", () => {
  test("should encode GS1-128 by name and draw a Data Matrix standalone", () => {
    expect(encodeLinear("gs1-128", "(10)A1").symbology).toBe("gs1-128");
    const svg = renderBarcodeSvg(encodeDataMatrix("A1"), {
      module: 3,
      quietZone: 2,
    });
    expect(svg).toContain('width="42" height="42"');
    expect(renderBarcodeSvg(encodeDataMatrix("A1"))).toContain(
      'width="24" height="24"'
    );
  });

  test("should lay Data Matrix items out with their warnings", () => {
    const template: LabelTemplate = {
      widthMm: 40,
      heightMm: 30,
      items: ["", "Ş", "A1"].map((value, index) => ({
        id: `d${index}`,
        type: "datamatrix" as const,
        x: 2,
        y: 2,
        width: index === 2 ? 1 : 20,
        height: index === 2 ? 1 : 20,
        value,
        gs1: false,
      })),
    };
    const { warnings, primitives } = layoutLabel(template, {}, { dpi: 203 });
    expect(warnings.map((w) => `${w.itemId}:${w.code}`)).toEqual([
      "d0:EMPTY_VALUE",
      "d1:INVALID_VALUE",
      "d2:CRAMPED",
    ]);
    expect(primitives).toHaveLength(1);
    const gs1 = layoutLabel(
      {
        ...template,
        items: [
          {
            ...template.items[2]!,
            width: 20,
            height: 20,
            value: "(10)A",
            gs1: true,
          } as LabelTemplate["items"][number],
        ],
      },
      {}
    );
    expect(gs1.warnings).toEqual([]);
  });

  test("should set the ribbon of a job on ZPL and TSPL", () => {
    expect(
      renderZpl(SHELF, [{ data: {}, copies: 1 }], {
        dpi: 203,
        method: "transfer",
      })
    ).toContain("^MTT");
    expect(
      renderZpl(SHELF, [{ data: {}, copies: 1 }], {
        dpi: 203,
        method: "direct",
      })
    ).toContain("^MTD");
    expect(renderTspl(SHELF, [], { dpi: 203, method: "transfer" })).toContain(
      "SET RIBBON ON"
    );
    expect(renderTspl(SHELF, [], { dpi: 203, method: "direct" })).toContain(
      "SET RIBBON OFF"
    );
    // The theme's 2 mm gap by default.
    expect(renderTspl(SHELF, [], { dpi: 203 })).toContain("GAP 2 mm,0 mm");
  });

  test("should write a foreign currency's code and never a negative zero", () => {
    expect(
      chequeFields(
        {
          amount: 100,
          currency: "EUR",
          date: "2026-11-14",
          place: "",
          payee: "",
        },
        { amountToWords: () => "yüz avro" }
      ).currency
    ).toBe("EUR");
    const moved = offsetTemplate(
      {
        widthMm: 10,
        heightMm: 10,
        items: [{ ...SHELF.items[0]!, x: 0, y: 0 }],
      },
      { xMm: -0.001, yMm: 0 }
    );
    expect(Object.is(moved.items[0]?.x, 0)).toBe(true);
  });
});
