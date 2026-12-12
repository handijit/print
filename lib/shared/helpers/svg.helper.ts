// The theme's faces (@handijitcom/document-theme on @handijitcom/ui's tokens): the body face for
// label text, the mono face for a barcode's digits. In a page that loads the theme's stylesheet
// the token resolves; a standalone file, or a renderer without CSS variables, falls back to the
// generic family of the attribute.
/** Font attributes of the body face. */
const BODY_FONT =
  'font-family="sans-serif" style="font-family:var(--hd-font-body,sans-serif)"';
/** Font attributes of the mono face. */
const MONO_FONT =
  'font-family="monospace" style="font-family:var(--hd-font-mono,monospace)"';

/** Numbers as SVG wants them: at most three decimals, no trailing zeros, no `-0`. */
const fmt = (value: number): string => {
  const rounded = Math.round(value * 1000) / 1000;
  return Object.is(rounded, -0) ? "0" : String(rounded);
};

// XML 1.0 has no place for C0 control characters other than tab, line feed and carriage
// return: one stray control character in a product name would make the whole document fail
// to parse, so they are dropped.
const isXmlControl = (code: number): boolean =>
  code < 0x20 && code !== 0x09 && code !== 0x0a && code !== 0x0d;

/** Text for an XML attribute or element: markup characters escaped, control characters dropped. */
const escapeXml = (text: string): string =>
  [...text]
    .filter((char) => !isXmlControl(char.charCodeAt(0)))
    .join("")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");

/** A rectangle as a path segment. */
const rectPath = (
  x: number,
  y: number,
  width: number,
  height: number
): string =>
  `M${fmt(x)} ${fmt(y)}h${fmt(width)}v${fmt(height)}h${fmt(-width)}z`;

export { BODY_FONT, escapeXml, fmt, MONO_FONT, rectPath };
