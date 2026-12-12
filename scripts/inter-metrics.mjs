// Derives the Inter advance widths `lib/shared/label/text-metrics.ts` lays HTML and PDF labels out
// with, from the font files @handijitcom/ui ships (the theme's body face): `hmtx` gives the
// regular (wght 400) widths, `HVAR` the bold (wght 700) ones. Prints the two tables in
// thousandths of an em. Run it after a @handijitcom/ui update that changes the fonts:
// `node scripts/inter-metrics.mjs`.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { brotliDecompressSync } from "node:zlib";

// The characters the table covers: printable ASCII, then the extra characters below. Anything
// else is measured by its base letter (NFD) or the fallback.
const EXTRA = "ı…–—‘’“”•°×€₺";
const CHARACTERS = [
  ...Array.from({ length: 95 }, (_, index) => String.fromCharCode(32 + index)),
  ...EXTRA,
];
const BOLD = 700;

// WOFF2's known table tags, by index (WOFF2 specification, 5.1).
// ("_" stands for the space that pads a three-letter tag.)
const KNOWN_TAGS =
  "cmap head hhea hmtx maxp name OS/2 post cvt_ fpgm glyf loca prep CFF_ VORG EBDT EBLC gasp hdmx kern LTSH PCLT VDMX vhea vmtx BASE GDEF GPOS GSUB EBSC JSTF MATH CBDT CBLC COLR CPAL SVG_ sbix acnt avar bdat bloc bsln cvar fdsc feat fmtx fvar gvar hsty just lcar mort morx opbd prop trak Zapf Silf Glat Gloc Feat Sill"
    .split(" ")
    .map((tag) => tag.replace("_", " "));

/** The tables of a WOFF2 file, untransformed where this script reads them. */
const readWoff2 = (file) => {
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
  const tableCount = view.getUint16(12);
  const compressedSize = view.getUint32(20);
  let offset = 48;
  const base128 = () => {
    let value = 0;
    for (let i = 0; i < 5; i += 1) {
      const byte = view.getUint8(offset++);
      value = value * 128 + (byte & 0x7f);
      if ((byte & 0x80) === 0) return value;
    }
    throw new Error("bad UIntBase128");
  };
  const entries = [];
  for (let i = 0; i < tableCount; i += 1) {
    const flags = view.getUint8(offset++);
    let tag = KNOWN_TAGS[flags & 0x3f];
    if ((flags & 0x3f) === 63) {
      tag = String.fromCharCode(...file.subarray(offset, offset + 4));
      offset += 4;
    }
    const version = flags >> 6;
    const length = base128();
    const transformed =
      tag === "glyf" || tag === "loca" ? version === 0 : version !== 0;
    entries.push({
      tag,
      transformed,
      length: transformed ? base128() : length,
    });
  }
  const data = brotliDecompressSync(
    file.subarray(offset, offset + compressedSize)
  );
  const tables = {};
  let position = 0;
  for (const { tag, transformed, length } of entries) {
    tables[tag] = {
      transformed,
      bytes: data.subarray(position, position + length),
    };
    position += length;
  }
  return tables;
};

const viewOf = ({ bytes }) =>
  new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

/** Unicode code point to glyph id, from the format 4 or 12 subtable of `cmap`. */
const readCmap = (table) => {
  const view = viewOf(table);
  const map = new Map();
  const count = view.getUint16(2);
  for (let i = 0; i < count; i += 1) {
    const start = view.getUint32(4 + i * 8 + 4);
    const format = view.getUint16(start);
    if (format === 12) {
      const groups = view.getUint32(start + 12);
      for (let g = 0; g < groups; g += 1) {
        const at = start + 16 + g * 12;
        const first = view.getUint32(at);
        const last = view.getUint32(at + 4);
        const glyph = view.getUint32(at + 8);
        for (let code = first; code <= last; code += 1)
          map.set(code, glyph + code - first);
      }
    } else if (format === 4) {
      const segments = view.getUint16(start + 6) / 2;
      const ends = start + 14;
      const starts = ends + segments * 2 + 2;
      const deltas = starts + segments * 2;
      const ranges = deltas + segments * 2;
      for (let s = 0; s < segments; s += 1) {
        const first = view.getUint16(starts + s * 2);
        const last = view.getUint16(ends + s * 2);
        const delta = view.getInt16(deltas + s * 2);
        const range = view.getUint16(ranges + s * 2);
        for (let code = first; code <= last && code !== 0xffff; code += 1) {
          let glyph;
          if (range === 0) glyph = (code + delta) & 0xffff;
          else {
            const at = ranges + s * 2 + range + (code - first) * 2;
            glyph = view.getUint16(at);
            if (glyph !== 0) glyph = (glyph + delta) & 0xffff;
          }
          if (!map.has(code)) map.set(code, glyph);
        }
      }
    }
  }
  return map;
};

/** The normalized coordinate of `wght`, through `avar` when the font has one. */
const normalizedWeight = (tables, weight) => {
  const fvar = viewOf(tables.fvar);
  const axesAt = fvar.getUint16(4);
  const axisCount = fvar.getUint16(8);
  const axisSize = fvar.getUint16(10);
  let axisIndex = -1;
  let coordinate = 0;
  for (let i = 0; i < axisCount; i += 1) {
    const at = axesAt + i * axisSize;
    if (fvar.getUint32(at) !== 0x77676874) continue; // "wght"
    axisIndex = i;
    const min = fvar.getInt32(at + 4) / 65536;
    const standard = fvar.getInt32(at + 8) / 65536;
    const max = fvar.getInt32(at + 12) / 65536;
    coordinate =
      weight >= standard
        ? (weight - standard) / (max - standard)
        : (weight - standard) / (standard - min);
  }
  if (tables.avar === undefined) return { axisIndex, axisCount, coordinate };
  const avar = viewOf(tables.avar);
  let at = 8;
  for (let i = 0; i < axisCount; i += 1) {
    const pairs = avar.getUint16(at);
    const points = Array.from({ length: pairs }, (_, p) => [
      avar.getInt16(at + 2 + p * 4) / 16384,
      avar.getInt16(at + 4 + p * 4) / 16384,
    ]);
    at += 2 + pairs * 4;
    if (i !== axisIndex) continue;
    for (let p = 1; p < points.length; p += 1) {
      const [fromA, toA] = points[p - 1];
      const [fromB, toB] = points[p];
      if (coordinate <= fromB) {
        coordinate =
          toA + ((coordinate - fromA) / (fromB - fromA)) * (toB - toA);
        break;
      }
    }
  }
  return { axisIndex, axisCount, coordinate };
};

/** The `HVAR` delta of every glyph's advance at the normalized weight. */
const advanceDeltas = (tables, axis) => {
  const hvar = viewOf(tables.HVAR);
  const storeAt = hvar.getUint32(4);
  const mapAt = hvar.getUint32(8);
  const regionsAt = storeAt + hvar.getUint32(storeAt + 2);
  const dataCount = hvar.getUint16(storeAt + 6);
  const regionAxes = hvar.getUint16(regionsAt);
  const regionCount = hvar.getUint16(regionsAt + 2);
  const scalars = Array.from({ length: regionCount }, (_, r) => {
    let scalar = 1;
    for (let a = 0; a < regionAxes; a += 1) {
      const at = regionsAt + 4 + (r * regionAxes + a) * 6;
      const start = hvar.getInt16(at) / 16384;
      const peak = hvar.getInt16(at + 2) / 16384;
      const end = hvar.getInt16(at + 4) / 16384;
      const value = a === axis.axisIndex ? axis.coordinate : 0;
      if (peak === 0 || value === peak) continue;
      if (value <= start || value >= end) return 0;
      scalar *=
        value < peak
          ? (value - start) / (peak - start)
          : (end - value) / (end - peak);
    }
    return scalar;
  });
  const sets = Array.from({ length: dataCount }, (_, d) => {
    const at = storeAt + hvar.getUint32(storeAt + 8 + d * 4);
    const itemCount = hvar.getUint16(at);
    const wordField = hvar.getUint16(at + 2);
    const longWords = (wordField & 0x8000) !== 0;
    const wordCount = wordField & 0x7fff;
    const regionIndexCount = hvar.getUint16(at + 4);
    const regions = Array.from({ length: regionIndexCount }, (_, i) =>
      hvar.getUint16(at + 6 + i * 2)
    );
    const rowSize =
      wordCount * (longWords ? 4 : 2) +
      (regionIndexCount - wordCount) * (longWords ? 2 : 1);
    const rowsAt = at + 6 + regionIndexCount * 2;
    return Array.from({ length: itemCount }, (_, item) => {
      let cursor = rowsAt + item * rowSize;
      let delta = 0;
      regions.forEach((region, i) => {
        let value;
        if (i < wordCount) {
          value = longWords ? hvar.getInt32(cursor) : hvar.getInt16(cursor);
          cursor += longWords ? 4 : 2;
        } else {
          value = longWords ? hvar.getInt16(cursor) : hvar.getInt8(cursor);
          cursor += longWords ? 2 : 1;
        }
        delta += value * scalars[region];
      });
      return delta;
    });
  });
  return (glyph) => {
    if (mapAt === 0) return sets[0][glyph];
    const format = hvar.getUint8(mapAt);
    const entryFormat = hvar.getUint8(mapAt + 1);
    const count =
      format === 0 ? hvar.getUint16(mapAt + 2) : hvar.getUint32(mapAt + 2);
    const entriesAt = mapAt + (format === 0 ? 4 : 6);
    const size = ((entryFormat & 0x30) >> 4) + 1;
    const innerBits = (entryFormat & 0x0f) + 1;
    const at = entriesAt + Math.min(glyph, count - 1) * size;
    let entry = 0;
    for (let b = 0; b < size; b += 1)
      entry = entry * 256 + hvar.getUint8(at + b);
    return sets[Math.floor(entry / 2 ** innerBits)][entry % 2 ** innerBits];
  };
};

const fontWidths = (path) => {
  const tables = readWoff2(readFileSync(path));
  const unitsPerEm = viewOf(tables.head).getUint16(18);
  const metricCount = viewOf(tables.hhea).getUint16(34);
  const hmtx = viewOf(tables.hmtx);
  // A transformed hmtx starts with a flags byte, then the advances as in the plain table.
  const advancesAt = tables.hmtx.transformed ? 1 : 0;
  const advanceStep = tables.hmtx.transformed ? 2 : 4;
  const advance = (glyph) =>
    hmtx.getUint16(advancesAt + Math.min(glyph, metricCount - 1) * advanceStep);
  const cmap = readCmap(tables.cmap);
  const delta = advanceDeltas(tables, normalizedWeight(tables, BOLD));
  return (char) => {
    const glyph = cmap.get(char.codePointAt(0));
    if (glyph === undefined) return undefined;
    return {
      regular: advance(glyph) / unitsPerEm,
      bold: (advance(glyph) + delta(glyph)) / unitsPerEm,
    };
  };
};

const fonts = join(
  dirname(
    createRequire(import.meta.url).resolve("@handijitcom/ui/package.json")
  ),
  "build/design/fonts"
);
const lookups = [
  fontWidths(join(fonts, "inter-latin-wght-normal.woff2")),
  fontWidths(join(fonts, "inter-latin-ext-wght-normal.woff2")),
];
const widthOf = (char) => {
  for (const lookup of lookups) {
    const width = lookup(char);
    if (width !== undefined) return width;
  }
  throw new Error(`Inter has no glyph for "${char}"`);
};

const thousandths = (value) => Math.round(value * 1000);
const regular = CHARACTERS.map((char) => thousandths(widthOf(char).regular));
const bold = CHARACTERS.map((char) => thousandths(widthOf(char).bold));
console.log(`characters: ${JSON.stringify(CHARACTERS.join(""))}`);
console.log(`regular: ${regular.join(" ")}`);
console.log(`bold: ${bold.join(" ")}`);
for (const char of "ÇĞİÖŞÜçğöşü") {
  const base = char.normalize("NFD")[0];
  const same =
    thousandths(widthOf(char).regular) === thousandths(widthOf(base).regular) &&
    thousandths(widthOf(char).bold) === thousandths(widthOf(base).bold);
  console.log(`${char} as wide as ${base}: ${same}`);
}
