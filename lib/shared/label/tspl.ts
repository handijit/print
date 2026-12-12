import { LABEL_GAP_MM } from "@handijitcom/document-theme";

import type { LabelPage, LabelTemplate, Primitive } from "../../types/label";
import { at } from "../helpers/at.helper";
import { barRuns, cellsToModules } from "../helpers/geometry.helper";
import { rasterize } from "../helpers/rasterize.helper";
import { fmt } from "../helpers/svg.helper";
import { layoutLabel } from "./layout-label";
import type { ThermalOptions } from "./thermal-options";
import { wholeCopies } from "./thermal-options";
import { mmToDots } from "./units.constants";

/**
 * A TSPL string literal: double quotes written as `\["]`, control characters dropped. TSPL
 * commands end at a line break, so a carriage return or line feed inside a value would
 * otherwise end the string and start a command of the value's choosing.
 */
const tsplString = (text: string): string => {
  const printable = [...text]
    .filter((char) => {
      const code = char.charCodeAt(0);
      return code >= 0x20 && code !== 0x7f;
    })
    .join("");
  return `"${printable.replaceAll('"', '\\["]')}"`;
};

const tsplPrimitive = (primitive: Primitive, dpi: number): string[] => {
  const dots = (mm: number): number => mmToDots(mm, dpi);
  switch (primitive.kind) {
    case "rect":
      return [
        `BAR ${dots(primitive.x)},${dots(primitive.y)},${Math.max(1, dots(primitive.width))},${Math.max(1, dots(primitive.height))}`,
      ];
    case "frame": {
      const x = dots(primitive.x);
      const y = dots(primitive.y);
      return [
        `BOX ${x},${y},${x + dots(primitive.width)},${y + dots(primitive.height)},${Math.max(1, dots(primitive.thickness))}`,
      ];
    }
    case "text": {
      const { align } = primitive;
      const alignment = align === "left" ? 1 : align === "center" ? 2 : 3;
      const anchor =
        align === "left"
          ? primitive.x
          : align === "center"
            ? primitive.x + primitive.width / 2
            : primitive.x + primitive.width;
      const points = Math.max(1, Math.round(primitive.points));
      return [
        `TEXT ${dots(anchor)},${dots(primitive.y)},"0",0,${points},${points},${alignment},${tsplString(primitive.text)}`,
      ];
    }
    case "matrix":
    case "image": {
      const raster = rasterize(primitive, dpi);
      if (raster === null) return [];
      const lines: string[] = [];
      // Equal consecutive rows (a QR module is several dots tall) become one taller bar.
      const keys = raster.rows.map(cellsToModules);
      let y = 0;
      while (y < keys.length) {
        const key = at(keys, y);
        let height = 1;
        while (keys[y + height] === key) height += 1;
        for (const [start, length] of barRuns(key)) {
          lines.push(
            `BAR ${raster.x + start},${raster.y + y},${length},${height}`
          );
        }
        y += height;
      }
      return lines;
    }
  }
};

/**
 * Labels as TSPL for TSC and compatible printers: a header, then `CLS…PRINT` per distinct
 * label with its copies. Copies are whole numbers; pages with none are left out.
 */
const renderTspl = (
  template: LabelTemplate,
  pages: readonly LabelPage[],
  options: ThermalOptions
): string => {
  const { dpi } = options;
  const header = [
    // TSPL/TSPL2 Programming Manual (TSC), SET RIBBON: ON thermal transfer, OFF direct
    // thermal, not kept in the printer's memory
    // (https://fs.tscprinters.com/system/files/31-0000001-00_tspl_tspl2_programming_3_0.pdf).
    ...(options.method === undefined
      ? []
      : [`SET RIBBON ${options.method === "transfer" ? "ON" : "OFF"}`]),
    `SIZE ${fmt(template.widthMm)} mm,${fmt(template.heightMm)} mm`,
    `GAP ${fmt(options.gapMm ?? LABEL_GAP_MM)} mm,0 mm`,
    ...(options.direction === undefined
      ? []
      : [`DIRECTION ${options.direction},0`]),
    "REFERENCE 0,0",
    "CODEPAGE UTF-8",
  ];
  const labels = wholeCopies(pages).flatMap((page) => {
    const { primitives } = layoutLabel(template, page.data, { dpi });
    return [
      "CLS",
      ...primitives.flatMap((primitive) => tsplPrimitive(primitive, dpi)),
      `PRINT 1,${page.copies}`,
    ];
  });
  return [...header, ...labels, ""].join("\r\n");
};

export { renderTspl, tsplString };
