import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve as resolvePath } from "node:path";

/** Options of `readDocumentCss`. */
type ReadDocumentCssOptions = {
  /**
   * Finds a package file (`@handijitcom/ui/tokens.css`) on disk. Default: Node's resolution from
   * this package, which finds the program's installed `@handijitcom/ui` and
   * `@handijitcom/document-theme` (inside an asar archive too).
   */
  resolve?: (specifier: string) => string;
};

/** The stylesheets of a printed document, in the order the theme loads them. */
const TOKENS = "@handijitcom/ui/tokens.css";
const FONTS = "@handijitcom/ui/fonts.css";
const THEME = "@handijitcom/document-theme/styles.css";

const FONT_TYPES: Readonly<Record<string, string>> = {
  woff2: "font/woff2",
  woff: "font/woff",
  ttf: "font/ttf",
  otf: "font/otf",
};

// A `url()` with or without quotes; `data:` URLs are already inline.
const URL_PATTERN = /url\(\s*(["']?)([^"')\s]+)\1\s*\)/g;

const defaultResolve = (specifier: string): string =>
  createRequire(import.meta.url).resolve(specifier);

/** Every font file `css` (read from `folder`) points at, inlined as a base64 `data:` URL. */
const inlineFonts = (css: string, folder: string): string =>
  css.replace(URL_PATTERN, (match, _quote: string, url: string) => {
    if (url.startsWith("data:")) return match;
    const type = FONT_TYPES[url.slice(url.lastIndexOf(".") + 1).toLowerCase()];
    if (type === undefined) {
      throw new Error(`readDocumentCss: ${url} is not a font file`);
    }
    const bytes = readFileSync(resolvePath(folder, url));
    return `url("data:${type};base64,${bytes.toString("base64")}")`;
  });

/**
 * The stylesheet a print window needs to draw a document in the corporate look, as one string
 * to inline into the page (`renderLabelsHtml`'s and `renderFormPage`'s `css`):
 * `@handijitcom/ui`'s `tokens.css` and `fonts.css` and `@handijitcom/document-theme`'s
 * `styles.css`, in that order. A print window loads a `data:` document and no other file, so
 * the font files `fonts.css` points at are inlined as base64 `data:` URLs (about 0.5 MB in
 * all): read it once when the program starts and pass the string to every job. Throws when a
 * file is missing (a peer not installed) or `fonts.css` points at something that is not a font.
 */
const readDocumentCss = ({
  resolve = defaultResolve,
}: ReadDocumentCssOptions = {}): string => {
  const fonts = resolve(FONTS);
  return [
    readFileSync(resolve(TOKENS), "utf8"),
    inlineFonts(readFileSync(fonts, "utf8"), dirname(fonts)),
    readFileSync(resolve(THEME), "utf8"),
  ].join("\n");
};

export type { ReadDocumentCssOptions };
export { readDocumentCss };
