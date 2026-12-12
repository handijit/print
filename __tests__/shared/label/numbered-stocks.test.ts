import { PAPERS } from "@handijitcom/document-theme";
import { describe, expect, test } from "vitest";

import { layoutLabel } from "../../../lib/shared/label/layout-label";
import {
  MAX_NUMBERED_LABELS,
  numberedLabelPages,
} from "../../../lib/shared/label/numbered";
import {
  LABEL_STOCKS,
  stockLabelTemplate,
} from "../../../lib/shared/label/stocks";
import type { LabelPaperName } from "../../../lib/shared/label/stocks";
import { renderZpl } from "../../../lib/shared/label/zpl";

describe("numberedLabelPages", () => {
  test("should number a set after a prefix, padded, beside the shared data", () => {
    expect(
      numberedLabelPages({
        count: 3,
        start: 9,
        digits: 3,
        prefix: "H-",
        data: { order: "S-12" },
        copies: 2,
      })
    ).toEqual([
      { data: { order: "S-12", no: "H-009" }, copies: 2 },
      { data: { order: "S-12", no: "H-010" }, copies: 2 },
      { data: { order: "S-12", no: "H-011" }, copies: 2 },
    ]);
    expect(numberedLabelPages({ count: 1, start: 0, field: "parca" })).toEqual([
      { data: { parca: "0" }, copies: 1 },
    ]);
  });

  test("should refuse counts, starts, digits and copies out of range", () => {
    const bad = [
      { count: 0, start: 1 },
      { count: MAX_NUMBERED_LABELS + 1, start: 1 },
      { count: 1.5, start: 1 },
      { count: 1, start: -1 },
      { count: 2, start: Number.MAX_SAFE_INTEGER },
      { count: 1, start: 1, digits: 17 },
      { count: 1, start: 1, copies: 0 },
    ];
    for (const options of bad) {
      expect(() => numberedLabelPages(options)).toThrow(RangeError);
    }
  });
});

describe("stockLabelTemplate", () => {
  const SIZES: LabelPaperName[] = [
    "label-40x30",
    "label-60x40",
    "label-100x50",
  ];

  test("should draw the theme's label sizes inside the theme's margins", () => {
    for (const paper of SIZES) {
      const { widthMm, heightMm, marginsMm } = PAPERS[paper];
      for (const stock of LABEL_STOCKS) {
        for (const secondQr of [false, true]) {
          const template = stockLabelTemplate(paper, stock.id, { secondQr });
          expect([template.widthMm, template.heightMm]).toEqual([
            widthMm,
            heightMm,
          ]);
          for (const item of template.items) {
            expect(item.x).toBeGreaterThanOrEqual(marginsMm.left);
            expect(item.y).toBeGreaterThanOrEqual(marginsMm.top);
            expect(item.x + item.width).toBeLessThanOrEqual(
              widthMm - marginsMm.right + 1e-9
            );
            expect(item.y + item.height).toBeLessThanOrEqual(
              heightMm - marginsMm.bottom + 1e-9
            );
          }
          const qr = template.items.filter((item) => item.type === "qr");
          expect(qr).toHaveLength(secondQr ? 2 : 1);
          for (const item of qr)
            expect(item).toMatchObject({ ecc: stock.qrEcc });
          const { warnings } = layoutLabel(template, {
            title: "Kombi bakımı",
            qr: "https://example.com/s/1",
            link: "https://wa.me/905321234567",
            note: "Yıllık bakım",
            code: "S-0001",
          });
          expect(warnings).toEqual([]);
        }
      }
    }
    // The stocks print as they say: ribbon stocks through a ribbon.
    const outdoor = LABEL_STOCKS.find((stock) => stock.id === "outdoor");
    expect(
      renderZpl(stockLabelTemplate("label-60x40", "outdoor"), [], {
        dpi: 203,
        method: outdoor?.method,
      })
    ).toBe("");
    expect(LABEL_STOCKS.map((stock) => stock.method)).toEqual([
      "direct",
      "transfer",
      "transfer",
    ]);
  });

  test("should keep 0.3.2's 40 × 30 mm layout", () => {
    expect(stockLabelTemplate("label-40x30", "paper").items).toEqual([
      expect.objectContaining({
        id: "title",
        x: 2,
        y: 2,
        width: 36,
        height: 5,
      }),
      expect.objectContaining({
        id: "qr",
        x: 2,
        y: 8,
        width: 15,
        height: 15,
        ecc: "M",
      }),
      expect.objectContaining({
        id: "note",
        x: 18,
        y: 8,
        width: 20,
        height: 15,
        maxLines: 4,
      }),
      expect.objectContaining({
        id: "code",
        x: 2,
        y: 24,
        width: 36,
        height: 4,
      }),
    ]);
  });

  test("should refuse a size or a stock it does not know", () => {
    expect(() =>
      stockLabelTemplate("label-35x70" as LabelPaperName, "paper")
    ).toThrow(RangeError);
    expect(() =>
      stockLabelTemplate(40 as unknown as LabelPaperName, "paper")
    ).toThrow(RangeError);
    expect(() => stockLabelTemplate("label-40x30", "metal" as "paper")).toThrow(
      RangeError
    );
  });
});
