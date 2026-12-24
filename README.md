# @handijitcom/print

[![npm version](https://img.shields.io/npm/v/@handijitcom/print.svg)](https://www.npmjs.com/package/@handijitcom/print)
[![npm downloads](https://img.shields.io/npm/dm/@handijitcom/print.svg)](https://www.npmjs.com/package/@handijitcom/print)
[![license](https://img.shields.io/npm/l/@handijitcom/print.svg)](./LICENSE)

Printing for Han Dijit's desktop programs, in plain TypeScript: barcodes (EAN-13 with embedded
weights and prices, EAN-8, ITF-14, Code 128, GS1-128, QR, Data Matrix and GS1 DataMatrix),
**GS1 parsing** of scanned codes with the same application identifier table the encoders print
with, label templates that one layout pass turns into SVG, print-ready HTML, ZPL, TSPL and EPL —
so the preview is what the printer prints — label stocks (paper, waterproof, outdoor) with
starter templates and numbered sets, **pre-printed forms aligned to the millimetre** (a cheque on
a bank's leaf, a note) with a printer calibration and its test page, WhatsApp and SMS message
links for QR codes, ESC/POS receipts with Turkish code pages, raw TCP printing, Electron helpers
that print to PDF or straight to a driver printer from a hidden, script-free window (a receipt
roll at its content's length), and a **persistent print queue** with printers, paper memory and
history on the program's SQLite database. **The look is the corporate theme's**
(`@handijitcom/document-theme`): label sizes, margins and gap, the page classes, the faces and
the print window's stylesheet; the package defines no look of its own.

- **No runtime dependencies; peers by entry.** `@handijitcom/document-theme` (sizes, classes
  and page rules) for every entry, `@handijitcom/barcode` (the Code 128 and GS1-128 encoder)
  for the pure entry, `@handijitcom/ui` for the stylesheet the node entry reads, and
  `@handijitcom/data` (optional) for the sqlite entry. The Electron entry takes a
  `BrowserWindow` factory instead of importing `electron`.
- **Four entries by environment**: `@handijitcom/print` (pure: a page, a worker, Node or
  Electron's main), `@handijitcom/print/node` (`node:net`, `node:fs`), `@handijitcom/print/electron`
  (main), `@handijitcom/print/sqlite` (the data process, over `@handijitcom/data`).
- **Standard-checked encoders**: every QR symbol in the tests is read back by an independent
  decoder (format bits, unmasking, Reed–Solomon syndromes) across versions 1–40, all masks and
  levels; EAN, ITF, Code 128 and GS1-128 symbols are read back module by module; Data Matrix
  symbols of every size from 10 × 10 to 144 × 144 and 8 × 18 to 16 × 48 are read back through
  their placement with every block's syndromes checked.
- **Same output as `@handijit/print` 0.3.2**: 21,518 random calls (encoders, GS1 parsing, label
  layout, SVG, ZPL, TSPL, EPL, ESC/POS, links) and 48 SQLite store scenarios (1,920 calls) gave
  the same results in 1.0; the differences are the deliberate ones listed under
  [Migrating](#migrating-from-handijitprint-03). Since 1.1, Code 128 may pick other equally short
  symbols and SVG, HTML and form text wraps by Inter's widths ([CHANGELOG](./CHANGELOG.md)).
- **One schema step**: `print_printer` and `print_job` are auxiliary tables with the `print_`
  prefix; refusals are `@handijitcom/data` `ServiceError`s with the ORTAK §10 codes.
- **270 tests, 100 % coverage** of statements, branches, functions and lines.
- **Size**: 47.5 kB gzip for the pure entry (unminified ESM; a bundler drops what a program
  does not import), 1.9 kB for `node`, 3.5 kB for `electron`, 9.6 kB for `sqlite`.

## Table of contents

- [Requirements](#requirements)
- [Installation](#installation)
- [Quick start](#quick-start)
- [When to use it](#when-to-use-it)
- [API reference](#api-reference)
- [Guides](#guides)
- [Semantics](#semantics)
- [Bundle size](#bundle-size)
- [TypeScript](#typescript)
- [FAQ and troubleshooting](#faq-and-troubleshooting)
- [Migrating from @handijit/print 0.3](#migrating-from-handijitprint-03)
- [Contributing](#contributing)
- [Releasing](#releasing)
- [License](#license)

## Requirements

- Node.js 24 or later (the `engines` floor), or any evergreen browser for the pure entry.
- `@handijitcom/document-theme` 1.8 or later, `@handijitcom/barcode` 1.1 or later and
  `@handijitcom/ui` 3.20 or later (peers): the sizes, classes and page rules, the Code 128 and
  GS1-128 encoder, and the stylesheet a print window inlines.
- `@handijitcom/print/electron` runs in Electron's main process.
- `@handijitcom/print/sqlite` needs `@handijitcom/data` 2.x (an optional peer, with its own peers
  `@handijitcom/decimal` and `@handijitcom/tr`) and a connection such as Node's `node:sqlite`.

| Entry                         | Peers it needs                                        |
| ----------------------------- | ----------------------------------------------------- |
| `@handijitcom/print`          | `@handijitcom/document-theme`, `@handijitcom/barcode` |
| `@handijitcom/print/node`     | `@handijitcom/document-theme`, `@handijitcom/ui`      |
| `@handijitcom/print/electron` | `@handijitcom/document-theme`                         |
| `@handijitcom/print/sqlite`   | `@handijitcom/data` (and its peers)                   |

## Installation

```sh
npm install @handijitcom/print @handijitcom/document-theme @handijitcom/barcode @handijitcom/ui
# or
yarn add @handijitcom/print @handijitcom/document-theme @handijitcom/barcode @handijitcom/ui
# or
pnpm add @handijitcom/print @handijitcom/document-theme @handijitcom/barcode @handijitcom/ui
```

## Quick start

A shelf label, rendered for a Zebra printer and sent to its raw port:

```ts
import { renderZpl, type LabelTemplate } from "@handijitcom/print";
import { sendRaw } from "@handijitcom/print/node";

const shelf: LabelTemplate = {
  widthMm: 40,
  heightMm: 30,
  items: [
    {
      id: "name",
      type: "text",
      x: 2,
      y: 2,
      width: 36,
      height: 8,
      text: "{name}",
      fontSize: 10,
      bold: true,
      align: "left",
      maxLines: 2,
    },
    {
      id: "ean",
      type: "barcode",
      x: 2,
      y: 11,
      width: 36,
      height: 14,
      symbology: "auto",
      value: "{barcode}",
      showText: true,
    },
    {
      id: "price",
      type: "text",
      x: 2,
      y: 26,
      width: 36,
      height: 4,
      text: "{price}",
      fontSize: 8,
      bold: true,
      align: "right",
      maxLines: 1,
    },
  ],
};

const zpl = renderZpl(
  shelf,
  [
    {
      data: {
        name: "Kurşun kalem HB",
        barcode: "8690001000011",
        price: "12,50 ₺",
      },
      copies: 2,
    },
  ],
  { dpi: 203 }
);
await sendRaw({ host: "192.168.1.40", data: zpl });
```

## When to use it

Use it when a program has to put barcodes, labels or receipts on paper: thermal label
printers that speak ZPL (Zebra) or TSPL (TSC), receipt printers that speak ESC/POS (Epson and
most 58/80 mm printers), or any printer the operating system knows, through PDF or a silent
print from Electron.

Not for: document templates, their storage and revisions (that is `@handijitcom/doc-template`,
whose HTML this package prints), the documents' look (that is `@handijitcom/document-theme`,
which this package draws with), barcode scanning (that is `@handijitcom/devices`; this package
parses what the scanner read), or USB/serial transport (a raw TCP port or the system driver is
how this package reaches a printer).

## API reference

Every function is a named export; no entry has a default export. Errors carry a code and an
English message; the program words them for its user. The print store's refusals are the
exception: `PrintStoreError` is `@handijitcom/data`'s `ServiceError`, with a Turkish sentence
for the screen and the fields to correct.

### Barcodes (`@handijitcom/print`)

| Export                                                        | Signature                                                                          | Notes                                                                                                                                                   |
| ------------------------------------------------------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `encodeEan13`                                                 | `(value: string) => LinearBarcode`                                                 | 12 digits (check digit appended) or 13 (verified). Whitespace around the value is trimmed.                                                              |
| `encodeEan8`                                                  | `(value: string) => LinearBarcode`                                                 | 7 or 8 digits.                                                                                                                                          |
| `encodeItf14`                                                 | `(value: string) => LinearBarcode`                                                 | 13 or 14 digits, with bearer bars.                                                                                                                      |
| `encodeCode128`                                               | `(value: string) => LinearBarcode`                                                 | ASCII, at most 80 characters; subsets A/B/C chosen for the shortest symbol.                                                                             |
| `encodeGs1128`                                                | `(input: Gs1Input) => LinearBarcode`                                               | GS1-128: FNC1 first, FNC1 after variable-length elements; at most 48 characters. `data` is what a scanner sends after `]C1`, `text` the bracketed line. |
| `encodeDataMatrix`                                            | `(text: string, options?: DataMatrixOptions) => DataMatrixCode`                    | ECC 200, ASCII encodation, ISO 8859-1; smallest symbol. Options: `shape` (`"square"` 10×10–144×144, or `"rectangle"` 8×18–16×48).                       |
| `encodeGs1DataMatrix`                                         | `(input: Gs1Input, options?) => DataMatrixCode`                                    | GS1 DataMatrix: FNC1 first, then the element string.                                                                                                    |
| `variableMeasureEan13`                                        | `(rule: VariableMeasureRule, item: string, units: number) => string`               | The 13 digits of a scale label (prefix 2x, item, weight or price, check digit); encode them with `encodeEan13`.                                         |
| `readVariableMeasureEan13`                                    | `(code: string, rules: readonly VariableMeasureRule[]) => VariableMeasure \| null` | The item and the value under the first rule whose prefix matches; null for another code or a wrong check digit.                                         |
| `encodeLinear`                                                | `(symbology: LinearSymbology \| "auto", value: string) => LinearBarcode`           | `"auto"` uses `detectSymbology` (never GS1-128); `"gs1-128"` takes the bracketed form.                                                                  |
| `detectSymbology`                                             | `(value: string) => LinearSymbology`                                               | A valid EAN-13, EAN-8 or GTIN-14, otherwise `"code128"`.                                                                                                |
| `encodeQr`                                                    | `(value: string, options?: QrOptions) => QrCode`                                   | Byte mode (UTF-8), smallest version that fits. Options: `ecc` (`"M"`), `minVersion` (1), `maxVersion` (40), `mask` (lowest penalty).                    |
| `qrByteCapacity`                                              | `(version: number, ecc: QrEcc) => number`                                          | Bytes a version holds; `RangeError` outside 1–40.                                                                                                       |
| `gs1CheckDigit`                                               | `(digits: string) => number`                                                       | GS1 mod 10.                                                                                                                                             |
| `isValidGs1`                                                  | `(value: string) => boolean`                                                       | 8–18 digits with a correct check digit.                                                                                                                 |
| `gtin14FromGtin`                                              | `(gtin: string, indicator = 1) => string`                                          | The GTIN-14 of an outer case.                                                                                                                           |
| `BarcodeError`                                                | `class`, `code: BarcodeErrorCode`                                                  | `EMPTY`, `INVALID_CHARACTERS`, `INVALID_LENGTH`, `INVALID_CHECK_DIGIT`, `TOO_LONG`; for GS1 also `UNKNOWN_AI`, `INVALID_DATE`, `INVALID_COMBINATION`.   |
| `renderBarcodeSvg`                                            | `(code: Barcode, options?: BarcodeSvgOptions) => string`                           | A standalone SVG in pixels. Options: `module` (2), `height` (40 modules), `showText` (true), `quietZone` (4 for QR, 1 for Data Matrix).                 |
| `linearSvgElements`                                           | `(code, box, options?) => string`                                                  | A path and texts to place in your own SVG.                                                                                                              |
| `qrSvgElements`                                               | `(code, box, quietZone = 0, dot?) => string`                                       | One path to place in your own SVG.                                                                                                                      |
| `dataMatrixSvgElements`                                       | `(code, box, quietZone = 1, dot?) => string`                                       | One path to place in your own SVG.                                                                                                                      |
| `layoutLinear`, `linearRects`, `layoutQr`, `layoutDataMatrix` |                                                                                    | The geometry the renderers share, for a renderer of your own (e.g. a PDF library).                                                                      |

`VariableMeasureRule`: `prefix` (starting with 2), `itemDigits`, `valueDigits` (prefix + item +
value = 12 digits), `decimals` (3 for grams of a kilogram, 2 for kuruş), `kind` (`"weight"` or
`"price"`). A common Turkish scale label is `{ prefix: "27", itemDigits: 5, valueDigits: 5,
decimals: 3, kind: "weight" }`; the rules a shop uses, and the clash with its internal barcode
range, are the engine's.

```ts
import { encodeQr, renderBarcodeSvg } from "@handijitcom/print";

const svg = renderBarcodeSvg(encodeQr("https://www.handijit.com"), {
  module: 4,
});
```

### GS1 (`@handijitcom/print`)

| Export             | Signature                                                     | Notes                                                                                                                                           |
| ------------------ | ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `parseGs1`         | `(text: string, options?: ParseGs1Options) => ParseGs1Result` | A scanned GS1-128, GS1 DataMatrix, GS1 QR or DataBar code, or the bracketed form. Never throws: `{ ok: true, data }` or `{ ok: false, error }`. |
| `gs1ElementString` | `(input: Gs1Input) => string`                                 | The element string as a scanner sends it, GS (0x1D) where FNC1 is needed.                                                                       |
| `gs1HumanReadable` | `(input: Gs1Input) => string`                                 | The bracketed form, `(01)08690001000011(10)L24A`.                                                                                               |

`Gs1Input` is a list of `{ ai, value }` or the bracketed form; a GTIN for `01` and `02` may be
given as GTIN-8, -12 or -13 (padded to 14 digits). The one table of application identifiers
(from GS1's Barcode Syntax Dictionary) serves printing and reading: `00` SSCC, `01` GTIN, `02`
CONTENT, `10` BATCH/LOT, `11` PROD DATE, `12` DUE DATE, `13` PACK DATE, `15` BEST BEFORE, `16`
SELL BY, `17` USE BY or EXPIRY, `20` VARIANT, `21` SERIAL, `22` CPV, `30` VAR. COUNT, `37`
COUNT, `240`, `241`, `250`, `251`, `310n`–`316n` (net weight in kg, length, width, height,
area, volume), `330n` (gross weight in kg), `400`, `410`, `414`, `422`, `90`–`99`. Predefined
lengths need no FNC1 after them; check digits (`00`, `01`, `02`, `410`, `414`) and dates are
checked; printing refuses `01` with `02` or `37` and two values of one measure (GS1's exclusive
pairs), reading accepts them (case labels in the field carry `01` with `37`).

`parseGs1` reads:

- what a scanner sends: with its symbology identifier (`]C1`, `]d2`, `]Q3`, `]e0`, `]J1`) or a
  leading GS, GS between elements (other separators with `separators`, e.g. `"\x1D|"`);
- the bracketed form, spaces around fields allowed;
- bare digits and data (`bare`, default true), as a scanner in keyboard mode sends them; a
  plain GTIN (8, 12, 13 or 14 digits with a correct check digit, such as an in-store EAN-13
  starting with 21) and a code whose start is no identifier the table knows are `NOT_GS1`, so a
  plain barcode is not mistaken for GS1 data.

`Gs1Data`: `form` (`"symbol"`, `"bracketed"`, `"bare"`), `elements` (`ai`, `title`, `value`, and
`date`/`endOfMonth` or `measure`), and by name `sscc`, `gtin`, `content`, `lot`, `serial`,
`productionDate`, `packDate`, `bestBefore`, `sellBy`, `expiry` (`YYYY-MM-DD`), `variableCount`,
`count`, `netWeightKg`, `grossWeightKg` (`{ units, decimals }`). A day `00` is the month's last
day (`endOfMonth: true`); the century follows GS1's rule around `today` (default: today).
`Gs1ParseError`: `code` (`EMPTY`, `NOT_GS1`, `UNKNOWN_AI`, `INVALID_LENGTH`,
`INVALID_CHARACTERS`, `INVALID_CHECK_DIGIT`, `INVALID_DATE`, `DUPLICATE_AI`), `ai`, `position`.

```ts
import { parseGs1 } from "@handijitcom/print";

const read = parseGs1("(01)08690001000011(10)L24A(11)260101(17)270101");
if (read.ok) {
  read.data.lot; // "L24A"
  read.data.expiry; // "2027-01-01"
}
```

A scanner in keyboard mode types GS as Ctrl+]; the program's scan detector has to pass it on
for lot and date codes to reach `parseGs1`.

### Labels (`@handijitcom/print`)

A `LabelTemplate` has `widthMm`, `heightMm` and `items`: `text`, `barcode`, `qr`, `datamatrix`,
`line`, `box` and `image`, each with an `id` and a box in millimetres. Texts and values bind
fields with `{field}`. A `barcode` item with `symbology: "gs1-128"` and a `datamatrix` item
with `gs1: true` take the bracketed form, `(01){gtin}(10){lot}(17){expiry}`.

| Export                                   | Signature                                                                     | Notes                                                                                                                                                                                     |
| ---------------------------------------- | ----------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `layoutLabel`                            | `(template, data, options?: { dpi?, font? }) => { primitives, warnings }`     | The one layout pass. With `dpi`, positions and modules snap to printer dots; `font` (`"printer"`, default, or `"inter"`) is the face text wraps in.                                       |
| `renderLabelSvg`                         | `(template, data, options?: { dpi? }) => { svg, warnings }`                   | An SVG sized in millimetres; text wraps by Inter's widths, the face it is drawn in.                                                                                                       |
| `renderLabelsHtml`                       | `(template, pages, { css, dpi? }) => string`                                  | One themed page per copy at the label's size, no script: for `printHtmlToPdf` / `printHtmlSilently`.                                                                                      |
| `renderZpl`                              | `(template, pages, { dpi, method? }) => string`                               | ZPL II, one `^XA…^XZ` per distinct label, `^CI28` (UTF-8); `method` writes `^MTT` / `^MTD`.                                                                                               |
| `renderTspl`                             | `(template, pages, { dpi, gapMm?, direction?, method? }) => string`           | TSPL, `CODEPAGE UTF-8`, CR LF line ends; `method` writes `SET RIBBON ON` / `OFF`.                                                                                                         |
| `renderEpl`                              | `(template, pages, EplOptions) => Uint8Array`                                 | EPL2 bytes: `dpi` (203, 300), `gapMm` (the theme's 2; 0 continuous), `codePage` (`pc857`), `direction`.                                                                                   |
| `renderLabelPayload`                     | `(template, pages, target: LabelTarget) => LabelPayload`                      | One call for any printer: `{ kind: "raw", data }` (ZPL, TSPL, EPL) or `{ kind: "html", … }`.                                                                                              |
| `LABEL_STOCKS`                           | `readonly LabelStock[]`                                                       | `paper` (direct thermal), `waterproof` (synthetic) and `outdoor` (polyester) through a ribbon.                                                                                            |
| `stockLabelTemplate`                     | `(paper, stockId, { secondQr? }) => LabelTemplate`                            | A starter on `label-40x30`, `label-60x40` or `label-100x50` (the theme's `PAPERS`), inside the theme's margins: `{title}`, a QR of `{qr}`, `{note}` or a second QR of `{link}`, `{code}`. |
| `numberedLabelPages`                     | `({ count, start, field?, digits?, prefix?, data?, copies? }) => LabelPage[]` | A numbered set (a piece's tags), up to `MAX_NUMBERED_LABELS` (10 000).                                                                                                                    |
| `templateFields`, `fieldsOf`, `bindText` |                                                                               | Which fields a template binds; filling them.                                                                                                                                              |
| `measureText`, `wrapLabelText`           |                                                                               | Metrics and wrapping in millimetres; `font: "printer"` (default, Helvetica/Arial: ZPL, TSPL, EPL) or `"inter"` (the theme's body face: SVG, HTML, PDF).                                   |
| `zplFieldData`, `tsplString`             |                                                                               | Escaping for raw commands of your own.                                                                                                                                                    |
| `MM_PER_INCH`, `POINT_IN_MM`             |                                                                               | Units.                                                                                                                                                                                    |

Label sizes, margins and the gap are `@handijitcom/document-theme`'s: `PAPERS["label-40x30"]`
and the other label papers, `LABEL_GAP_MM` (2 mm, the default `gapMm` of TSPL and EPL).

`pages` is `{ data, copies }[]`; copies are rounded down and pages without one are left out.
Warnings (`LabelWarning`): `EMPTY_VALUE`, `INVALID_VALUE` (with the `BarcodeErrorCode` as
`detail`), `TEXT_TRUNCATED`, `CRAMPED` (a module below one dot), `OUT_OF_BOUNDS`,
`IMAGE_NOT_PRINTABLE` (no black-and-white bitmap for thermal printers).

`method` (`"direct"` or `"transfer"`, a stock's `method`) is for this job only and absent by
default (the printer's own setting). A `"transfer"` job on a printer without a ribbon prints
nothing. EPL takes none: EPL2's `O` command is stored and clears the cutter and peel options.

EPL2 has no scalable font: `renderEpl` writes text in the printer's fixed-pitch fonts 1–4,
the tallest no taller than the template's points whose characters fit the box (a text wider
than its box loses its last characters); barcodes, QR and Data Matrix codes and images are
lines of dots (`LO`) from the same layout as the other renderers.

### Document look (`@handijitcom/document-theme`, `@handijitcom/print/node`)

| Export                      | Signature                            | Notes                                                                                                       |
| --------------------------- | ------------------------------------ | ----------------------------------------------------------------------------------------------------------- |
| `readDocumentCss` (`/node`) | `(options?: { resolve? }) => string` | `@handijitcom/ui`'s `tokens.css` and `fonts.css` (fonts as `data:` URLs) and the theme's `styles.css`.      |
| `documentFontCss`           | `(stylesheet: string) => string`     | Only the `@font-face` rules of that stylesheet, in order and as written; `""` when it has none or is empty. |

A print window loads a `data:` document and nothing else, so its stylesheet is inlined: read it
once at start with `readDocumentCss()` (about 0.5 MB, most of it the three corporate faces) and
pass the string as `css` to `renderLabelsHtml`, `renderFormPage` and a page printer's
`labelTargetOf(printer, { css })`. The HTML is `<html lang="tr">` with the stylesheet and the
page box (the theme's `pageStyle({ widthMm, heightMm })`, `@page{size:<template>;margin:0;}`:
items are placed in millimetres from the paper's edge) in one `<style>`; the body carries the theme's paper classes when the template's
size is one of `PAPERS` (`hd-doc hd-doc--label hd-doc--label-40x30`, `hd-doc hd-doc--a4`), else
`hd-doc`; each label is an `hd-sheet` (a new page) holding an `hd-code` drawing. Label text is
drawn in the theme's body face and barcode digits in its mono face (`var(--hd-font-body)`,
`var(--hd-font-mono)`), with a generic fallback in a standalone SVG. SVG, HTML and form pages
wrap text by Inter's advance widths (`scripts/inter-metrics.mjs` derives them from
`@handijitcom/ui`'s font files), so a line fits its box in the preview; ZPL, TSPL and EPL wrap by
the printers' Helvetica-like widths, so their line breaks can differ.

A label of `@handijitcom/barcode` brings its own layout and needs only the faces: give it the
stylesheet's `@font-face` rules. With `""` (a stylesheet without them) it prints in its generic
fallback faces.

```ts
import { shelfLabelDocument } from "@handijitcom/barcode";
import { documentFontCss } from "@handijitcom/print";
import { readDocumentCss } from "@handijitcom/print/node";

const fontCss = documentFontCss(readDocumentCss()); // once, at start
const { html } = shelfLabelDocument(labels, { fontCss });
```

### Pre-printed forms: cheques and notes (`@handijitcom/print`)

A form is a `LabelTemplate` at the form's size whose items sit where the form wants them (a
bank's cheque leaf, a stationer's note form); a program keeps one per form in its template store.
The printer's calibration (`LayoutOffsets`: `xMm`, `yMm` and per item `items[id]`) moves them.

| Export                         | Signature                                                                     | Notes                                                                                                         |
| ------------------------------ | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `renderFormPage`               | `(template, data, { css, offsets?, dpi?, sheet? }) => FormPage`               | `{ html, widthMm, heightMm, warnings }` for `printHtmlSilently`; `sheet` puts the leaf on a larger page.      |
| `offsetTemplate`               | `(template, offsets) => LabelTemplate`                                        | Items moved by the layout's shift plus their own.                                                             |
| `layoutOffsetsProblems`        | `(offsets, template?) => LayoutOffsetProblem[]`                               | `NOT_A_NUMBER`, `OUT_OF_RANGE` (past `MAX_OFFSET_MM`, 50 mm), `UNKNOWN_ITEM`.                                 |
| `calibrationTemplate`          | `(template, offsets?) => { template, marks }`                                 | The test page: each item framed and named, crosses `MARK_INSET_MM` (10 mm) in from two corners.               |
| `calibratedOffsets`            | `(current, { expected, measured, itemId? }) => LayoutOffsets`                 | A measured cross (or item) corrects the layout's (or the item's) shift.                                       |
| `chequeFields`                 | `(ChequeInput, { amountToWords, guard?, minorDigits? }) => LabelData`         | `amount` `#12.345,67#`, `amountInWords`, `currency`, `date` `14.11.2026`, `place`, `payee`.                   |
| `promissoryNoteFields`         | `(PromissoryNoteInput, { amountToWords, guard?, minorDigits? }) => LabelData` | A note's values; no due day is `AT_SIGHT` ("Görüldüğünde", TTK 777/2); a due day before the issue day throws. |
| `promissoryNoteTemplate`       | `() => LabelTemplate`                                                         | A whole note on blank A5 landscape with every element of TTK 776 and two signature boxes.                     |
| `kurusFigures`, `compactWords` | `(amount, minorDigits = 2)`, `(words)`                                        | `1234567` → `12.345,67`, JPY `(3750, 0)` → `3.750`, KWD `(3750, 3)` → `3,750`; `on iki bin` → `OnİkiBin`.     |

`amountToWords` is given the same amount, currency and minor digits as the figures, so the
number cannot differ; the currency in the words is the function's to get right (where figures
and words differ, the words prevail: TTK 676, by 778 and 818 for notes and cheques). The
amount is held in the currency's minor unit: pass `minorDigits` from `@handijitcom/tr-codes`'
`minorUnitOf(currency)` (JPY 0, KWD and `HAS-G` 3; default 2), or a JPY 3750 prints as
`37,50`. `@handijitcom/tr`'s `liraInWords` knows only TRY and always writes "lira": bind
it for TRY alone and refuse any other currency, as the example below does; a cheque or note in
another currency needs a words function that names that currency. Print a form only when `warnings` is empty: a cut amount
(`TEXT_TRUNCATED`) or a field the calibration moved off the form (`OUT_OF_BOUNDS`) is a spoilt
cheque.

### Message links (`@handijitcom/print`)

| Export            | Signature                                    | Notes                                                                                   |
| ----------------- | -------------------------------------------- | --------------------------------------------------------------------------------------- |
| `whatsAppChatUrl` | `(phone, text?, { countryCode? }) => string` | `https://wa.me/905321234567?text=…` (WhatsApp Help Center, "How to use click to chat"). |
| `smsUri`          | `(phone, body?, { countryCode? }) => string` | `sms:+905321234567?body=…` (RFC 5724).                                                  |

The number goes in international form (`+90…`, `0090…`; a national `0532…` only with
`countryCode`); anything else throws a `RangeError`. With `countryCode`, bare digits must
start with it: `532 123 45 67` with `"90"` throws instead of becoming +53 (Cuba). A number
typed in by hand is best normalised first (`@handijitcom/tr`'s `normalizePhone`) and passed
with its `+`. Text is percent-encoded UTF-8, every
RFC 3986 reserved character included. Both are for a QR code on a label or a receipt.

### Receipts (`@handijitcom/print`)

| Export                                              | Signature                                                   | Notes                                                                                                                                |
| --------------------------------------------------- | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `renderReceipt`                                     | `(receipt: Receipt, options: ReceiptOptions) => Uint8Array` | Blocks `text`, `pair`, `rule`, `feed`, `qr`, `barcode`; cut, feed and drawer kick at the end.                                        |
| `renderDrawerKick`                                  | `(pin: 2 \| 5 = 2) => Uint8Array`                           | Open the drawer without printing.                                                                                                    |
| `wrapReceiptText`                                   | `(text, width, measure?) => string[]`                       | Column wrapping.                                                                                                                     |
| `columnsFor`                                        | `(paperWidth: 58 \| 80) => number`                          | 32 or 48 columns.                                                                                                                    |
| `escpos`                                            | `EscPosCommands`                                            | Each command's bytes (`initialize`, `codeTable`, `bold`, `align`, `size`, `feed`, `cut`, `drawerKick`, `ean13`, `code128`, `qr`, …). |
| `EscPosBuilder`                                     | `class`                                                     | Chainable job builder; selects the code page first.                                                                                  |
| `CODE_PAGES`, `encodeCodePageText`, `printedLength` |                                                             | `pc857`, `wpc1254`, `pc437`; Turkish letters fall back without marks, `₺` becomes `TL`.                                              |

`ReceiptOptions`: `paperWidth` (58 or 80), `codePage`, `cut` (`"full"`, `"partial"`,
`"none"`), and optionally `codeTableNumber` (Epson's by default; Star and Citizen put PC857 on
8), `columns`, `feedLines` (4), `drawerPin` (2).

### Printers (`@handijitcom/print`, `@handijitcom/print/node`)

| Export                | Signature                                                         | Notes                                                                                                                           |
| --------------------- | ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `parseNetworkAddress` | `(address: string, defaultPort = 9100) => { host, port } \| null` | IPv4, host names, IPv6 with or without brackets.                                                                                |
| `RAW_PORT`            | `9100`                                                            |                                                                                                                                 |
| `PrinterError`        | `class`, `code: PrinterErrorCode`                                 | `UNREACHABLE`, `REFUSED`, `TIMEOUT`, `FAILED`; `INVALID_ADDRESS` is the caller's, for an address `parseNetworkAddress` refused. |
| `sendRaw` (`/node`)   | `(options: SendRawOptions) => Promise<void>`                      | `host`, `port` (9100), `data` (string as UTF-8, or bytes), `timeoutMs` (5000), `connect` (for tests).                           |
| `printerProblems`     | `(input: PrinterInput) => PrintProblem[]`                         | A printer's settings field by field, before saving (a form validates with it).                                                  |
| `labelTargetOf`       | `(printer: Printer, { css? }) => LabelTarget \| null`             | What `renderLabelPayload` needs for a printer (a page printer needs `css`); null for an ESC/POS receipt printer.                |

A `Printer` has `id`, `name`, `connection` (`"network"`, raw TCP, or `"driver"`), `address`
(`host[:port]`, or the system's printer name), `language` (`zpl`, `tspl`, `epl`, `escpos` for a
network printer; `page` for a driver printer), `media` (`label`, `receipt`, `sheet`), `dpi`
(203, 300, 600; EPL 203 or 300), `paper` (`widthMm`, `heightMm` — 0 for a receipt roll —,
`gapMm`), `codePage`, `direction`, `fallbackPrinterId`, `isDefault` (one per media), `status`
(`active`, `passive`), `createdAt`, `updatedAt`. `PrintProblem` codes: `NAME_REQUIRED`,
`INVALID_ADDRESS`, `ADDRESS_REQUIRED`, `LANGUAGE_NEEDS_NETWORK`, `LANGUAGE_NEEDS_DRIVER`,
`LANGUAGE_MEDIA_MISMATCH`, `INVALID_DPI`, `INVALID_PAPER`, `INVALID_CODE_PAGE`,
`FALLBACK_IS_ITSELF`, and from the store `FALLBACK_NOT_FOUND`, `INVALID_COUNT`.

### Electron (`@handijitcom/print/electron`)

| Export                 | Signature                                                                   | Notes                                                                                         |
| ---------------------- | --------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `PRINT_WINDOW_OPTIONS` | `BrowserWindowConstructorOptions`                                           | Hidden, sandboxed, no JavaScript, no Node.                                                    |
| `printHtmlToPdf`       | `(createWindow, { html, widthMm, heightMm }) => Promise<Uint8Array>`        | No printer margins (the document's `@page` sets its own); the window is destroyed afterwards. |
| `printHtmlSilently`    | `(createWindow, { html, deviceName?, widthMm, heightMm }) => Promise<void>` | No dialog; `PrinterError` `FAILED` with Electron's reason.                                    |
| `listSystemPrinters`   | `(webContents, { locale = "tr" }?) => Promise<SystemPrinter[]>`             | Sorted by the name to show, in Turkish order by default.                                      |
| `htmlDataUrl`          | `(html: string) => string`                                                  | A UTF-8 base64 `data:` URL.                                                                   |
| `measureHtmlHeight`    | `(createWindow, { html, widthMm }) => Promise<number>`                      | The page length a document takes on a roll of `widthMm`.                                      |
| `loadHtmlRoll`         | `(window, { html, widthMm }) => Promise<number>`                            | Loads a document into your own window at the roll's page and returns its length.              |

`heightMm: "content"` prints a receipt roll on one page exactly as long as its content: the
document is laid out for print between the roll's margins — the theme's for a roll it knows
(`receipt-80`: 3 mm top and bottom, 4 mm sides; `receipt-58`: 3 and 5 mm), none for another
width — and its height read through the DevTools protocol (`webContents.debugger`), so the
page's JavaScript stays off; the content's height is rounded up to a tenth of a millimetre with
1 mm to spare, between 10 mm and 5 m, and the page adds the top and bottom margins. The page's
`@page` rule (size and the roll's margins) is added after the document's styles. Records merged into one document (`hd-sheet`) print one to a
page, each page as long as the tallest of them. A window without a debugger,
or a protocol that fails, rejects with `PrinterError` `FAILED`.

### Print queue (`@handijitcom/print/sqlite`)

| Export                                                              | Signature                                  | Notes                                                                                                     |
| ------------------------------------------------------------------- | ------------------------------------------ | --------------------------------------------------------------------------------------------------------- |
| `migratePrintSchema`                                                | `(db, { transaction? }?) => { from, to }`  | `@handijitcom/data`'s module migration (`print_schema`), one step; idempotent; after `migrateDataTables`. |
| `printSchemaVersion`, `PRINT_SCHEMA_VERSION`, `PRINT_SCHEMA_V1_SQL` |                                            | The version in a file, the package's, the DDL.                                                            |
| `PRINT_TABLES`                                                      | `Record<string, TableDefinition>`          | The declarations the table registry reads.                                                                |
| `createPrintStore`                                                  | `(data: DataContext) => PrintStore`        | Printers and the queue over the host's data context (its transaction and clock).                          |
| `createPrintQueue`                                                  | `(store, send: PrintSender) => PrintQueue` | `drain()`: sends queued jobs one at a time, the fallback when a printer fails.                            |
| `PrintStoreError`                                                   | `class extends ServiceError`               | `NOT_FOUND`, `INVALID` (`fields`, `problems`), `WRONG_STATUS` (`details.reason`).                         |

`PrintStoreError` is `@handijitcom/data`'s `ServiceError` with the ORTAK §10 codes, so the data
process's bridge carries it to the screen: `message` is a Turkish sentence, `fields` holds one
`{ field, message }` per problem and `details.problems` the `PrintProblem` codes. `NOT_FOUND`:
no printer or job with that id, or no active default printer for the media (`details.media`).
`INVALID`: a printer's settings or a job's counts. `WRONG_STATUS`: `details.reason` is
`printer_passive`, `job_status` (with `details.status`), `not_claimed` (a printer job completed
before it was claimed) or `no_payload` (a retry of a job whose payload is gone).

`PrintStore`:

- printers: `listPrinters()`, `getPrinter(id)`, `savePrinter(input)` (adds without `id`,
  changes with one; the default mark moves within the media), `removePrinter(id)`,
  `choosePrinter(media)` (the active default), `rememberPaper(id, paper)` (the paper memory);
- jobs: `enqueue(input)`, `claimNext()`, `complete(id, { redirected? })`, `fail(id, error)`,
  `retry(id)`, `cancel(id)`, `recover()`, `getJob(id)`, `listJobs({ limit, before, status })`
  (newest first, keyset by id), `queueLength()`, `pruneJobs(before)`.

`enqueue` takes `kind` (`label`, `receipt`, `document`), `render(printer)` (called for the
job's printer and for its active fallback; with null for a PDF), `printerId` (absent: the
default printer of the kind's media; null: a PDF the host makes and `complete`s), `title`,
`labels`, `copies`, `template` (`doc-template`'s `{ id, revision }`), `origin`, `source`
(`{ type, id }`, ORTAK §2: `workorder.work_order`), `userId` (default the data context's user), `device` (a
phone that asked), `items` (what was printed, for a reprint). A job is `queued`, `printing`,
then `sent`, `redirected` (printed on the fallback), `failed` or `cancelled`; its payloads are
dropped once it is printed. `error` keeps a `PrinterErrorCode`, `INTERRUPTED` (the program
stopped while it printed: `recover()` never resends it by itself, the printer may have printed
it), `PRINTER_GONE`, `PRINTER_PASSIVE` or the sender's message.

| Table           | Class                | What                                                                                                  |
| --------------- | -------------------- | ----------------------------------------------------------------------------------------------------- |
| `print_printer` | auxiliary (yardımcı) | A printer of this installation: connection, language, media, paper in micrometres, fallback, default. |
| `print_job`     | auxiliary (yardımcı) | The queue and its history: what, where, for whom, its state, the payload until it is printed.         |
| `print_schema`  | auxiliary (yardımcı) | The tables' version.                                                                                  |

Both tables belong to the installation the printer is attached to: integer keys, never synced,
in the backup. Specification names (`specName` in `PRINT_TABLES`): `ad` → `name`, `baglanti` →
`connection`, `adres` → `address`, `dil` → `language`, `kagit_turu` → `media`, `cozunurluk` →
`dpi`, `kagit_genisligi` / `kagit_yuksekligi` / `etiket_araligi` → `width_um` / `height_um` /
`gap_um`, `yedek_yazici` → `fallback_printer_id`, `varsayilan` → `is_default`, `durum` →
`status`; `kuyruga_girme` → `queued_at`, `tur` → `kind`, `baslik` → `title`, `sablon_id` /
`sablon_surumu` → `template_id` / `template_revision`, `yazici_id` → `printer_id`, `kopya` →
`copies`, `kaynak` → `origin`, `kaynak_turu` / `kaynak_id` → `source_type` / `source_id`,
`kullanici` → `user_id`, `cihaz` → `device`, `basilanlar` → `items`, `icerik` → `payload`,
`deneme` → `attempts`, `hata` → `error`.

## Guides

### Labels in an Electron program

```ts
// main process
import { BrowserWindow } from "electron";
import {
  renderLabelsHtml,
  renderTspl,
  parseNetworkAddress,
} from "@handijitcom/print";
import {
  printHtmlSilently,
  printHtmlToPdf,
  PRINT_WINDOW_OPTIONS,
} from "@handijitcom/print/electron";
import { readDocumentCss, sendRaw } from "@handijitcom/print/node";

const createWindow = () => new BrowserWindow(PRINT_WINDOW_OPTIONS);
const css = readDocumentCss(); // once, at start

// A TSC printer on the network:
const address = parseNetworkAddress("192.168.1.41");
if (address !== null) {
  await sendRaw({
    ...address,
    data: renderTspl(template, pages, { dpi: 203, gapMm: 3 }),
  });
}

// A printer with a driver, or a PDF to save:
const html = renderLabelsHtml(template, pages, { css });
await printHtmlSilently(createWindow, {
  html,
  deviceName: "Brother_QL_800",
  widthMm: 62,
  heightMm: 29,
});
const pdf = await printHtmlToPdf(createWindow, {
  html,
  widthMm: 62,
  heightMm: 29,
});
```

The renderer shows `renderLabelSvg(template, data).svg` as a preview (through IPC, or by
importing the pure entry directly: it has no Node in it).

### A GS1 lot label through the print queue

```ts
// data process
import {
  labelTargetOf,
  renderLabelPayload,
  type LabelTemplate,
} from "@handijitcom/print";
import {
  createPrintStore,
  migratePrintSchema,
} from "@handijitcom/print/sqlite";
import { readDocumentCss } from "@handijitcom/print/node";

migratePrintSchema(db); // in the program's migration chain
const store = createPrintStore(data); // data: @handijitcom/data's context
const css = readDocumentCss(); // once; the stylesheet a page printer's job inlines
store.recover(); // once, when the file opens

const lot: LabelTemplate = {
  widthMm: 60,
  heightMm: 40,
  items: [
    {
      id: "gs1",
      type: "barcode",
      x: 2,
      y: 2,
      width: 56,
      height: 18,
      symbology: "gs1-128",
      value: "(01){gtin}(10){lot}(17){expiry}",
      showText: true,
    },
    {
      id: "dm",
      type: "datamatrix",
      x: 2,
      y: 22,
      width: 16,
      height: 16,
      value: "(01){gtin}(10){lot}(17){expiry}",
      gs1: true,
    },
  ],
};
const pages = [
  {
    data: { gtin: "08690001000011", lot: "L24A", expiry: "270101" },
    copies: 12,
  },
];
store.enqueue({
  kind: "label",
  title: "Lot etiketi",
  render: (printer) =>
    renderLabelPayload(
      lot,
      pages,
      (printer && labelTargetOf(printer, { css })) ?? { language: "page", css }
    ),
  labels: 1,
  copies: 12,
});

// main process: the sender, then a drain after each job and once at start
import { createPrintQueue } from "@handijitcom/print/sqlite";
import { parseNetworkAddress } from "@handijitcom/print";
import { printHtmlSilently } from "@handijitcom/print/electron";
import { sendRaw } from "@handijitcom/print/node";

const queue = createPrintQueue(store, async (printer, payload) => {
  if (payload.kind === "raw") {
    const address = parseNetworkAddress(printer.address);
    if (address === null) throw new Error("INVALID_ADDRESS");
    await sendRaw({ ...address, data: payload.data });
  } else {
    await printHtmlSilently(createWindow, {
      html: payload.html,
      deviceName: printer.address,
      widthMm: payload.widthMm,
      heightMm: payload.heightMm,
    });
  }
});
await queue.drain();
```

For an engine's migration chain, `PRINT_MODULE` (same entry) declares the module as
`@handijitcom/engine-kit`'s `defineEngineModule` takes it: `print`, layer `infrastructure`, its
tables and steps, nothing before it but `data` and `enginekit`.

The store runs where the database is open; in a program whose data process is not the main
process, the sender crosses to the main process for driver printers.

### A receipt

```ts
import { renderReceipt } from "@handijitcom/print";
import { sendRaw } from "@handijitcom/print/node";

const bytes = renderReceipt(
  {
    blocks: [
      {
        type: "text",
        text: "HAN DİJİT",
        align: "center",
        bold: true,
        size: "large",
      },
      { type: "rule", char: "=" },
      { type: "pair", left: "Kurşun kalem × 2", right: "25,00 ₺" },
      { type: "pair", left: "TOPLAM", right: "25,00 ₺", bold: true },
      { type: "qr", data: "https://www.handijit.com/f/0001" },
    ],
    openDrawer: true,
  },
  { paperWidth: 80, codePage: "pc857", cut: "partial" }
);
await sendRaw({ host: "192.168.1.50", data: bytes });
```

### A cheque on a bank's leaf, calibrated

```ts
import {
  calibratedOffsets,
  calibrationTemplate,
  chequeFields,
  renderFormPage,
} from "@handijitcom/print";
import type { LabelTemplate, LayoutOffsets } from "@handijitcom/print";
import { liraInWords } from "@handijitcom/tr";
import { minorUnitOf } from "@handijitcom/tr-codes";

// liraInWords knows only TRY ("lira"): a EUR or USD cheque must not get lira words.
const tryWords = (amount: number, currency: string): string => {
  if (currency !== "TRY") {
    throw new RangeError(
      `no amount in words for ${currency}; write a words function for it`
    );
  }
  return liraInWords(amount);
};

// The leaf of one bank, measured once: where the drawer's fields go.
const leaf: LabelTemplate = {
  widthMm: 170,
  heightMm: 80,
  items: [
    {
      id: "date",
      type: "text",
      x: 130,
      y: 10,
      width: 35,
      height: 6,
      text: "{date}",
      fontSize: 10,
      bold: false,
      align: "left",
      maxLines: 1,
    },
    {
      id: "payee",
      type: "text",
      x: 30,
      y: 22,
      width: 100,
      height: 6,
      text: "{payee}",
      fontSize: 10,
      bold: false,
      align: "left",
      maxLines: 1,
    },
    {
      id: "words",
      type: "text",
      x: 30,
      y: 32,
      width: 135,
      height: 12,
      text: "{amountInWords}",
      fontSize: 9,
      bold: false,
      align: "left",
      maxLines: 2,
    },
    {
      id: "amount",
      type: "text",
      x: 125,
      y: 46,
      width: 40,
      height: 6,
      text: "{amount}",
      fontSize: 10,
      bold: true,
      align: "right",
      maxLines: 1,
    },
  ],
};

// Calibration: print the test page, measure the top left cross from the leaf's edges.
let offsets: LayoutOffsets = { xMm: 0, yMm: 0 };
const testPage = calibrationTemplate(leaf, offsets);
// … print testPage.template with renderFormPage, the user measures 11.5 mm and 9.2 mm …
offsets = calibratedOffsets(offsets, {
  expected: testPage.marks[0]!,
  measured: { xMm: 11.5, yMm: 9.2 },
}); // { xMm: -1.5, yMm: 0.8 }: saved for this leaf and this printer

const page = renderFormPage(
  leaf,
  chequeFields(
    {
      amount: 1234567,
      currency: "TRY",
      date: "2026-11-14",
      place: "İstanbul",
      payee: "Deniz Yapı Ltd. Şti.",
    },
    { amountToWords: tryWords, minorDigits: minorUnitOf("TRY") }
  ),
  { offsets, css } // css: readDocumentCss() of @handijitcom/print/node
);
if (page.warnings.length === 0) {
  // printHtmlSilently(createWindow, { html: page.html, widthMm: page.widthMm, heightMm: page.heightMm, deviceName })
}
```

## Semantics

| Input                                                           | Behaviour                                                                                                                |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| A value a symbology cannot carry                                | `BarcodeError` from the encoder; in a label, an `INVALID_VALUE` warning and no symbol.                                   |
| An unknown symbology or QR level (at run time)                  | `TypeError`; `layoutLabel` does not swallow it.                                                                          |
| A field the data lacks, or `{constructor}` / `{__proto__}`      | Empty text.                                                                                                              |
| A control character in label text                               | Dropped from SVG/HTML and TSPL (a line break would start a new TSPL command); ZPL `^`, `~`, `_` become hex escapes.      |
| A control character in receipt text                             | Dropped (a stray ESC must not become a command).                                                                         |
| A character the code page lacks                                 | Turkish letters without marks, typographic punctuation as ASCII, `₺` as `TL`, `€` as `EUR`, else `?`.                    |
| `copies` fractional, 0, negative or `NaN`                       | Rounded down; pages without a copy are left out.                                                                         |
| `dpi` 0, negative or absent                                     | No snapping to printer dots.                                                                                             |
| `timeoutMs` not a positive delay of at most 2^31 − 1 ms         | 5000 ms.                                                                                                                 |
| Numbers out of an ESC/POS command's range                       | Clamped to it.                                                                                                           |
| An image whose `src` is not a PNG/JPEG/GIF/WebP data URL        | Left out of SVG/HTML; its bitmap still prints on thermal printers.                                                       |
| A scanned code `parseGs1` cannot read                           | `{ ok: false, error }` with the reason and the position; it never throws.                                                |
| A GS1 element repeated with the same value                      | Read once; with a different value, `DUPLICATE_AI`. Printing refuses any repeat (`INVALID_COMBINATION`).                  |
| A GS1 date with day `00`                                        | The month's last day, `endOfMonth: true`.                                                                                |
| A Data Matrix text outside ISO 8859-1                           | `BarcodeError` `INVALID_CHARACTERS` (the symbol has no ECI here).                                                        |
| EPL text wider than its box                                     | A smaller fixed-pitch font, then the last characters cut.                                                                |
| A job whose printer was deleted or made passive                 | Fails when claimed (`PRINTER_GONE`, `PRINTER_PASSIVE`); the next job is taken.                                           |
| The program stops while a job prints                            | `recover()` marks it `failed` (`INTERRUPTED`); `retry` sends it again when the user asks.                                |
| A calibration with a shift past 50 mm, `NaN` or an unknown item | `RangeError` from `offsetTemplate`, `renderFormPage`, `calibrationTemplate`; `layoutOffsetsProblems` names each.         |
| A cheque or note amount of 0, negative or fractional            | `RangeError`; a day not on the calendar, a note due before its issue day, too.                                           |
| A phone number not in international form                        | `RangeError` from `whatsAppChatUrl` and `smsUri`; a national number needs `countryCode`, bare digits must start with it. |

## Bundle size

Measured by `npm run size` (unminified, with source maps beside):

| File                 | Raw       | Gzip     | Brotli   |
| -------------------- | --------- | -------- | -------- |
| `build/index.mjs`    | 162.57 kB | 47.51 kB | 39.98 kB |
| `build/index.cjs`    | 164.48 kB | 47.74 kB | 40.21 kB |
| `build/node.mjs`     | 4.47 kB   | 1.88 kB  | 1.59 kB  |
| `build/node.cjs`     | 4.91 kB   | 2.03 kB  | 1.74 kB  |
| `build/electron.mjs` | 9.75 kB   | 3.46 kB  | 2.94 kB  |
| `build/electron.cjs` | 9.96 kB   | 3.50 kB  | 2.98 kB  |
| `build/sqlite.mjs`   | 33.93 kB  | 9.63 kB  | 8.37 kB  |
| `build/sqlite.cjs`   | 34.15 kB  | 9.65 kB  | 8.40 kB  |

| Entry                         | ESM                  | CJS                  | Types                            |
| ----------------------------- | -------------------- | -------------------- | -------------------------------- |
| `@handijitcom/print`          | `build/index.mjs`    | `build/index.cjs`    | `build/index.d.mts` / `.d.ts`    |
| `@handijitcom/print/node`     | `build/node.mjs`     | `build/node.cjs`     | `build/node.d.mts` / `.d.ts`     |
| `@handijitcom/print/electron` | `build/electron.mjs` | `build/electron.cjs` | `build/electron.d.mts` / `.d.ts` |
| `@handijitcom/print/sqlite`   | `build/sqlite.mjs`   | `build/sqlite.cjs`   | `build/sqlite.d.mts` / `.d.ts`   |

There is no `<script>` (UMD) build: the package is for programs with a bundler.

## TypeScript

Types ship with the package, one declaration per entry and format. `LabelItem`, `Primitive`,
`Barcode`, `ReceiptBlock`, `LabelPayload` and `ParseGs1Result` are discriminated unions
(`type`, `kind`, `symbology`, `ok`), so a `switch` narrows them. `PrintWindow` and
`PrinterSource` are the parts of Electron's `BrowserWindow` and `WebContents` the helpers use,
so a `BrowserWindow` fits and the package needs no Electron types.

## FAQ and troubleshooting

**The silent print or the PDF fails with `ERR_FAILED (-2)` when no window is open.** Electron
quits by default when its last window closes, and the print window is a window: destroying it
starts the quit. A program normally has its main window open; a script or a tray-only program
handles `app.on("window-all-closed", …)`.

**Why no CSP `<meta>` in the HTML?** Chromium fails to load a `data:` document that carries
one. The document has no script and no outside resource, and the window
runs with JavaScript off.

**Turkish letters print as other glyphs.** The printer's table number for the code page
differs from Epson's: pass `codeTableNumber` (Star and Citizen use 8 for PC857), or use
`wpc1254`.

**`instanceof PrinterError` is false.** Import `PrinterError` from `@handijitcom/print` (and
`PrintStoreError` from `@handijitcom/print/sqlite`) and load all entries the same way (all
`import` or all `require`): the node, electron and sqlite entries throw the pure entry's
classes, and an ES module and a CommonJS copy of one are two classes.

**A label prints with a serif face, or a roll page is blank at the edges.** The page has no
stylesheet: pass `css: readDocumentCss()`. A roll of a width the theme does not know (not 80 or
58 mm) prints without margins.

**A lot and date code reads as two scans, or loses its lot.** A scanner in keyboard mode types
the GS between elements as Ctrl+]; a scan detector that takes it for a shortcut ends the read
there. Set the scanner to send its symbology identifier, or have the detector pass GS on.

## Migrating from @handijit/print 0.3

`@handijitcom/print` 1.0.0 is `@handijit/print` 0.3.2 rebuilt under the new scope. Encoders, GS1
parsing, label layout, SVG drawing, ZPL, TSPL, EPL and ESC/POS output are unchanged.

| 0.3                                                                 | 1.0                                                                                                 |
| ------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `@handijit/print`, peer `@handijit/data` 0.9                        | `@handijitcom/print`, peers `@handijitcom/document-theme`, `@handijitcom/ui`, `@handijitcom/data` 2 |
| `LABEL_PRESETS`, `LabelPreset`                                      | `PAPERS` and `LABEL_GAP_MM` of `@handijitcom/document-theme`                                        |
| `stockLabelTemplate("40x30", stock)`                                | `stockLabelTemplate("label-40x30", stock)`                                                          |
| `renderLabelsHtml(template, pages, { dpi? })`                       | `renderLabelsHtml(template, pages, { css, dpi? })`: the theme's stylesheet and classes              |
| `renderFormPage(template, data, options?)`                          | `options.css` is required                                                                           |
| `labelTargetOf(printer)`, `{ language: "page" }`                    | `labelTargetOf(printer, { css })`, `{ language: "page", css }`                                      |
| SVG text in `Arial, Helvetica, sans-serif`                          | the theme's body face, barcode digits in its mono face                                              |
| A roll printed at `"content"` length edge to edge                   | between the theme's roll margins (80 and 58 mm)                                                     |
| `PrintStoreError` from `@handijit/print`, `extends Error`           | from `@handijitcom/print/sqlite`, `extends ServiceError`; Turkish `message`, `fields`, `details`    |
| codes `PRINTER_PASSIVE`, `WRONG_STATE`                              | `WRONG_STATUS` with `details.reason`                                                                |
| `takeLegacyPrinting`, `importLegacyPrinting` (Stok Takip 1.x files) | removed: no program has old files                                                                   |
| `PrintProblemCode` `PAYLOAD_REQUIRED` (never raised)                | removed                                                                                             |

## Contributing

```sh
npm install
npm run verify # lint, architecture, typecheck, tests (100 % coverage), build, build checks, size, package lint, tarball smoke test
```

270 tests, 100 % coverage of statements, branches, functions and lines. Tool settings come
from `@handijitcom/config` (library preset, four layers: `index`, `node`, `electron`, `sqlite`).
`__tests__/fixtures/datamatrix-archive.json` holds hashes of the Data Matrix symbols
`@handijit/print` 0.3.2 drew (they matched bwip-js); change it only for a deliberate change of
output, which is a major version. Nothing here starts Electron: the Electron entry is tested
with fake windows, and a program's own smoke test prints for real.

## Releasing

Update `CHANGELOG.md` (a `## [<version>] - <date>` section), bump the version
(`npm version patch|minor|major`), push to `master`. `.github/workflows/publish.yml` runs every
check, then publishes with the repository's `NPM_ACCESS_TOKEN` secret and `--provenance`, tags
`v<version>` and creates the GitHub Release. A push that does not bump the version skips the
release.

## License

[MIT](./LICENSE)
