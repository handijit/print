/**
 * The one-dimensional symbologies the encoders produce. `gs1-128` is Code 128 with FNC1 in
 * first position, carrying GS1 element strings.
 */
type LinearSymbology = "ean13" | "ean8" | "code128" | "itf14" | "gs1-128";
/** Every symbology, the QR and Data Matrix codes included. */
type Symbology = LinearSymbology | "qr" | "datamatrix";
/** QR error-correction level: about 7, 15, 25 and 30 % of the symbol can be restored. */
type QrEcc = "L" | "M" | "Q" | "H";
/** A one-dimensional symbol as modules, the pattern every renderer draws from. */
type LinearBarcode = {
  /** The symbology the modules follow. */
  symbology: LinearSymbology;
  /** What a scanner reads, check digit included. */
  data: string;
  /** One character per module: `1` a bar, `0` a space. Quiet zones are not included. */
  modules: string;
  /** The light margin each side needs, in modules. */
  quietZone: number;
  /** Module ranges [start, end) whose bars run down past the text (EAN guard bars). */
  guards: readonly (readonly [number, number])[];
  /** ITF-14 is printed inside a frame (bearer bars) that keeps a skewed scan from misreading. */
  bearer: boolean;
  /**
   * The human-readable line when it differs from `data`: a GS1-128 symbol prints its element
   * string with the application identifiers in brackets, `(01)08690001000011(10)L24A`.
   */
  text?: string;
};
/** A QR symbol as a matrix of modules. */
type QrCode = {
  /** Always `"qr"`; tells a `Barcode` apart from a linear one. */
  symbology: "qr";
  /** The text the symbol carries (as UTF-8 in byte mode). */
  data: string;
  /** 1 to 40; the symbol grows by four modules a side per version. */
  version: number;
  /** The error-correction level. */
  ecc: QrEcc;
  /** The data mask (0–7) the symbol is drawn with. */
  mask: number;
  /** Modules per side (21 for version 1, +4 per version). */
  size: number;
  /** `modules[y][x]`, true is dark. The four-module quiet zone is not included. */
  modules: boolean[][];
};
/** A Data Matrix (ECC 200) symbol as a matrix of modules. */
type DataMatrixCode = {
  /** Always `"datamatrix"`; tells a `Barcode` apart from the others. */
  symbology: "datamatrix";
  /**
   * What a scanner reads: the text, or for GS1 the element string with GS (0x1D) between
   * variable-length elements (a scanner sends the leading FNC1 as the `]d2` identifier).
   */
  data: string;
  /** Whether the symbol starts with FNC1: a GS1 DataMatrix. */
  gs1: boolean;
  /** Module rows, finder and clock patterns included; the one-module quiet zone is not. */
  rows: number;
  /** Module columns, as `rows`. */
  columns: number;
  /** `modules[y][x]`, true is dark. */
  modules: boolean[][];
};
/** A linear symbol, a QR symbol or a Data Matrix symbol. */
type Barcode = LinearBarcode | QrCode | DataMatrixCode;

export type {
  Barcode,
  DataMatrixCode,
  LinearBarcode,
  LinearSymbology,
  QrCode,
  QrEcc,
  Symbology,
};
