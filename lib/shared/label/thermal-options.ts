import type { LabelPage } from "../../types/label";

/**
 * How the head marks the label: `"direct"` on heat-sensitive paper, `"transfer"` through a
 * ribbon (synthetic and polyester labels: `LABEL_STOCKS`' waterproof and outdoor stocks).
 */
type PrintMethod = "direct" | "transfer";

/** Options of the thermal printer languages (`renderZpl`, `renderTspl`). */
type ThermalOptions = {
  /** The printer's resolution in dots per inch. */
  dpi: 203 | 300 | 600;
  /** TSPL: the gap between labels on the roll, in millimetres. Default the theme's `LABEL_GAP_MM` (2). */
  gapMm?: number;
  /** TSPL: print direction (0 or 1); the printer's own setting when not given. */
  direction?: 0 | 1;
  /**
   * ZPL `^MT` and TSPL `SET RIBBON` for this job; the printer's own setting when not given.
   * A `"transfer"` job on a printer without a ribbon prints nothing.
   */
  method?: PrintMethod;
};

/**
 * The pages a printer is sent: copies rounded down to a whole number (a printer takes no
 * fraction of a label), pages without a copy left out.
 */
const wholeCopies = (pages: readonly LabelPage[]): LabelPage[] =>
  pages
    .map((page) => ({ data: page.data, copies: Math.floor(page.copies) }))
    .filter((page) => page.copies > 0);

export type { PrintMethod, ThermalOptions };
export { wholeCopies };
