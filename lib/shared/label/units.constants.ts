/** Millimetres in an inch: printer resolutions are in dots per inch. */
const MM_PER_INCH = 25.4;

/** One typographic point (1/72 inch) in millimetres. */
const POINT_IN_MM = MM_PER_INCH / 72;

/** Printer dots for a length in millimetres, at a resolution. */
const mmToDots = (mm: number, dpi: number): number =>
  Math.round((mm * dpi) / MM_PER_INCH);

export { MM_PER_INCH, mmToDots, POINT_IN_MM };
