import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, test } from "vitest";

import { readDocumentCss } from "../../lib/node/document-css";

const resolve = createRequire(import.meta.url).resolve;

describe("readDocumentCss", () => {
  test("should join ui's tokens and fonts and the theme's styles, every font inlined", () => {
    const css = readDocumentCss();
    const tokens = readFileSync(resolve("@handijitcom/ui/tokens.css"), "utf8");
    const theme = readFileSync(
      resolve("@handijitcom/document-theme/styles.css"),
      "utf8"
    );
    expect(css.startsWith(tokens)).toBe(true);
    expect(css.endsWith(theme)).toBe(true);
    expect(css.indexOf("--hd-font-body")).toBeLessThan(
      css.indexOf("@font-face")
    );
    expect(css.indexOf("@font-face")).toBeLessThan(css.indexOf(".hd-doc {"));
    // The print window loads no other file: no url() is left that points at one.
    const urls = [...css.matchAll(/url\(\s*["']?([^"')\s]+)/g)].map(
      (match) => match[1] as string
    );
    const fonts = urls.filter((url) =>
      url.startsWith("data:font/woff2;base64,")
    );
    expect(fonts.length).toBeGreaterThanOrEqual(8);
    expect(urls.filter((url) => !url.startsWith("data:"))).toEqual([]);
    // The inlined bytes are the font files'.
    const inter = readFileSync(
      join(
        resolve("@handijitcom/ui/fonts.css"),
        "..",
        "fonts",
        "inter-latin-wght-normal.woff2"
      )
    ).toString("base64");
    expect(css).toContain(`url("data:font/woff2;base64,${inter}")`);
  });

  test("should inline every font kind, keep data URLs and refuse what is not a font", () => {
    const folder = mkdtempSync(join(tmpdir(), "print-css-"));
    try {
      for (const name of ["a.woff", "b.ttf", "c.OTF", "d.woff2"]) {
        writeFileSync(join(folder, name), name);
      }
      const write = (name: string, text: string): string => {
        writeFileSync(join(folder, name), text);
        return join(folder, name);
      };
      const files: Record<string, string> = {
        "@handijitcom/ui/tokens.css": write("tokens.css", ":root{--x:1}"),
        "@handijitcom/ui/fonts.css": write(
          "fonts.css",
          "src:url(a.woff),url('b.ttf'),url( \"c.OTF\" ),url(./d.woff2),url(data:font/woff2;base64,AA==)"
        ),
        "@handijitcom/document-theme/styles.css": write(
          "styles.css",
          ".hd-doc{}"
        ),
      };
      const css = readDocumentCss({
        resolve: (specifier) => files[specifier] as string,
      });
      expect(css).toBe(
        [
          ":root{--x:1}",
          `src:url("data:font/woff;base64,${btoa("a.woff")}"),url("data:font/ttf;base64,${btoa("b.ttf")}"),url("data:font/otf;base64,${btoa("c.OTF")}"),url("data:font/woff2;base64,${btoa("d.woff2")}"),url(data:font/woff2;base64,AA==)`,
          ".hd-doc{}",
        ].join("\n")
      );
      write("fonts.css", "background:url(logo.png)");
      expect(() =>
        readDocumentCss({ resolve: (specifier) => files[specifier] as string })
      ).toThrow("logo.png is not a font file");
      write("fonts.css", "src:url(missing.woff2)");
      expect(() =>
        readDocumentCss({ resolve: (specifier) => files[specifier] as string })
      ).toThrow(/ENOENT/);
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });
});
