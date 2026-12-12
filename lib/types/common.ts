/** A rectangle in the drawing's own units (millimetres on a label, pixels on its own). */
type Box = {
  /** Left edge. */
  x: number;
  /** Top edge. */
  y: number;
  /** Width. */
  width: number;
  /** Height. */
  height: number;
};

/** Horizontal alignment of a text, on a label and on a receipt. */
type TextAlign = "left" | "center" | "right";

export type { Box, TextAlign };
