import { createServer } from "node:net";
import type { AddressInfo } from "node:net";

import { describe, expect, test } from "vitest";

import {
  encodeQr,
  renderBarcodeSvg,
  renderReceipt,
  renderZpl,
} from "../lib/index";
import type { LabelTemplate } from "../lib/index";
import { sendRaw } from "../lib/node";

// The README's examples, as written there, against a raw-port printer on this machine.

const printerOnThisMachine = async (): Promise<{
  port: number;
  received: Promise<Buffer>;
}> => {
  let deliver: (data: Buffer) => void = () => undefined;
  const received = new Promise<Buffer>((resolve) => {
    deliver = resolve;
  });
  const server = createServer((socket) => {
    const chunks: Buffer[] = [];
    socket.on("data", (chunk: Buffer) => chunks.push(chunk));
    socket.on("end", () => {
      deliver(Buffer.concat(chunks));
      server.close();
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return { port: (server.address() as AddressInfo).port, received };
};

describe("README", () => {
  test("quick start: a shelf label to a Zebra printer", async () => {
    const shelf: LabelTemplate = {
      widthMm: 40,
      heightMm: 30,
      items: [
        {
          id: "name",
          type: "text",
          x: 2,
          y: 2,
          width: 36,
          height: 8,
          text: "{name}",
          fontSize: 10,
          bold: true,
          align: "left",
          maxLines: 2,
        },
        {
          id: "ean",
          type: "barcode",
          x: 2,
          y: 11,
          width: 36,
          height: 14,
          symbology: "auto",
          value: "{barcode}",
          showText: true,
        },
        {
          id: "price",
          type: "text",
          x: 2,
          y: 26,
          width: 36,
          height: 4,
          text: "{price}",
          fontSize: 8,
          bold: true,
          align: "right",
          maxLines: 1,
        },
      ],
    };
    const zpl = renderZpl(
      shelf,
      [
        {
          data: {
            name: "Kurşun kalem HB",
            barcode: "8690001000011",
            price: "12,50 ₺",
          },
          copies: 2,
        },
      ],
      { dpi: 203 }
    );
    const printer = await printerOnThisMachine();
    await sendRaw({ host: "127.0.0.1", port: printer.port, data: zpl });
    const text = (await printer.received).toString("utf8");
    expect(text).toBe(zpl);
    expect(text).toContain("^FDKurşun kalem HB^FS");
    expect(text).toContain("^PQ2,0,1,Y");
  });

  test("a QR code as SVG", () => {
    const svg = renderBarcodeSvg(encodeQr("https://www.handijit.com"), {
      module: 4,
    });
    expect(svg).toContain('width="132"');
  });

  test("guide: a receipt", async () => {
    const bytes = renderReceipt(
      {
        blocks: [
          {
            type: "text",
            text: "HAN DİJİT",
            align: "center",
            bold: true,
            size: "large",
          },
          { type: "rule", char: "=" },
          { type: "pair", left: "Kurşun kalem × 2", right: "25,00 ₺" },
          { type: "pair", left: "TOPLAM", right: "25,00 ₺", bold: true },
          { type: "qr", data: "https://www.handijit.com/f/0001" },
        ],
        openDrawer: true,
      },
      { paperWidth: 80, codePage: "pc857", cut: "partial" }
    );
    const printer = await printerOnThisMachine();
    await sendRaw({ host: "127.0.0.1", port: printer.port, data: bytes });
    expect([...(await printer.received)]).toEqual([...bytes]);
    expect(new TextDecoder("latin1").decode(bytes)).toContain(
      `Kur\u0178un kalem \u00e8 2${" ".repeat(24)}25,00 TL`
    );
  });
});
