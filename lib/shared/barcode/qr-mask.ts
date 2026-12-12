import { at } from "../helpers/at.helper";

// The eight data masks and the penalty that chooses between them (ISO/IEC 18004 7.8).
// Internal to the QR encoder; exported for the tests.

const MASKS: readonly ((x: number, y: number) => boolean)[] = [
  (x, y) => (x + y) % 2 === 0,
  (_x, y) => y % 2 === 0,
  (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

const FINDER_LIKE = ["10111010000", "00001011101"] as const;

/** Whether mask `mask` (0–7) inverts the module at (x, y). */
const qrMask = (mask: number, x: number, y: number): boolean =>
  at(MASKS, mask)(x, y);

/** The penalty of a masked symbol (ISO/IEC 18004 7.8.3); the lowest one is used. */
const qrPenalty = (modules: readonly (readonly boolean[])[]): number => {
  const size = modules.length;
  const dark = (x: number, y: number): boolean => at(at(modules, y), x);
  let penalty = 0;
  // Runs of five or more modules of one colour, in rows and columns.
  for (let line = 0; line < size; line += 1) {
    for (const horizontal of [true, false]) {
      let run = 1;
      for (let i = 1; i <= size; i += 1) {
        const same =
          i < size &&
          (horizontal
            ? dark(i, line) === dark(i - 1, line)
            : dark(line, i) === dark(line, i - 1));
        if (same) {
          run += 1;
          continue;
        }
        if (run >= 5) penalty += 3 + (run - 5);
        run = 1;
      }
    }
  }
  // 2×2 blocks of one colour.
  for (let y = 0; y < size - 1; y += 1) {
    for (let x = 0; x < size - 1; x += 1) {
      const colour = dark(x, y);
      if (
        dark(x + 1, y) === colour &&
        dark(x, y + 1) === colour &&
        dark(x + 1, y + 1) === colour
      ) {
        penalty += 3;
      }
    }
  }
  // Patterns that look like a finder.
  for (let line = 0; line < size; line += 1) {
    let row = "";
    let column = "";
    for (let i = 0; i < size; i += 1) {
      row += dark(i, line) ? "1" : "0";
      column += dark(line, i) ? "1" : "0";
    }
    for (const text of [row, column]) {
      for (const pattern of FINDER_LIKE) {
        let from = text.indexOf(pattern);
        while (from !== -1) {
          penalty += 40;
          from = text.indexOf(pattern, from + 1);
        }
      }
    }
  }
  // The balance of dark and light modules.
  let darkCount = 0;
  for (const row of modules) for (const cell of row) if (cell) darkCount += 1;
  const total = size * size;
  penalty +=
    Math.max(0, Math.ceil(Math.abs(darkCount * 20 - total * 10) / total) - 1) *
    10;
  return penalty;
};

export { qrMask, qrPenalty };
