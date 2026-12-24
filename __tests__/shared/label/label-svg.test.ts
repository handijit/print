import { describe, expect, test } from "vitest";

import {
  renderLabelSvg,
  renderLabelsHtml,
} from "../../../lib/shared/label/label-svg";
import type { LabelTemplate } from "../../../lib/types/label";
import { BITMAP, DATA, PNG, SHELF, text } from "../../support/label";

describe("renderLabelSvg", () => {
  test("should render a label sized in millimetres with escaped text", () => {
    const { svg, warnings } = renderLabelSvg(SHELF, {
      ...DATA,
      "product.name": "Kalem <A&B>",
    });
    expect(warnings).toEqual([]);
    expect(svg).toContain('width="40mm" height="30mm" viewBox="0 0 40 30"');
    expect(svg).toContain('<rect width="40" height="30" fill="#fff"/>');
    expect(svg).toContain("Kalem &lt;A&amp;B&gt;");
    expect(svg).toContain('text-anchor="start"');
    expect(svg).toContain('text-anchor="end"');
    expect(svg).toContain('font-weight="700"');
    expect(svg).toContain('lengthAdjust="spacing"');
  });

  test("should render frames, centred text, QR codes and only data-URL images", () => {
    const template: LabelTemplate = {
      widthMm: 60,
      heightMm: 40,
      items: [
        {
          id: "f",
          type: "box",
          x: 0,
          y: 0,
          width: 60,
          height: 40,
          thickness: 0.4,
          filled: false,
        },
        text({ id: "c", align: "center", text: "Orta" }),
        {
          id: "q",
          type: "qr",
          x: 40,
          y: 10,
          width: 18,
          height: 18,
          value: "https://www.handijit.com",
          ecc: "M",
        },
        {
          id: "i",
          type: "image",
          x: 2,
          y: 30,
          width: 8,
          height: 8,
          src: PNG,
          bitmap: BITMAP,
        },
        {
          id: "bad",
          type: "image",
          x: 2,
          y: 30,
          width: 8,
          height: 8,
          src: "data:image/svg+xml;base64,PHN2Zz4=",
          bitmap: BITMAP,
        },
      ],
    };
    const { svg } = renderLabelSvg(template, {});
    expect(svg).toContain(
      '<rect x="0.2" y="0.2" width="59.6" height="39.6" fill="none" stroke="#000" stroke-width="0.4"/>'
    );
    expect(svg).toContain(
      'x="20" y="5.104" font-size="3.528" text-anchor="middle">Orta'
    );
    expect(svg).toContain('shape-rendering="crispEdges"');
    expect(svg.match(/<image /g)).toHaveLength(1);
    expect(svg).toContain(`href="${PNG}"`);
  });

  test("should keep a frame thicker than its box inside it", () => {
    const { svg } = renderLabelSvg(
      {
        widthMm: 10,
        heightMm: 10,
        items: [
          {
            id: "f",
            type: "box",
            x: 0,
            y: 0,
            width: 1,
            height: 1,
            thickness: 2,
            filled: false,
          },
        ],
      },
      {}
    );
    expect(svg).toContain('width="0" height="0"');
  });
});

describe("renderLabelSvg in Inter", () => {
  test("should wrap in the theme's body face, not the printer's", () => {
    const template: LabelTemplate = {
      widthMm: 40,
      heightMm: 30,
      items: [text({ text: "aaaa", width: 7.8, height: 20, maxLines: 3 })],
    };
    const { svg } = renderLabelSvg(template, {}, { font: "printer" } as never);
    expect(svg).toContain(">aaa</text>");
    expect(svg).toContain(">a</text>");
  });
});

describe("renderLabelsHtml", () => {
  const CSS = ".hd-doc{color:black}";

  test("should write one theme page per copy at the label's size, with no script", () => {
    const html = renderLabelsHtml(
      SHELF,
      [
        { data: DATA, copies: 2 },
        { data: DATA, copies: 0 },
        { data: DATA, copies: -1 },
        { data: { ...DATA, "product.name": "Silgi" }, copies: 1 },
      ],
      { css: CSS }
    );
    expect(html.startsWith('<!doctype html><html lang="tr">')).toBe(true);
    // The stylesheet first, then the page box of the absolute layout.
    expect(html).toContain(
      "<style>.hd-doc{color:black}@page{size:40mm 30mm;margin:0;}@media screen{"
    );
    // A size the theme names carries its paper's classes.
    expect(html).toContain(
      '<body class="hd-doc hd-doc--label hd-doc--label-40x30">'
    );
    expect(html).not.toContain("<script");
    expect(html).not.toContain("http-equiv");
    expect(
      html.match(/<div class="hd-sheet"><svg class="hd-code" /g)
    ).toHaveLength(3);
    expect(html).toContain("Silgi");
  });

  test("should give a size the theme does not name a plain document root", () => {
    const html = renderLabelsHtml(
      { ...SHELF, widthMm: 58, heightMm: 40 },
      [{ data: DATA, copies: 1 }],
      { css: "", dpi: 203 }
    );
    expect(html).toContain('<body class="hd-doc">');
    expect(html).toContain("@page{size:58mm 40mm;margin:0;}");
    // A sheet the theme names gets its classes too.
    expect(
      renderLabelsHtml({ widthMm: 210, heightMm: 297, items: [] }, [], {
        css: "",
      })
    ).toContain('<body class="hd-doc hd-doc--a4">');
  });

  test("should keep a closing style tag in the stylesheet from ending the element", () => {
    const html = renderLabelsHtml(SHELF, [], {
      css: 'a::after{content:"</style><script>x</script>"}',
    });
    expect(html).not.toContain("</style><script>");
    expect(html.match(/<\/style>/g)).toHaveLength(1);
  });

  test("should write an empty document for no pages", () => {
    expect(renderLabelsHtml(SHELF, [], { css: "" })).toContain(
      '<body class="hd-doc hd-doc--label hd-doc--label-40x30"></body>'
    );
  });

  test("should refuse a missing stylesheet", () => {
    expect(() =>
      renderLabelsHtml(SHELF, [], {} as unknown as { css: string })
    ).toThrow(TypeError);
  });
});
