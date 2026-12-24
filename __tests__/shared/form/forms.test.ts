import { describe, expect, test } from "vitest";

import {
  calibrationTemplate,
  MARK_INSET_MM,
} from "../../../lib/shared/form/calibration";
import { renderFormPage } from "../../../lib/shared/form/form-page";
import {
  AT_SIGHT,
  chequeFields,
  compactWords,
  kurusFigures,
  promissoryNoteFields,
  promissoryNoteTemplate,
} from "../../../lib/shared/form/instruments";
import type { PromissoryNoteInput } from "../../../lib/shared/form/instruments";
import {
  calibratedOffsets,
  layoutOffsetsProblems,
  MAX_OFFSET_MM,
  offsetTemplate,
} from "../../../lib/shared/form/offsets";
import type { LabelTemplate } from "../../../lib/types/label";

/** A cheque leaf: 170 × 80 mm, the amount and the payee. */
const LEAF: LabelTemplate = {
  widthMm: 170,
  heightMm: 80,
  items: [
    {
      id: "amount",
      type: "text",
      x: 120,
      y: 10,
      width: 45,
      height: 6,
      text: "{amount}",
      fontSize: 10,
      bold: true,
      align: "right",
      maxLines: 1,
    },
    {
      id: "payee",
      type: "text",
      x: 20,
      y: 30,
      width: 100,
      height: 6,
      text: "{payee}",
      fontSize: 10,
      bold: false,
      align: "left",
      maxLines: 1,
    },
  ],
};

// A stand-in for @handijitcom/tr's liraInWords, for TRY alone.
const words = (
  amount: number,
  currency: string,
  minorDigits: number
): string => {
  if (currency !== "TRY") throw new RangeError("TRY only");
  return amount === 1
    ? ""
    : `on iki bin üç yüz kırk beş lira ${minorDigits} kuruş`;
};

describe("offsets", () => {
  test("should move every item by the layout's shift and its own, to a hundredth", () => {
    const moved = offsetTemplate(LEAF, {
      xMm: 0.1,
      yMm: -0.2,
      items: { amount: { xMm: 0.2, yMm: 0.2 } },
    });
    expect(moved.items.map((item) => [item.id, item.x, item.y])).toEqual([
      ["amount", 120.3, 10],
      ["payee", 20.1, 29.8],
    ]);
    expect(offsetTemplate(LEAF, { xMm: -0.001, yMm: 0 }).items[1]?.x).toBe(20);
  });

  test("should say what is wrong with a calibration", () => {
    expect(layoutOffsetsProblems({ xMm: 1, yMm: 1 })).toEqual([]);
    expect(
      layoutOffsetsProblems(
        {
          xMm: Number.NaN,
          yMm: MAX_OFFSET_MM + 1,
          items: {
            amount: { xMm: "1" as unknown as number, yMm: 50 },
            stamp: { xMm: 0, yMm: 0 },
          },
        },
        LEAF
      )
    ).toEqual([
      { path: "xMm", code: "NOT_A_NUMBER" },
      { path: "yMm", code: "OUT_OF_RANGE" },
      { path: "items.amount.xMm", code: "NOT_A_NUMBER" },
      { path: "items.stamp", code: "UNKNOWN_ITEM" },
    ]);
    // An item's shift counts with the layout's.
    expect(
      layoutOffsetsProblems({
        xMm: 30,
        yMm: 0,
        items: { amount: { xMm: 30, yMm: 0 } },
      })
    ).toEqual([{ path: "items.amount.xMm", code: "OUT_OF_RANGE" }]);
    // `constructor` is no item of a calibration.
    expect(
      offsetTemplate(
        { ...LEAF, items: [{ ...LEAF.items[0]!, id: "constructor" }] },
        { xMm: 0, yMm: 0, items: {} }
      ).items[0]?.x
    ).toBe(120);
    expect(() => offsetTemplate(LEAF, { xMm: 99, yMm: 0 })).toThrow(RangeError);
  });

  test("should correct the layout or one item by what was measured", () => {
    const whole = calibratedOffsets(
      { xMm: 0.5, yMm: 0 },
      { expected: { xMm: 10, yMm: 10 }, measured: { xMm: 11.2, yMm: 9.7 } }
    );
    expect(whole).toEqual({ xMm: -0.7, yMm: 0.3 });
    const item = calibratedOffsets(whole, {
      expected: { xMm: 10, yMm: 10 },
      measured: { xMm: 10.4, yMm: 10 },
      itemId: "amount",
    });
    expect(item).toEqual({
      xMm: -0.7,
      yMm: 0.3,
      items: { amount: { xMm: -0.4, yMm: 0 } },
    });
    expect(
      calibratedOffsets(item, {
        expected: { xMm: 0, yMm: 0 },
        measured: { xMm: 0.1, yMm: 0 },
        itemId: "amount",
      }).items?.amount
    ).toEqual({ xMm: -0.5, yMm: 0 });
    expect(() =>
      calibratedOffsets(whole, {
        expected: { xMm: 0, yMm: 0 },
        measured: { xMm: 60, yMm: 0 },
      })
    ).toThrow(RangeError);
  });
});

describe("calibrationTemplate", () => {
  test("should frame each item and set two crosses moved by the calibration", () => {
    const page = calibrationTemplate(LEAF, { xMm: 1, yMm: 2 });
    expect(page.marks).toEqual([
      { xMm: MARK_INSET_MM, yMm: MARK_INSET_MM },
      { xMm: 170 - MARK_INSET_MM, yMm: 80 - MARK_INSET_MM },
    ]);
    const ids = page.template.items.map((item) => item.id);
    expect(ids).toEqual([
      "amount-frame",
      "amount",
      "payee-frame",
      "payee",
      "mark0-h",
      "mark0-v",
      "mark0-text",
      "mark1-h",
      "mark1-v",
      "mark1-text",
    ]);
    expect(page.template.items[0]).toMatchObject({
      x: 121,
      y: 12,
      type: "box",
    });
    expect(page.template.items[4]).toMatchObject({
      x: 10 + 1 - 3,
      type: "line",
    });
    expect(page.template.items[9]).toMatchObject({ x: 160 + 1 - 1 - 20 });
  });

  test("should set one cross on a small form and none of its own shift by default", () => {
    const small = calibrationTemplate({ widthMm: 30, heightMm: 30, items: [] });
    expect(small.marks).toHaveLength(1);
    expect(small.template.items).toHaveLength(3);
    expect(
      calibrationTemplate({ widthMm: 50, heightMm: 30, items: [] }).marks
    ).toHaveLength(1);
  });
});

describe("cheques and notes", () => {
  test("should write figures, words and dates the way cheques are written", () => {
    expect(kurusFigures(1234567)).toBe("12.345,67");
    expect(kurusFigures(-5)).toBe("-0,05");
    expect(kurusFigures(3750, 0)).toBe("3.750");
    expect(kurusFigures(3750, 3)).toBe("3,750");
    expect(() => kurusFigures(1.5)).toThrow(RangeError);
    expect(() => kurusFigures(1, 4)).toThrow(RangeError);
    expect(compactWords(" on  iki bin ışık ")).toBe("OnİkiBinIşık");
    expect(
      chequeFields(
        {
          amount: 1234567,
          currency: "TRY",
          date: "2026-11-14",
          place: " Pendik ",
          payee: " Ayşe ",
        },
        { amountToWords: words }
      )
    ).toEqual({
      amount: "#12.345,67#",
      amountInWords: "#OnİkiBinÜçYüzKırkBeşLira2Kuruş#",
      currency: "TL",
      date: "14.11.2026",
      place: "Pendik",
      payee: "Ayşe",
    });
    expect(
      chequeFields(
        {
          amount: 100,
          currency: "TRY",
          date: "2026-11-14",
          place: "",
          payee: "",
        },
        { amountToWords: words, guard: "*", minorDigits: 0 }
      ).amount
    ).toBe("*100*");
  });

  test("should refuse amounts, digits, days and empty words that cannot be", () => {
    const cheque = {
      amount: 100,
      currency: "TRY",
      date: "2026-11-14",
      place: "",
      payee: "",
    };
    const options = { amountToWords: words };
    expect(() => chequeFields({ ...cheque, amount: 0 }, options)).toThrow(
      RangeError
    );
    expect(() => chequeFields({ ...cheque, amount: 1.5 }, options)).toThrow(
      RangeError
    );
    expect(() => chequeFields({ ...cheque, amount: 1 }, options)).toThrow(
      /no words/
    );
    expect(() =>
      chequeFields(cheque, { ...options, minorDigits: 2.5 })
    ).toThrow(RangeError);
    expect(() =>
      chequeFields({ ...cheque, date: "2026-02-30" }, options)
    ).toThrow(RangeError);
    expect(() =>
      chequeFields({ ...cheque, date: "14.11.2026" }, options)
    ).toThrow(RangeError);
    expect(() => chequeFields({ ...cheque, currency: "EUR" }, options)).toThrow(
      "TRY only"
    );
  });

  const NOTE: PromissoryNoteInput = {
    amount: 500000,
    currency: "TRY",
    issueDate: "2026-11-14",
    issuePlace: "İstanbul",
    dueDate: "2027-01-31",
    paymentPlace: "İstanbul",
    payee: "Örnek Ltd.",
    debtor: { name: " Ali Veli ", address: " Pendik ", taxId: " 12345678901 " },
  };

  test("should write a note's fields, at sight without a due day", () => {
    expect(promissoryNoteFields(NOTE, { amountToWords: words })).toMatchObject({
      amount: "#5.000,00#",
      issueDate: "14.11.2026",
      dueDate: "31.01.2027",
      debtorName: "Ali Veli",
      debtorAddress: "Pendik",
      debtorTaxId: "12345678901",
      guarantorName: "",
      guarantorAddress: "",
      guarantorTaxId: "",
      serial: "",
      valueReceived: "nakden",
    });
    expect(
      promissoryNoteFields(
        {
          ...NOTE,
          dueDate: null,
          debtor: { name: "Ali" },
          guarantor: { name: " Can ", address: " Kadıköy ", taxId: "1" },
          serial: " 7 ",
          valueReceived: " malen ",
        },
        { amountToWords: words }
      )
    ).toMatchObject({
      dueDate: AT_SIGHT,
      debtorAddress: "",
      debtorTaxId: "",
      guarantorName: "Can",
      guarantorAddress: "Kadıköy",
      serial: "7",
      valueReceived: "malen",
    });
    expect(
      promissoryNoteFields(
        { ...NOTE, guarantor: { name: "Can" }, valueReceived: " " },
        { amountToWords: words }
      )
    ).toMatchObject({
      guarantorAddress: "",
      guarantorTaxId: "",
      valueReceived: "nakden",
    });
  });

  test("should refuse a note the law would not hold", () => {
    const options = { amountToWords: words };
    expect(() =>
      promissoryNoteFields({ ...NOTE, dueDate: "2026-11-13" }, options)
    ).toThrow(/dueDate/);
    expect(() =>
      promissoryNoteFields({ ...NOTE, dueDate: "2026-13-01" }, options)
    ).toThrow(RangeError);
    for (const change of [
      { payee: " " },
      { paymentPlace: "" },
      { issuePlace: "" },
      { debtor: { name: "" } },
    ]) {
      expect(() =>
        promissoryNoteFields({ ...NOTE, ...change }, options)
      ).toThrow(/required/);
    }
  });

  test("should lay a whole note out on A5 landscape without a cut value", () => {
    const template = promissoryNoteTemplate();
    expect([template.widthMm, template.heightMm]).toEqual([210, 148]);
    const page = renderFormPage(
      template,
      promissoryNoteFields(NOTE, { amountToWords: words }),
      { css: "" }
    );
    expect(page.warnings).toEqual([]);
    expect(page.html).toContain('<body class="hd-doc hd-doc--a5">');
  });
});

describe("renderFormPage", () => {
  test("should print the form at its size, moved by the calibration and snapped to dots", () => {
    const page = renderFormPage(
      LEAF,
      { amount: "#1,00#", payee: "Ayşe" },
      {
        css: ".x{}",
        offsets: { xMm: 1, yMm: 0 },
        dpi: 203,
      }
    );
    expect([page.widthMm, page.heightMm]).toEqual([170, 80]);
    expect(page.html).toContain(
      "<style>.x{}@page{size:170mm 80mm;margin:0;}@media screen{"
    );
    expect(page.warnings).toEqual([]);
  });

  test("should place the form on a larger sheet, or refuse one it does not fit", () => {
    const sheet = { widthMm: 210, heightMm: 297, xMm: 20, yMm: 10 };
    const page = renderFormPage(
      LEAF,
      { amount: "x", payee: "y" },
      { css: "", sheet }
    );
    expect([page.widthMm, page.heightMm]).toEqual([210, 297]);
    expect(page.html).toContain('<body class="hd-doc hd-doc--a4">');
    for (const wrong of [
      { ...sheet, xMm: 50 },
      { ...sheet, yMm: 220 },
      { ...sheet, xMm: -1 },
      { ...sheet, yMm: -1 },
      { ...sheet, widthMm: Number.NaN },
    ]) {
      expect(() => renderFormPage(LEAF, {}, { css: "", sheet: wrong })).toThrow(
        RangeError
      );
    }
  });

  test("should warn when the calibration pushes an item off the form", () => {
    const page = renderFormPage(
      LEAF,
      { amount: "1", payee: "2" },
      {
        css: "",
        offsets: { xMm: 10, yMm: 0 },
      }
    );
    expect(page.warnings).toContainEqual({
      itemId: "amount",
      code: "OUT_OF_BOUNDS",
      detail: "",
    });
  });
});
