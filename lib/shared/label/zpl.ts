import type { LabelPage, LabelTemplate, Primitive } from "../../types/label";
import { rasterize } from "../helpers/rasterize.helper";
import { layoutLabel } from "./layout-label";
import type { ThermalOptions } from "./thermal-options";
import { wholeCopies } from "./thermal-options";
import { mmToDots } from "./units.constants";

const ZPL_SPECIAL = /[\^~_]/g;

/**
 * Text for a ZPL `^FD` field written after `^FH`: the command characters `^`, `~` and the
 * escape character `_` become hex escapes, so a value can never start a command. Under
 * `^CI28` the rest is UTF-8 as it is.
 */
const zplFieldData = (text: string): string =>
  text.replace(
    ZPL_SPECIAL,
    (char) => `_${char.charCodeAt(0).toString(16).toUpperCase()}`
  );

/** A row of dots as hex, eight dots a byte, most significant first. */
const hexRow = (row: readonly boolean[]): string => {
  let hex = "";
  for (let x = 0; x < row.length; x += 8) {
    let byte = 0;
    for (let bit = 0; bit < 8; bit += 1) {
      byte = (byte << 1) | (row[x + bit] === true ? 1 : 0);
    }
    hex += byte.toString(16).toUpperCase().padStart(2, "0");
  }
  return hex;
};

const zplPrimitive = (primitive: Primitive, dpi: number): string => {
  const dots = (mm: number): number => mmToDots(mm, dpi);
  switch (primitive.kind) {
    case "rect": {
      const width = Math.max(1, dots(primitive.width));
      const height = Math.max(1, dots(primitive.height));
      return `^FO${dots(primitive.x)},${dots(primitive.y)}^GB${width},${height},${Math.min(width, height)}^FS`;
    }
    case "frame": {
      const thickness = Math.max(1, dots(primitive.thickness));
      const width = Math.max(thickness, dots(primitive.width));
      const height = Math.max(thickness, dots(primitive.height));
      return `^FO${dots(primitive.x)},${dots(primitive.y)}^GB${width},${height},${thickness}^FS`;
    }
    case "text": {
      const height = Math.max(10, dots(primitive.fontSize));
      const justify =
        primitive.align === "left"
          ? "L"
          : primitive.align === "center"
            ? "C"
            : "R";
      return `^FO${dots(primitive.x)},${dots(primitive.y)}^A0N,${height},${height}^FB${Math.max(1, dots(primitive.width))},1,0,${justify},0^FH^FD${zplFieldData(primitive.text)}^FS`;
    }
    case "matrix":
    case "image": {
      const raster = rasterize(primitive, dpi);
      if (raster === null) return "";
      const rowBytes = Math.ceil(raster.width / 8);
      const total = rowBytes * raster.height;
      return `^FO${raster.x},${raster.y}^GFA,${total},${total},${rowBytes},${raster.rows.map(hexRow).join("")}^FS`;
    }
  }
};

/**
 * Labels as ZPL II for Zebra and compatible printers: one `^XA…^XZ` format per distinct
 * label, its copies in `^PQ`. Copies are whole numbers; pages with none are left out.
 */
const renderZpl = (
  template: LabelTemplate,
  pages: readonly LabelPage[],
  options: ThermalOptions
): string => {
  const { dpi } = options;
  return wholeCopies(pages)
    .map((page) => {
      const { primitives } = layoutLabel(template, page.data, { dpi });
      return [
        "^XA",
        "^CI28",
        `^PW${mmToDots(template.widthMm, dpi)}`,
        `^LL${mmToDots(template.heightMm, dpi)}`,
        "^LH0,0",
        // Zebra ZPL Programming Guide, ^MT (Media Type): `^MTa`, T thermal transfer, D direct
        // thermal (https://docs.zebra.com/us/en/printers/software/zpl-pg/c-zpl-zpl-commands/r-zpl-mt.html).
        ...(options.method === undefined
          ? []
          : [options.method === "transfer" ? "^MTT" : "^MTD"]),
        ...primitives
          .map((primitive) => zplPrimitive(primitive, dpi))
          .filter((command) => command !== ""),
        `^PQ${page.copies},0,1,Y`,
        "^XZ",
      ].join("\n");
    })
    .join("\n");
};

export { renderZpl, zplFieldData };
