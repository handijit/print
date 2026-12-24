import { describe, expect, test } from "vitest";

import * as electron from "../lib/electron";
import * as pure from "../lib/index";
import * as node from "../lib/node";
import * as sqlite from "../lib/sqlite";

const names = (module: object): string[] => Object.keys(module).sort();

describe("the public API", () => {
  test("sentinel: the pure entry should export exactly its documented names", () => {
    expect(names(pure)).toEqual([
      "AT_SIGHT",
      "BarcodeError",
      "CODE_PAGES",
      "EscPosBuilder",
      "LABEL_STOCKS",
      "MARK_INSET_MM",
      "MAX_NUMBERED_LABELS",
      "MAX_OFFSET_MM",
      "MM_PER_INCH",
      "POINT_IN_MM",
      "PrinterError",
      "RAW_PORT",
      "bindText",
      "calibratedOffsets",
      "calibrationTemplate",
      "chequeFields",
      "columnsFor",
      "compactWords",
      "dataMatrixSvgElements",
      "detectSymbology",
      "documentFontCss",
      "encodeCode128",
      "encodeCodePageText",
      "encodeDataMatrix",
      "encodeEan13",
      "encodeEan8",
      "encodeGs1128",
      "encodeGs1DataMatrix",
      "encodeItf14",
      "encodeLinear",
      "encodeQr",
      "escpos",
      "fieldsOf",
      "gs1CheckDigit",
      "gs1ElementString",
      "gs1HumanReadable",
      "gtin14FromGtin",
      "isValidGs1",
      "kurusFigures",
      "labelTargetOf",
      "layoutDataMatrix",
      "layoutLabel",
      "layoutLinear",
      "layoutOffsetsProblems",
      "layoutQr",
      "linearRects",
      "linearSvgElements",
      "measureText",
      "numberedLabelPages",
      "offsetTemplate",
      "parseGs1",
      "parseNetworkAddress",
      "printedLength",
      "printerProblems",
      "promissoryNoteFields",
      "promissoryNoteTemplate",
      "qrByteCapacity",
      "qrSvgElements",
      "readVariableMeasureEan13",
      "renderBarcodeSvg",
      "renderDrawerKick",
      "renderEpl",
      "renderFormPage",
      "renderLabelPayload",
      "renderLabelSvg",
      "renderLabelsHtml",
      "renderReceipt",
      "renderTspl",
      "renderZpl",
      "smsUri",
      "stockLabelTemplate",
      "templateFields",
      "tsplString",
      "variableMeasureEan13",
      "whatsAppChatUrl",
      "wrapLabelText",
      "wrapReceiptText",
      "zplFieldData",
    ]);
  });

  test("sentinel: the node entry should export exactly its documented names", () => {
    expect(names(node)).toEqual(["readDocumentCss", "sendRaw"]);
  });

  test("sentinel: the electron entry should export exactly its documented names", () => {
    expect(names(electron)).toEqual([
      "PRINT_WINDOW_OPTIONS",
      "htmlDataUrl",
      "listSystemPrinters",
      "loadHtmlRoll",
      "measureHtmlHeight",
      "printHtmlSilently",
      "printHtmlToPdf",
    ]);
  });

  test("sentinel: the sqlite entry should export exactly its documented names", () => {
    expect(names(sqlite)).toEqual([
      "PRINT_MODULE",
      "PRINT_SCHEMA_V1_SQL",
      "PRINT_SCHEMA_VERSION",
      "PRINT_TABLES",
      "PrintStoreError",
      "createPrintQueue",
      "createPrintStore",
      "migratePrintSchema",
      "printSchemaVersion",
    ]);
  });

  test("should have no default export in any entry", () => {
    for (const entry of [pure, node, electron, sqlite]) {
      expect(Object.hasOwn(entry, "default")).toBe(false);
    }
  });

  test("should work through the barrel: a label from template to ZPL", () => {
    const template = {
      widthMm: 40,
      heightMm: 30,
      items: [
        {
          id: "b",
          type: "barcode" as const,
          x: 2,
          y: 2,
          width: 36,
          height: 20,
          symbology: "auto" as const,
          value: "{code}",
          showText: true,
        },
      ],
    };
    expect(pure.templateFields(template)).toEqual(["code"]);
    const zpl = pure.renderZpl(
      template,
      [{ data: { code: "8690001000011" }, copies: 2 }],
      { dpi: 203 }
    );
    expect(zpl).toContain("^PQ2,0,1,Y");
  });
});
