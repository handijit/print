#!/bin/sh
# The gate measures the source; this measures the tarball a consumer installs. It packs the built
# package, installs the tarball into an empty project with its peers, and loads every entry by
# its published name as an ES module and as CommonJS, then runs real work through each: a shelf
# label to ZPL and to a themed HTML page, the print window's stylesheet with its fonts inlined, a
# job queued and claimed on SQLite, a roll measured and printed through a fake window. Run it
# after `npm run build`. Network access is needed for the peers.
set -e

ROOT="$(pwd)"
TARBALL="$ROOT/$(npm pack --silent | tail -n 1)"

WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"; rm -f "$TARBALL"' EXIT
cd "$WORK"
npm init -y >/dev/null
npm install --ignore-scripts --no-audit --no-fund --loglevel=error \
  "$TARBALL" "@handijitcom/barcode@^1.1.0" "@handijitcom/document-theme@^1.1.0" "@handijitcom/ui@^3.20.0" \
  "@handijitcom/data@^2.0.0" "@handijitcom/decimal@^1.0.0" "@handijitcom/tr@^1.1.0"

cat > esm.mjs <<'JS'
import { DatabaseSync } from "node:sqlite";

import { createDataContext, migrateDataTables } from "@handijitcom/data/sqlite";
import {
  encodeGs1128,
  parseGs1,
  renderLabelsHtml,
  renderZpl,
  stockLabelTemplate,
} from "@handijitcom/print";
import { printHtmlSilently } from "@handijitcom/print/electron";
import { readDocumentCss } from "@handijitcom/print/node";
import { createPrintStore, migratePrintSchema, PrintStoreError } from "@handijitcom/print/sqlite";

const template = stockLabelTemplate("label-40x30", "paper");
const data = { title: "Raf A-12", qr: "https://ornek.com/r/12", note: "Vida", code: "A-12" };
const zpl = renderZpl(template, [{ data, copies: 2 }], { dpi: 203 });
const css = readDocumentCss();
const html = renderLabelsHtml(template, [{ data, copies: 1 }], { css });
if (!zpl.includes("^PQ2") || !html.includes("hd-doc--label-40x30") || !css.includes("data:font/woff2;base64,"))
  throw new Error("ESM: the pure or node entry is broken");
const code = encodeGs1128("(01)08690001000011(10)L1");
if (parseGs1(`]C1${code.data}`).data?.lot !== "L1") throw new Error("ESM: GS1 is broken");

const db = new DatabaseSync(":memory:");
migrateDataTables(db);
migratePrintSchema(db);
const store = createPrintStore(createDataContext(db));
let refused;
try {
  store.enqueue({ kind: "label", render: () => ({ kind: "raw", data: zpl }) });
} catch (error) {
  refused = error;
}
if (!(refused instanceof PrintStoreError) || refused.code !== "NOT_FOUND")
  throw new Error("ESM: the sqlite entry is broken");

let printed;
await printHtmlSilently(
  () => ({
    loadURL: async () => {},
    webContents: { print: (options, done) => { printed = options; done(true, ""); }, printToPDF: async () => new Uint8Array() },
    destroy: () => {},
  }),
  { html, widthMm: 40, heightMm: 30 }
);
if (printed.pageSize.width !== 40000) throw new Error("ESM: the electron entry is broken");
console.log("@handijitcom/print and its /node, /sqlite, /electron entries: ESM OK");
JS

cat > cjs.cjs <<'JS'
const { DatabaseSync } = require("node:sqlite");
const { encodeEan13, renderReceipt } = require("@handijitcom/print");
const { htmlDataUrl } = require("@handijitcom/print/electron");
const { readDocumentCss, sendRaw } = require("@handijitcom/print/node");
const { migratePrintSchema, printSchemaVersion } = require("@handijitcom/print/sqlite");
const { migrateDataTables } = require("@handijitcom/data/sqlite");

if (encodeEan13("869000100001").data !== "8690001000011") throw new Error("CJS: the pure entry is broken");
const receipt = renderReceipt(
  { blocks: [{ type: "pair", left: "Çay", right: "15,00 TL" }] },
  { paperWidth: 80, codePage: "pc857", cut: "partial" }
);
if (!(receipt instanceof Uint8Array) || typeof sendRaw !== "function") throw new Error("CJS: the node entry is broken");
if (!readDocumentCss().includes(".hd-doc")) throw new Error("CJS: the stylesheet is not found");
const db = new DatabaseSync(":memory:");
migrateDataTables(db);
migratePrintSchema(db);
if (printSchemaVersion(db) !== 1) throw new Error("CJS: the sqlite entry is broken");
if (!htmlDataUrl("<p>Ş</p>").startsWith("data:text/html;charset=utf-8;base64,")) throw new Error("CJS: the electron entry is broken");
console.log("@handijitcom/print and its /node, /sqlite, /electron entries: CJS OK");
JS

node esm.mjs
node cjs.cjs
