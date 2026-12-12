import { describe, expect, test } from "vitest";

import {
  CODE_PAGES,
  encodeCodePageText,
  printedLength,
} from "../../../lib/shared/escpos/code-pages";
import { ascii, hex } from "../../support/bytes";

describe("CODE_PAGES", () => {
  test("should hold 128 characters for the upper half of each page", () => {
    for (const page of Object.values(CODE_PAGES)) {
      expect([...page.high]).toHaveLength(128);
    }
    expect(CODE_PAGES.pc857.epsonNumber).toBe(13);
    expect(CODE_PAGES.wpc1254.epsonNumber).toBe(48);
    expect(CODE_PAGES.pc437.epsonNumber).toBe(0);
  });

  test("should agree with the WHATWG windows-1254 decoder on every defined byte", () => {
    const decoder = new TextDecoder("windows-1254");
    [...CODE_PAGES.wpc1254.high].forEach((character, i) => {
      if (character === "\ufffd") return;
      expect(decoder.decode(Uint8Array.of(0x80 + i))).toBe(character);
    });
  });
});

describe("encodeCodePageText", () => {
  test("should encode Turkish letters in PC857, Windows-1254, and without marks in PC437", () => {
    expect(hex(encodeCodePageText("ÇĞİÖŞÜ çğıöşü", "pc857"))).toBe(
      "80 a6 98 99 9e 9a 20 87 a7 8d 94 9f 81"
    );
    expect(hex(encodeCodePageText("ÇĞİÖŞÜ çğıöşü", "wpc1254"))).toBe(
      "c7 d0 dd d6 de dc 20 e7 f0 fd f6 fe fc"
    );
    expect(hex(encodeCodePageText("ÇĞİÖŞÜ çğıöşü", "pc437"))).toBe(
      "80 47 49 99 53 9a 20 87 67 69 94 73 81"
    );
  });

  test("should write the lira as TL and typographic punctuation as ASCII", () => {
    expect(hex(encodeCodePageText("5₺", "pc857"))).toBe(ascii("5TL"));
    expect(hex(encodeCodePageText("€", "wpc1254"))).toBe("80");
    expect(hex(encodeCodePageText("€", "pc857"))).toBe(ascii("EUR"));
    expect(hex(encodeCodePageText("‘a’ “b” – … •", "pc857"))).toBe(
      ascii("'a' \"b\" - ... *")
    );
  });

  test("should drop control characters and mark the rest with ?", () => {
    expect(hex(encodeCodePageText("a\u001b@b\n\u007f", "pc857"))).toBe(
      ascii("a@b")
    );
    expect(hex(encodeCodePageText("漢", "pc857"))).toBe(ascii("?"));
    expect(hex(encodeCodePageText("😀", "pc857"))).toBe(ascii("?"));
    // A character named like an Object.prototype member is still just a character.
    expect(hex(encodeCodePageText("\u2028", "pc857"))).toBe(ascii("?"));
  });

  test("should compose a decomposed letter first", () => {
    // "ş" written as s + combining cedilla.
    expect(hex(encodeCodePageText("s\u0327", "pc857"))).toBe("9f");
  });

  test("should give the same bytes on every call (the reverse table is cached)", () => {
    expect(encodeCodePageText("ğ", "pc437")).toEqual(
      encodeCodePageText("ğ", "pc437")
    );
  });
});

describe("printedLength", () => {
  test("should count fallbacks by their printed width", () => {
    expect(printedLength("1,00 ₺", "pc857")).toBe(7);
    expect(printedLength("Şık", "pc857")).toBe(3);
  });
});
