/// <reference lib="dom" />
import { describe, expect, test } from "vitest";

import { encodeEan13 } from "../../../lib/shared/barcode/ean";
import { encodeQr } from "../../../lib/shared/barcode/qr";
import {
  renderLabelSvg,
  renderLabelsHtml,
} from "../../../lib/shared/label/label-svg";
import { renderBarcodeSvg } from "../../../lib/shared/render/barcode-svg";
import { DATA, SHELF } from "../../support/label";

// The pure entry runs in a page too: the documents it writes parse there as they are.
const parseErrors = (markup: string, type: DOMParserSupportedType): number =>
  new DOMParser()
    .parseFromString(markup, type)
    .getElementsByTagName("parsererror").length;

describe("SVG and HTML in a browser", () => {
  test("should parse as well-formed XML, whatever the product name holds", () => {
    const { svg } = renderLabelSvg(SHELF, {
      ...DATA,
      "product.name": "A<b>&\"c\" 'd' \u0001\u0008\u000b\u001f e\tf",
    });
    expect(parseErrors(svg, "image/svg+xml")).toBe(0);
    const root = new DOMParser().parseFromString(
      svg,
      "image/svg+xml"
    ).documentElement;
    expect(root.getAttribute("width")).toBe("40mm");
    expect(root.textContent).toContain("A<b>&\"c\" 'd'");
  });

  test("should parse standalone barcodes", () => {
    expect(
      parseErrors(
        renderBarcodeSvg(encodeEan13("869000100001")),
        "image/svg+xml"
      )
    ).toBe(0);
    expect(
      parseErrors(renderBarcodeSvg(encodeQr("HANDIJIT")), "image/svg+xml")
    ).toBe(0);
  });

  test("should write one .hd-sheet element per copy, under the theme's root", () => {
    const html = renderLabelsHtml(SHELF, [{ data: DATA, copies: 3 }], {
      css: ".hd-doc{margin:0;}",
    });
    const document = new DOMParser().parseFromString(html, "text/html");
    expect(
      document.querySelectorAll("body.hd-doc > .hd-sheet > svg.hd-code")
    ).toHaveLength(3);
    expect(document.querySelectorAll("style")).toHaveLength(1);
  });
});
