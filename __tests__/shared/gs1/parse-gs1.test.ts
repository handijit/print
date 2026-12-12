import { describe, expect, test } from "vitest";

import { gs1Ai, gs1AiAt, gs1AiTable } from "../../../lib/shared/gs1/ai-table";
import { gs1Year, readGs1Date } from "../../../lib/shared/gs1/gs1-date";
import { parseGs1 } from "../../../lib/shared/gs1/parse-gs1";

const GS = "\x1D";
const TODAY = { today: "2026-11-13" };

const data = (text: string, options = {}) => {
  const result = parseGs1(text, { ...TODAY, ...options });
  if (!result.ok) throw new Error(JSON.stringify(result.error));
  return result.data;
};
const error = (text: string, options = {}) => {
  const result = parseGs1(text, { ...TODAY, ...options });
  if (result.ok) throw new Error("parsed");
  return result.error;
};

describe("the application identifier table", () => {
  test("should know the identifiers the pilots read, with GS1's lengths", () => {
    expect(gs1Ai("01")).toMatchObject({
      min: 14,
      max: 14,
      predefined: true,
      check: true,
    });
    expect(gs1Ai("10")).toMatchObject({
      charset: "X",
      min: 1,
      max: 20,
      predefined: false,
    });
    expect(gs1Ai("17")).toMatchObject({ date: true, predefined: true });
    expect(gs1Ai("21")).toMatchObject({ max: 20, predefined: false });
    expect(gs1Ai("37")).toMatchObject({
      charset: "N",
      max: 8,
      predefined: false,
    });
    expect(gs1Ai("3103")).toMatchObject({
      decimals: 3,
      title: "NET WEIGHT (kg)",
    });
    expect(gs1Ai("3306")).toBeUndefined();
    expect(gs1Ai("99")).toMatchObject({ max: 90, title: "INTERNAL" });
    expect(gs1Ai("422")).toMatchObject({ predefined: false, min: 3, max: 3 });
    expect(gs1Ai("8008")).toBeUndefined();
  });

  test("should build the table once and find the identifier at a position", () => {
    expect(gs1AiTable()).toBe(gs1AiTable());
    expect(gs1AiAt("xx3103001250", 2)?.ai).toBe("3103");
    expect(gs1AiAt("400ABC", 0)?.ai).toBe("400");
    expect(gs1AiAt("8008", 0)).toBeUndefined();
  });
});

describe("GS1 dates", () => {
  test("should read the century by GS1's rule", () => {
    expect(gs1Year(26, 2026)).toBe(2026);
    expect(gs1Year(76, 2026)).toBe(2076);
    expect(gs1Year(77, 2026)).toBe(1977);
    expect(gs1Year(1, 2098)).toBe(2101);
    expect(gs1Year(48, 2098)).toBe(2148);
    expect(gs1Year(49, 2098)).toBe(2049);
  });

  test("should read day 00 as the month's last day and refuse what is no day", () => {
    expect(readGs1Date("270200", 2026)).toEqual({
      date: "2027-02-28",
      endOfMonth: true,
    });
    expect(readGs1Date("280200", 2026)).toEqual({
      date: "2028-02-29",
      endOfMonth: true,
    });
    expect(readGs1Date("260131", 2026)).toEqual({
      date: "2026-01-31",
      endOfMonth: false,
    });
    expect(readGs1Date("261301", 2026)).toBeNull();
    expect(readGs1Date("260001", 2026)).toBeNull();
    expect(readGs1Date("270229", 2026)).toBeNull();
    expect(readGs1Date("27022", 2026)).toBeNull();
  });
});

describe("parseGs1", () => {
  test("should read the SKT acceptance code K5 in its bracketed form", () => {
    expect(data("(01)08690001000011(10)L24A(11)260101(17)270101")).toEqual({
      form: "bracketed",
      elements: [
        { ai: "01", title: "GTIN", value: "08690001000011" },
        { ai: "10", title: "BATCH/LOT", value: "L24A" },
        {
          ai: "11",
          title: "PROD DATE",
          value: "260101",
          date: "2026-01-01",
          endOfMonth: false,
        },
        {
          ai: "17",
          title: "USE BY or EXPIRY",
          value: "270101",
          date: "2027-01-01",
          endOfMonth: false,
        },
      ],
      gtin: "08690001000011",
      lot: "L24A",
      productionDate: "2026-01-01",
      expiry: "2027-01-01",
    });
  });

  test("should read what a scanner sends: identifier, GS after a variable field", () => {
    const read = data(
      `]C10108690001000011` +
        `10L24A${GS}` +
        `15270100` +
        `3103001250` +
        `21SN-1`
    );
    expect(read).toMatchObject({
      form: "symbol",
      gtin: "08690001000011",
      lot: "L24A",
      bestBefore: "2027-01-31",
      netWeightKg: { units: 1250, decimals: 3 },
      serial: "SN-1",
    });
    expect(read.elements[2]).toMatchObject({ ai: "15", endOfMonth: true });
    for (const prefix of ["]d2", "]Q3", "]e0", "]J1", GS]) {
      expect(data(`${prefix}0108690001000011`).gtin).toBe("08690001000011");
    }
  });

  test("should name every common element", () => {
    const read = data(
      `00386900010000000012` +
        `0208690001000011` +
        `13261010` +
        `16261020` +
        `3302012345` +
        `30${"12"}${GS}` +
        `37${"24"}${GS}` +
        `400PO-7${GS}` +
        `91XYZ`
    );
    expect(read).toMatchObject({
      sscc: "386900010000000012",
      content: "08690001000011",
      packDate: "2026-10-10",
      sellBy: "2026-10-20",
      grossWeightKg: { units: 12345, decimals: 2 },
      variableCount: 12,
      count: 24,
      form: "bare",
    });
    expect(read.elements.map((element) => element.ai)).toEqual([
      "00",
      "02",
      "13",
      "16",
      "3302",
      "30",
      "37",
      "400",
      "91",
    ]);
  });

  test("should read the Barkodlu case label: 01 and 37, as scanned in the field", () => {
    expect(data(`]C1010869000100001137${"12"}`)).toMatchObject({
      gtin: "08690001000011",
      count: 12,
    });
  });

  test("should skip a separator after a predefined-length element and a trailing line end", () => {
    expect(data(`0108690001000011${GS}10L1\r\n`).lot).toBe("L1");
  });

  test("should take other separators when the scanner is set up so", () => {
    expect(
      data("0108690001000011|10L1|21S9", { separators: "\x1D|" })
    ).toMatchObject({
      lot: "L1",
      serial: "S9",
    });
  });

  test("should drop a repeated element with the same value and refuse a different one", () => {
    expect(data(`10L1${GS}10L1`).elements).toHaveLength(1);
    expect(error(`10L1${GS}10L2`)).toEqual({
      code: "DUPLICATE_AI",
      ai: "10",
      position: 7,
    });
  });

  test("should accept spaces around bracketed fields", () => {
    expect(data(" (01) 08690001000011 (10) L24A ")).toMatchObject({
      gtin: "08690001000011",
      lot: "L24A",
    });
  });

  test("should say why a code is not GS1 data", () => {
    expect(error("")).toEqual({ code: "EMPTY", ai: null, position: 0 });
    expect(error(" \r\n")).toMatchObject({ code: "EMPTY" });
    expect(error("]E08690001000011")).toMatchObject({ code: "NOT_GS1" });
    expect(error("8690001000011")).toMatchObject({ code: "NOT_GS1" });
    expect(error("10ABC", { bare: false })).toMatchObject({ code: "NOT_GS1" });
    expect(error("(86)123")).toMatchObject({ code: "UNKNOWN_AI", position: 0 });
    expect(error("x(01)08690001000011")).toMatchObject({ code: "NOT_GS1" });
    expect(error(`]C10108690001000011${"8008"}123`)).toEqual({
      code: "UNKNOWN_AI",
      ai: null,
      position: 16,
    });
    expect(error("]C1010869")).toEqual({
      code: "INVALID_LENGTH",
      ai: "01",
      position: 2,
    });
    expect(error("0108690001000012")).toMatchObject({
      code: "INVALID_CHECK_DIGIT",
      ai: "01",
    });
    expect(error("(17)271301")).toMatchObject({
      code: "INVALID_DATE",
      ai: "17",
    });
    expect(error("10ÇAY")).toMatchObject({
      code: "INVALID_CHARACTERS",
      ai: "10",
    });
    expect(error(`10${"A".repeat(21)}`)).toMatchObject({
      code: "INVALID_LENGTH",
      ai: "10",
    });
    expect(error("(10)L 1")).toMatchObject({
      code: "INVALID_CHARACTERS",
      position: 4,
    });
    expect(error("(10)")).toMatchObject({ code: "INVALID_LENGTH" });
  });

  test("should read a date in the window of the day given, and of today without one", () => {
    expect(data("17000229", { today: "2026-01-01" }).expiry).toBe("2000-02-29");
    expect(error("17000229", { today: "2080-01-01" })).toMatchObject({
      code: "INVALID_DATE",
    });
    expect(data("17991231", { today: "not a day" }).expiry).toMatch(
      /^(1999|2099)-12-31$/
    );
    const year = new Date().getUTCFullYear() % 100;
    const yy = String(year).padStart(2, "0");
    expect(parseGs1(`17${yy}0101`)).toMatchObject({ ok: true });
  });
});
