import { describe, expect, test } from "vitest";

import { encodeCode128 } from "../../../lib/shared/barcode/code128";
import { encodeEan13, encodeEan8 } from "../../../lib/shared/barcode/ean";
import { encodeQr } from "../../../lib/shared/barcode/qr";
import {
  linearSvgElements,
  qrSvgElements,
  renderBarcodeSvg,
} from "../../../lib/shared/render/barcode-svg";

const BOX = { x: 0, y: 0, width: 100, height: 30 };

describe("renderBarcodeSvg", () => {
  test("should draw a linear symbol with its digits on white", () => {
    const svg = renderBarcodeSvg(encodeEan13("869000100001"));
    expect(
      svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg" width="234"')
    ).toBe(true);
    expect(svg).toContain('<rect width="100%" height="100%" fill="#fff"/>');
    expect(svg).toContain(">690001<");
    expect(svg).toContain('style="font-family:var(--hd-font-mono,monospace)"');
  });

  test("should leave out the digits and take a module and a height", () => {
    const svg = renderBarcodeSvg(encodeEan13("869000100001"), {
      showText: false,
      height: 30,
      module: 1,
    });
    expect(svg).not.toContain("<text");
    expect(svg).toContain('width="117" height="30"');
  });

  test("should draw a QR symbol with its quiet zone, four modules by default", () => {
    expect(renderBarcodeSvg(encodeQr("HANDIJIT"), { module: 3 })).toContain(
      'width="87"'
    );
    expect(
      renderBarcodeSvg(encodeQr("HANDIJIT"), { quietZone: 0, module: 1 })
    ).toContain('width="21"');
    expect(renderBarcodeSvg(encodeQr("HANDIJIT"))).toContain('width="58"');
  });
});

describe("SVG elements", () => {
  test("should spread multi-digit groups and anchor the first EAN-13 digit at its end", () => {
    const elements = linearSvgElements(encodeEan13("869000100001"), BOX);
    expect(elements.startsWith('<path d="M')).toBe(true);
    expect(elements).toContain('text-anchor="end">8</text>');
    expect(elements.match(/lengthAdjust="spacing"/g)).toHaveLength(2);
  });

  test("should not spread a single character", () => {
    const elements = linearSvgElements(encodeCode128("A"), BOX);
    expect(elements).toContain('text-anchor="middle">A</text>');
    expect(elements).not.toContain("lengthAdjust");
  });

  test("should escape the human-readable text", () => {
    expect(linearSvgElements(encodeCode128("a<b&c"), BOX)).toContain(
      ">a&lt;b&amp;c</text>"
    );
  });

  test("should leave out the text when asked", () => {
    expect(
      linearSvgElements(encodeEan8("9638507"), BOX, { showText: false })
    ).not.toContain("<text");
  });

  test("should draw a QR symbol as one crisp path", () => {
    const elements = qrSvgElements(encodeQr("A"), {
      x: 0,
      y: 0,
      width: 21,
      height: 21,
    });
    expect(elements).toMatch(/^<path d="M0 0h7v1h-7z/);
    expect(
      elements.endsWith('fill="#000" shape-rendering="crispEdges"/>')
    ).toBe(true);
  });
});
