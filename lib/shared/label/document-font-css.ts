const FONT_FACE_PATTERN = /@font-face\s*\{[^}]*\}/g;

/**
 * The `@font-face` rules of a document stylesheet, joined in their order and otherwise as
 * written: what a label page of its own design embeds (the `fontCss` of `@handijitcom/barcode`'s
 * labels) to print in the corporate faces without the document theme's classes. Pass the
 * string `readDocumentCss()` of `@handijitcom/print/node` returned, whose fonts are inline
 * `data:` URLs. A stylesheet without such a rule, an empty one included, gives `""`: the label
 * then prints in its generic fallback faces.
 */
const documentFontCss = (stylesheet: string): string =>
  (stylesheet.match(FONT_FACE_PATTERN) ?? []).join("");

export { documentFontCss };
