import { describe, expect, test } from "vitest";

import { readDocumentCss } from "../../../lib/node/document-css";
import { documentFontCss } from "../../../lib/shared/label/document-font-css";

describe("documentFontCss", () => {
  test("should take only the @font-face rules, in order and as written", () => {
    expect(
      documentFontCss(
        ':root{--x:1}@font-face{font-family:"Inter";src:url(data:x)}.hd-card{color:red}@font-face {font-family:Archivo}'
      )
    ).toBe(
      '@font-face{font-family:"Inter";src:url(data:x)}@font-face {font-family:Archivo}'
    );
  });

  test("should give an empty string for an empty stylesheet or one without fonts", () => {
    expect(documentFontCss("")).toBe("");
    expect(documentFontCss(":root{--x:1}.hd-doc{color:red}")).toBe("");
    expect(documentFontCss("not a stylesheet")).toBe("");
  });

  test("should keep every inlined font of the real document stylesheet and nothing else", () => {
    const css = readDocumentCss();
    const fonts = documentFontCss(css);
    const count = (text: string, part: string): number =>
      text.split(part).length - 1;
    expect(count(fonts, "@font-face")).toBe(count(css, "@font-face"));
    expect(count(fonts, "data:font/woff2;base64,")).toBe(
      count(css, "data:font/woff2;base64,")
    );
    for (const family of ["Archivo", "Inter", "IBM Plex Mono"]) {
      expect(fonts).toContain(`font-family: "${family}"`);
    }
    expect(fonts.replace(/@font-face\s*\{[^}]*\}/g, "")).toBe("");
    expect(fonts).not.toContain(".hd-");
  });
});
