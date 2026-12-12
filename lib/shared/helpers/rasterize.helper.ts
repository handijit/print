import type { MonoBitmap, Primitive } from "../../types/label";
import { mmToDots } from "../label/units.constants";
import { at } from "./at.helper";

/** A drawing as rows of printer dots, placed at a dot position. */
type Raster = {
  width: number;
  height: number;
  rows: boolean[][];
  x: number;
  y: number;
};

const decodeBase64 = (data: string): Uint8Array =>
  Uint8Array.from(atob(data), (char) => char.charCodeAt(0));

/** Black pixel test of a packed bitmap; bytes missing from short data read as white. */
const bitmapPixel = (
  bitmap: MonoBitmap,
  bytes: Uint8Array,
  x: number,
  y: number
): boolean => {
  const rowBytes = Math.ceil(bitmap.width / 8);
  const byte = bytes[y * rowBytes + (x >> 3)] ?? 0;
  return ((byte >> (7 - (x & 7))) & 1) === 1;
};

/**
 * A QR matrix scaled by its module, or an image fitted to its box (aspect kept, centred), as
 * rows of dots for a thermal printer's graphic commands. Null for an image without a bitmap.
 */
const rasterize = (
  primitive: Extract<Primitive, { kind: "matrix" | "image" }>,
  dpi: number
): Raster | null => {
  const dots = (mm: number): number => mmToDots(mm, dpi);
  if (primitive.kind === "matrix") {
    const module = Math.max(1, dots(primitive.module));
    const rows: boolean[][] = [];
    for (const row of primitive.cells) {
      const line = row.flatMap((cell) => new Array<boolean>(module).fill(cell));
      for (let repeat = 0; repeat < module; repeat += 1) rows.push(line);
    }
    return {
      width: at(primitive.cells, 0).length * module,
      height: rows.length,
      rows,
      x: dots(primitive.x),
      y: dots(primitive.y),
    };
  }
  const { bitmap } = primitive;
  if (bitmap === null || bitmap.width <= 0 || bitmap.height <= 0) return null;
  const bytes = decodeBase64(bitmap.data);
  const boxWidth = dots(primitive.width);
  const boxHeight = dots(primitive.height);
  const scale = Math.min(boxWidth / bitmap.width, boxHeight / bitmap.height);
  const width = Math.max(1, Math.floor(bitmap.width * scale));
  const height = Math.max(1, Math.floor(bitmap.height * scale));
  const rows: boolean[][] = [];
  for (let y = 0; y < height; y += 1) {
    const sourceY = Math.min(bitmap.height - 1, Math.floor(y / scale));
    const row: boolean[] = [];
    for (let x = 0; x < width; x += 1) {
      const sourceX = Math.min(bitmap.width - 1, Math.floor(x / scale));
      row.push(bitmapPixel(bitmap, bytes, sourceX, sourceY));
    }
    rows.push(row);
  }
  return {
    width,
    height,
    rows,
    x: dots(primitive.x) + Math.floor((boxWidth - width) / 2),
    y: dots(primitive.y) + Math.floor((boxHeight - height) / 2),
  };
};

export type { Raster };
export { rasterize };
