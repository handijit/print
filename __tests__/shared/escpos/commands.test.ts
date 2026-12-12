import { describe, expect, test } from "vitest";

import { escpos } from "../../../lib/shared/escpos/commands";
import { ascii, hex } from "../../support/bytes";

describe("escpos", () => {
  test("should build each command with its documented bytes", () => {
    expect(hex(escpos.initialize())).toBe("1b 40");
    expect(hex(escpos.codeTable(13))).toBe("1b 74 0d");
    expect(hex(escpos.bold(true))).toBe("1b 45 01");
    expect(hex(escpos.bold(false))).toBe("1b 45 00");
    expect(hex(escpos.align("left"))).toBe("1b 61 00");
    expect(hex(escpos.align("center"))).toBe("1b 61 01");
    expect(hex(escpos.align("right"))).toBe("1b 61 02");
    expect(hex(escpos.size("normal"))).toBe("1d 21 00");
    expect(hex(escpos.size("large"))).toBe("1d 21 11");
    expect(hex(escpos.size("tall"))).toBe("1d 21 01");
    expect(hex(escpos.size("wide"))).toBe("1d 21 10");
    expect(hex(escpos.lineFeed())).toBe("0a");
    expect(hex(escpos.feed(3))).toBe("1b 64 03");
    expect(hex(escpos.cut("full"))).toBe("1d 56 41 00");
    expect(hex(escpos.cut("partial", 20))).toBe("1d 56 42 14");
    expect(hex(escpos.drawerKick())).toBe("1b 70 00 32 64");
    expect(hex(escpos.drawerKick(5, 50, 50))).toBe("1b 70 01 19 19");
    expect(hex(escpos.barcodeHeight(80))).toBe("1d 68 50");
    expect(hex(escpos.barcodeWidth(3))).toBe("1d 77 03");
    expect(hex(escpos.barcodeText("below"))).toBe("1d 48 02");
    expect(hex(escpos.barcodeText("none"))).toBe("1d 48 00");
  });

  test("should clamp numbers to each command's range", () => {
    expect(hex(escpos.codeTable(300))).toBe("1b 74 ff");
    expect(hex(escpos.feed(-1))).toBe("1b 64 00");
    expect(hex(escpos.barcodeWidth(9))).toBe("1d 77 06");
    expect(hex(escpos.barcodeWidth(1))).toBe("1d 77 02");
    expect(hex(escpos.barcodeHeight(0))).toBe("1d 68 01");
    expect(hex(escpos.drawerKick(2, 1000, 0))).toBe("1b 70 00 ff 01");
  });

  test("should encode EAN-13 and CODE128 bar codes", () => {
    expect(hex(escpos.ean13("869000000001"))).toBe(
      `1d 6b 43 0c ${ascii("869000000001")}`
    );
    expect(hex(escpos.code128("A1"))).toBe("1d 6b 49 04 7b 42 41 31");
    expect(() => escpos.ean13("12ab")).toThrow(RangeError);
    expect(() => escpos.code128("Ş")).toThrow(RangeError);
    expect(() => escpos.code128("")).toThrow(RangeError);
    expect(() => escpos.code128("x".repeat(254))).toThrow(RangeError);
  });

  test("should encode a QR code: model 2, size, error correction, data, print", () => {
    expect(hex(escpos.qr("AB", 4, "M"))).toBe(
      [
        "1d 28 6b 04 00 31 41 32 00",
        "1d 28 6b 03 00 31 43 04",
        "1d 28 6b 03 00 31 45 31",
        "1d 28 6b 05 00 31 50 30 41 42",
        "1d 28 6b 03 00 31 51 30",
      ].join(" ")
    );
    expect(hex(escpos.qr("AB").slice(9, 17))).toBe("1d 28 6b 03 00 31 43 06");
    const long = escpos.qr("x".repeat(300), 20, "H");
    // 303 stored bytes: pL 0x2f, pH 0x01; the module size is held to 16.
    expect(hex(long.slice(9, 17))).toBe("1d 28 6b 03 00 31 43 10");
    expect(hex(long.slice(17, 25))).toBe("1d 28 6b 03 00 31 45 33");
    expect(hex(long.slice(25, 33))).toBe("1d 28 6b 2f 01 31 50 30");
    expect(hex(escpos.qr("A", 1, "L").slice(17, 25))).toBe(
      "1d 28 6b 03 00 31 45 30"
    );
    expect(hex(escpos.qr("A", 1, "Q").slice(17, 25))).toBe(
      "1d 28 6b 03 00 31 45 32"
    );
  });

  test("should refuse an empty QR code and one over 7089 bytes", () => {
    expect(() => escpos.qr("")).toThrow(RangeError);
    expect(() => escpos.qr("x".repeat(7090))).toThrow(RangeError);
    expect(escpos.qr("x".repeat(7089))).toHaveLength(7089 + 41);
  });
});
