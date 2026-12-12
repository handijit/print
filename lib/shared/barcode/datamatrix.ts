import type { DataMatrixCode } from "../../types/barcode";
import type { Gs1Input } from "../gs1/element-string";
import { checkGs1Fields, elementString } from "../gs1/element-string";
import { at } from "../helpers/at.helper";
import { BarcodeError } from "./barcode-error";
import type { DataMatrixSize } from "./datamatrix-tables";
import { dataMatrixSizes } from "./datamatrix-tables";
import { DATAMATRIX_RS } from "./reed-solomon";

/** Options of `encodeDataMatrix` and `encodeGs1DataMatrix`. */
type DataMatrixOptions = {
  /** Square symbols (default; 10×10 to 144×144) or rectangles (8×18 to 16×48). */
  shape?: "square" | "rectangle";
};

const FNC1 = 232;
const UPPER_SHIFT = 235;
const PAD = 129;
const GS = "\x1D";

const isDigit = (code: number): boolean => code >= 48 && code <= 57;

/**
 * ASCII encodation (ISO/IEC 16022 5.2.3): a digit pair is one codeword (130 + the pair), a
 * character up to 127 is its code + 1, one from 128 to 255 is Upper Shift and its code − 127.
 * With `gs1`, the symbol starts with FNC1 and each GS in `text` is FNC1.
 */
const asciiCodewords = (text: string, gs1: boolean): number[] => {
  const codewords: number[] = gs1 ? [FNC1] : [];
  let index = 0;
  while (index < text.length) {
    const code = text.charCodeAt(index);
    const next = text.charCodeAt(index + 1);
    if (isDigit(code) && isDigit(next)) {
      codewords.push(130 + (code - 48) * 10 + (next - 48));
      index += 2;
    } else if (gs1 && text.charAt(index) === GS) {
      codewords.push(FNC1);
      index += 1;
    } else if (code < 128) {
      codewords.push(code + 1);
      index += 1;
    } else {
      codewords.push(UPPER_SHIFT, code - 127);
      index += 1;
    }
  }
  return codewords;
};

/** The pad codewords after the data (ISO/IEC 16022 5.2.3): 129, then the 253-state pseudo-random pad. */
const padded = (codewords: readonly number[], capacity: number): number[] => {
  const result = [...codewords];
  if (result.length < capacity) result.push(PAD);
  while (result.length < capacity) {
    const position = result.length + 1;
    const pseudo = ((149 * position) % 253) + 1;
    const pad = PAD + pseudo;
    result.push(pad > 254 ? pad - 254 : pad);
  }
  return result;
};

/**
 * Data and error-correction codewords, blocks interleaved (ISO/IEC 16022 5.7): the codeword at
 * position p of the whole stream belongs to block p mod blocks. Only the 144×144 symbol has a
 * data count the blocks do not divide (1558 over 10), so there its first error-correction
 * codeword belongs to block 8, not 0.
 */
const withErrorCorrection = (
  data: readonly number[],
  size: DataMatrixSize
): number[] => {
  const { blocks } = size;
  const perBlock = size.ecc / blocks;
  const result = [...data];
  for (let block = 0; block < blocks; block += 1) {
    const blockData = data.filter((_, i) => i % blocks === block);
    const first =
      data.length + ((block - (data.length % blocks) + blocks) % blocks);
    DATAMATRIX_RS.remainder(blockData, perBlock).forEach((codeword, i) => {
      result[first + i * blocks] = codeword;
    });
  }
  return result;
};

/**
 * The module placement of ISO/IEC 16022 Annex F: for each module of the mapping matrix
 * (`rows` × `columns`, the data regions without their finder patterns), the codeword (from 1)
 * and bit (1 the most significant) it shows, as `codeword * 8 + bit - 1`. 0 is a module no
 * codeword reaches (light) and -1 the two fixed dark modules of the lower-right corner when the
 * placement leaves that corner empty.
 */
const placement = (rows: number, columns: number): Int32Array => {
  const grid = new Int32Array(rows * columns).fill(0);
  const set = (
    row: number,
    col: number,
    codeword: number,
    bit: number
  ): void => {
    let r = row;
    let c = col;
    if (r < 0) {
      r += rows;
      c += 4 - ((rows + 4) % 8);
    }
    if (c < 0) {
      c += columns;
      r += 4 - ((columns + 4) % 8);
    }
    grid[r * columns + c] = codeword * 8 + bit - 1;
  };
  const utah = (row: number, col: number, codeword: number): void => {
    set(row - 2, col - 2, codeword, 1);
    set(row - 2, col - 1, codeword, 2);
    set(row - 1, col - 2, codeword, 3);
    set(row - 1, col - 1, codeword, 4);
    set(row - 1, col, codeword, 5);
    set(row, col - 2, codeword, 6);
    set(row, col - 1, codeword, 7);
    set(row, col, codeword, 8);
  };
  const corner = (
    cells: readonly (readonly [number, number])[],
    codeword: number
  ): void => {
    cells.forEach(([r, c], i) => set(r, c, codeword, i + 1));
  };
  const empty = (row: number, col: number): boolean =>
    grid[row * columns + col] === 0;

  let codeword = 1;
  let row = 4;
  let col = 0;
  do {
    if (row === rows && col === 0) {
      corner(
        [
          [rows - 1, 0],
          [rows - 1, 1],
          [rows - 1, 2],
          [0, columns - 2],
          [0, columns - 1],
          [1, columns - 1],
          [2, columns - 1],
          [3, columns - 1],
        ],
        codeword++
      );
    }
    if (row === rows - 2 && col === 0 && columns % 4 !== 0) {
      corner(
        [
          [rows - 3, 0],
          [rows - 2, 0],
          [rows - 1, 0],
          [0, columns - 4],
          [0, columns - 3],
          [0, columns - 2],
          [0, columns - 1],
          [1, columns - 1],
        ],
        codeword++
      );
    }
    if (row === rows - 2 && col === 0 && columns % 8 === 4) {
      corner(
        [
          [rows - 3, 0],
          [rows - 2, 0],
          [rows - 1, 0],
          [0, columns - 2],
          [0, columns - 1],
          [1, columns - 1],
          [2, columns - 1],
          [3, columns - 1],
        ],
        codeword++
      );
    }
    if (row === rows + 4 && col === 2 && columns % 8 === 0) {
      corner(
        [
          [rows - 1, 0],
          [rows - 1, columns - 1],
          [0, columns - 3],
          [0, columns - 2],
          [0, columns - 1],
          [1, columns - 3],
          [1, columns - 2],
          [1, columns - 1],
        ],
        codeword++
      );
    }
    // Upward and to the right.
    do {
      if (row < rows && col >= 0 && empty(row, col)) utah(row, col, codeword++);
      row -= 2;
      col += 2;
    } while (row >= 0 && col < columns);
    row += 1;
    col += 3;
    // Downward and to the left.
    do {
      if (row >= 0 && col < columns && empty(row, col)) {
        utah(row, col, codeword++);
      }
      row += 2;
      col -= 2;
    } while (row < rows && col >= 0);
    row += 3;
    col += 1;
  } while (row < rows || col < columns);
  if (empty(rows - 1, columns - 1)) {
    grid[rows * columns - 1] = -1;
    grid[(rows - 1) * columns - 2] = -1;
  }
  return grid;
};

/** The symbol: the mapping matrix split into its data regions, each in its finder pattern. */
const drawSymbol = (
  codewords: readonly number[],
  size: DataMatrixSize
): boolean[][] => {
  const mapRows = size.regionRows * size.regionsDown;
  const mapColumns = size.regionColumns * size.regionsAcross;
  const grid = placement(mapRows, mapColumns);
  const modules = Array.from({ length: size.rows }, () =>
    new Array<boolean>(size.columns).fill(false)
  );
  const blockRows = size.regionRows + 2;
  const blockColumns = size.regionColumns + 2;
  for (let y = 0; y < size.rows; y += 1) {
    const line = at(modules, y);
    for (let x = 0; x < size.columns; x += 1) {
      const inRow = y % blockRows;
      const inColumn = x % blockColumns;
      if (inRow === blockRows - 1 || inColumn === 0) {
        // The solid L: the bottom row and the left column of each region.
        line[x] = true;
      } else if (inRow === 0) {
        // The clock track along the top: dark on even columns.
        line[x] = x % 2 === 0;
      } else if (inColumn === blockColumns - 1) {
        // The clock track down the right: dark on odd rows.
        line[x] = y % 2 === 1;
      } else {
        const mapRow = Math.floor(y / blockRows) * size.regionRows + inRow - 1;
        const mapColumn =
          Math.floor(x / blockColumns) * size.regionColumns + inColumn - 1;
        const value = at(grid, mapRow * mapColumns + mapColumn);
        if (value === -1) line[x] = true;
        else if (value > 0) {
          const codeword = at(codewords, Math.floor(value / 8) - 1);
          const bit = (value % 8) + 1;
          line[x] = ((codeword >> (8 - bit)) & 1) === 1;
        }
      }
    }
  }
  return modules;
};

/** The symbol for codewords, in the smallest size of the shape that holds them. */
const symbolFor = (
  data: string,
  gs1: boolean,
  codewords: readonly number[],
  options: DataMatrixOptions,
  name: string
): DataMatrixCode => {
  const shape = options.shape ?? "square";
  const size = dataMatrixSizes(shape).find(
    (candidate) => candidate.data >= codewords.length
  );
  if (size === undefined) {
    throw new BarcodeError(
      "TOO_LONG",
      `${name}: ${codewords.length} codewords do not fit a ${shape} symbol`
    );
  }
  const all = withErrorCorrection(padded(codewords, size.data), size);
  return {
    symbology: "datamatrix",
    data,
    gs1,
    rows: size.rows,
    columns: size.columns,
    modules: drawSymbol(all, size),
  };
};

/**
 * A Data Matrix (ECC 200) symbol of `text` in ASCII encodation, the smallest of the shape that
 * holds it. Characters up to U+00FF (ISO 8859-1, the symbology's default); others throw a
 * `BarcodeError` (`INVALID_CHARACTERS`), as does an empty text (`EMPTY`) or one too long for a
 * 144×144 (or 16×48) symbol (`TOO_LONG`).
 */
const encodeDataMatrix = (
  text: string,
  options: DataMatrixOptions = {}
): DataMatrixCode => {
  if (text === "") throw new BarcodeError("EMPTY", "Data Matrix: empty value");
  if ([...text].some((char) => (char.codePointAt(0) as number) > 0xff)) {
    throw new BarcodeError(
      "INVALID_CHARACTERS",
      "Data Matrix: only ISO 8859-1 characters are allowed"
    );
  }
  return symbolFor(
    text,
    false,
    asciiCodewords(text, false),
    options,
    "Data Matrix"
  );
};

/**
 * A GS1 DataMatrix: FNC1 first, then the element string with FNC1 after each variable-length
 * element but the last. `input` is a list of elements or the bracketed form
 * `(01)08690001000011(10)L24A(17)270101`, checked against the application identifier table
 * `parseGs1` reads with. Throws a `BarcodeError`.
 */
const encodeGs1DataMatrix = (
  input: Gs1Input,
  options: DataMatrixOptions = {}
): DataMatrixCode => {
  const data = elementString(checkGs1Fields(input, "GS1 DataMatrix"), GS);
  return symbolFor(
    data,
    true,
    asciiCodewords(data, true),
    options,
    "GS1 DataMatrix"
  );
};

export type { DataMatrixOptions };
export {
  asciiCodewords,
  encodeDataMatrix,
  encodeGs1DataMatrix,
  padded,
  placement,
  withErrorCorrection,
};
