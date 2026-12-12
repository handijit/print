import type { Socket } from "node:net";

import { describe, expect, expectTypeOf, test } from "vitest";

import type { SystemPrinter } from "../lib/electron";
import { listSystemPrinters } from "../lib/electron";
import type {
  Barcode,
  BarcodeError,
  BarcodeErrorCode,
  DataMatrixCode,
  LabelItem,
  LabelTemplate,
  LinearBarcode,
  PrinterError,
  PrinterErrorCode,
  QrCode,
  ReceiptBlock,
} from "../lib/index";
import {
  encodeLinear,
  encodeQr,
  layoutLabel,
  parseNetworkAddress,
  renderBarcodeSvg,
  renderZpl,
} from "../lib/index";
import type { RawSocket, SendRawOptions } from "../lib/node";
import { sendRaw } from "../lib/node";

describe("type surface", () => {
  test("should tell the symbols apart by their symbology", () => {
    const code = encodeQr("A") as Barcode;
    if (code.symbology === "qr") expectTypeOf(code).toEqualTypeOf<QrCode>();
    else if (code.symbology === "datamatrix")
      expectTypeOf(code).toEqualTypeOf<DataMatrixCode>();
    else expectTypeOf(code).toEqualTypeOf<LinearBarcode>();
    expectTypeOf(encodeLinear("auto", "1")).toEqualTypeOf<LinearBarcode>();
    expect(renderBarcodeSvg(code).startsWith("<svg")).toBe(true);
  });

  test("should narrow label items and primitives by kind", () => {
    const item = { type: "qr" } as LabelItem;
    if (item.type === "qr")
      expectTypeOf(item.ecc).toEqualTypeOf<"L" | "M" | "Q" | "H">();
    const { primitives } = layoutLabel(
      { widthMm: 1, heightMm: 1, items: [] },
      {}
    );
    const first = primitives[0];
    if (first?.kind === "matrix") {
      expectTypeOf(first.cells).toEqualTypeOf<
        readonly (readonly boolean[])[]
      >();
    }
    expect(primitives).toEqual([]);
  });

  test("should carry error codes as literal unions", () => {
    expectTypeOf<BarcodeError["code"]>().toEqualTypeOf<BarcodeErrorCode>();
    expectTypeOf<PrinterError["code"]>().toEqualTypeOf<PrinterErrorCode>();
    expectTypeOf(parseNetworkAddress("x")).toEqualTypeOf<{
      host: string;
      port: number;
    } | null>();
  });

  test("should refuse what the contract does not allow", () => {
    const template: LabelTemplate = { widthMm: 10, heightMm: 10, items: [] };
    // @ts-expect-error 150 dpi is not a thermal resolution the renderers take
    expect(renderZpl(template, [], { dpi: 150 })).toBe("");
    // @ts-expect-error a receipt block needs a known type
    const block: ReceiptBlock = { type: "image" };
    expect(block.type).toBe("image");
    // @ts-expect-error sendRaw needs data
    const options: SendRawOptions = { host: "h" };
    expect(options.host).toBe("h");
  });

  test("should take node:net sockets as they are", () => {
    expectTypeOf(sendRaw).parameter(0).toEqualTypeOf<SendRawOptions>();
    expectTypeOf<Socket>().toExtend<RawSocket>();
    expectTypeOf(listSystemPrinters).returns.resolves.toEqualTypeOf<
      SystemPrinter[]
    >();
  });
});
