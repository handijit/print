# Changelog

All notable changes to this package are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the package follows
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.6.0] - 2026-12-24

### Added

- `loadHtmlRoll` loads a document into the caller's own window at a roll's page, as long as its content, and
  returns the length: for a host that prints through the system's dialog or saves the PDF itself.

### Fixed

- **Receipts merged into one document print as long as the tallest of them.** Each page was as long as all of
  them together: five 100 mm slips printed on five pages of 500 mm.

## [1.5.0] - 2026-12-24

### Fixed

- **The right line of a receipt prints as thick as the left.** A roll's page set to its content's length keeps the
  room document-theme 1.8 leaves at the right for it. A document kept with older styles prints as it did.

### Changed

- The peer `@handijitcom/document-theme` is `^1.8.0`: the two are taken together.

## [1.4.1] - 2026-12-24

### Fixed

- `heightMm: "content"` and `measureHtmlHeight`: a receipt with boxes no longer leaves its last line on a
  second page. Print lays boxes out 2 to 4 mm taller than the measured layout, so the length is tried in
  print and grown until the document stands on one page.

## [1.4.0] - 2026-12-22

### Added

- `documentFontCss`: the `@font-face` rules of a document stylesheet (`readDocumentCss()`), the
  `fontCss` of `@handijitcom/barcode`'s labels; `""` for a stylesheet without one.

## [1.3.1] - 2026-12-18

### Changed

- Accepts `@handijitcom/barcode` 2 (its encoders are unchanged); tests run against it. Peer:
  `@handijitcom/barcode` `^1.1.0 || ^2.0.0`.

## [1.3.0] - 2026-12-15

### Changed

- Accepts the new majors; tests and the smoke test run against ui 4 and app-kit 2. Peers:
  `@handijitcom/ui` `^3.20.0 || ^4.0.0`.

## [1.2.0] - 2026-12-13

### Added

- `PRINT_MODULE` from `/sqlite`: the module (`print`) for `@handijitcom/engine-kit`'s migration
  chain, so an engine declares it without an adapter.

## [1.1.0] - 2026-12-12

### Changed

- Code 128 and GS1-128 symbols come from `@handijitcom/barcode` 1.1 (a new peer); the package's
  own Code 128 encoder is gone. A symbol is never longer than before, but where two encodings
  are equally short the subsets, and so the bars, may differ (set C is now preferred on a tie).
  Every symbol still reads back to the same data, and GS1-128 still parses with `parseGs1`.
- `renderLabelsHtml` and `renderFormPage` take the page rule from `@handijitcom/document-theme`
  1.1's `pageStyle` (edge to edge): `@page{size:…;margin:0;}`. A template side outside
  0–5000 mm is refused there with a `RangeError`.
- `renderLabelSvg`, `renderLabelsHtml` and `renderFormPage` wrap label text by Inter's widths, the
  theme's body face the text is drawn in, so it no longer overflows its box in the preview. ZPL,
  TSPL and EPL keep the printers' Helvetica-like widths.

### Added

- `measureText`, `wrapLabelText` and `layoutLabel` take `font: "printer" | "inter"` (default
  `"printer"`); the `TextFont` and `LabelSvgOptions` types.

## [1.0.0] - 2026-12-12

`@handijit/print` 0.3.2 rebuilt as `@handijitcom/print`. Encoders, GS1 parsing, label layout,
SVG drawing, ZPL, TSPL, EPL and ESC/POS output are unchanged: 21,518 random calls and 48 SQLite
store scenarios gave the archive build's results. [The README's migration
table](./README.md#migrating-from-handijitprint-03) lists each change.

### Changed

- The look is `@handijitcom/document-theme`'s (a new peer, with `@handijitcom/ui`): label sizes,
  margins and the gap come from its `PAPERS` and `LABEL_GAP_MM`; `stockLabelTemplate` takes the
  theme's paper names (`label-40x30`, `label-60x40`, `label-100x50`).
- `renderLabelsHtml`, `renderFormPage` and a page printer's `labelTargetOf` take `css`, the
  print window's stylesheet, inlined into the page; the body carries the theme's paper classes,
  each label is an `hd-sheet` with an `hd-code` drawing, and SVG text uses the theme's faces.
- A receipt roll printed at its content's length is laid out between the theme's roll margins
  (80 and 58 mm), which its page length includes.
- `PrintStoreError` moved to `@handijitcom/print/sqlite` and is `@handijitcom/data`'s
  `ServiceError` (peer `@handijitcom/data` 2): Turkish `message`, `fields` per problem,
  `details`; `PRINTER_PASSIVE` and `WRONG_STATE` are `WRONG_STATUS` with `details.reason`.

### Added

- `readDocumentCss` (`@handijitcom/print/node`): `@handijitcom/ui`'s `tokens.css` and
  `fonts.css` (fonts as `data:` URLs) and the theme's `styles.css` as one string.

### Removed

- `LABEL_PRESETS` and `LabelPreset` (the theme's `PAPERS`), the print package's own page and
  label CSS and font stack.
- `takeLegacyPrinting`, `importLegacyPrinting` and their types: no program has Stok Takip
  Programı 1.x files.
- `PrintProblemCode` `PAYLOAD_REQUIRED`, which nothing raised.
- The `program-tools` contract gate and the real-Electron smoke test.
