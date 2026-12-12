import type { LinearSymbology, QrEcc } from "./barcode";
import type { TextAlign } from "./common";

/** What every item of a label template has: an id and a box in millimetres. */
type LabelItemBase = {
  /** Unique within the template; an editor selects by it and warnings name it. */
  id: string;
  /** Left edge, in millimetres from the label's left edge. */
  x: number;
  /** Top edge, in millimetres from the label's top edge. */
  y: number;
  /** Width in millimetres. */
  width: number;
  /** Height in millimetres. */
  height: number;
};
/** A text box. */
type TextItem = LabelItemBase & {
  /** Tells the item kinds apart. */
  type: "text";
  /** Literal text and `{field}` bindings, e.g. `{product.name}` or `Price: {price}`. */
  text: string;
  /** Points (1/72 inch). */
  fontSize: number;
  /** Bold weight. */
  bold: boolean;
  /** Alignment inside the box. */
  align: TextAlign;
  /** Lines the text may wrap to inside its box; the last one ends in "…" when cut. */
  maxLines: number;
};
/** A linear barcode fitted into its box, quiet zones included. */
type BarcodeItem = LabelItemBase & {
  /** Tells the item kinds apart. */
  type: "barcode";
  /** The symbology, or `"auto"` to choose by the value (`detectSymbology`). */
  symbology: LinearSymbology | "auto";
  /** Literal value and `{field}` bindings. */
  value: string;
  /** Print the human-readable digits under the bars. */
  showText: boolean;
};
/** A QR code, square and centred in its box. */
type QrItem = LabelItemBase & {
  /** Tells the item kinds apart. */
  type: "qr";
  /** Literal value and `{field}` bindings. */
  value: string;
  /** The error-correction level. */
  ecc: QrEcc;
};
/**
 * A Data Matrix code, centred in its box with its one-module quiet zone. With `gs1`, `value`
 * is the bracketed element string, `(01){gtin}(10){lot}(17){expiry}`, encoded as a GS1
 * DataMatrix.
 */
type DataMatrixItem = LabelItemBase & {
  /** Tells the item kinds apart. */
  type: "datamatrix";
  /** Literal value and `{field}` bindings. */
  value: string;
  /** Encode `value` as GS1 element strings (FNC1 first). */
  gs1: boolean;
};
/** A straight line along the box's width (horizontal) or height (vertical). */
type LineItem = LabelItemBase & {
  /** Tells the item kinds apart. */
  type: "line";
  /** Which edge of the box the line follows. */
  orientation: "horizontal" | "vertical";
  /** Millimetres. */
  thickness: number;
};
/** A rectangle, framed or filled. */
type BoxItem = LabelItemBase & {
  /** Tells the item kinds apart. */
  type: "box";
  /** Frame thickness in millimetres (ignored when filled). */
  thickness: number;
  /** Fill the box instead of framing it. */
  filled: boolean;
};
/** One bit per pixel, rows padded to whole bytes, most significant bit first, 1 = black. */
type MonoBitmap = {
  /** Pixels per row. */
  width: number;
  /** Rows. */
  height: number;
  /** Base64 of the packed rows. */
  data: string;
};
/** An image, fitted into its box with its aspect ratio kept. */
type ImageItem = LabelItemBase & {
  /** Tells the item kinds apart. */
  type: "image";
  /** A `data:image/png|jpeg|gif|webp;base64,…` URL for screens, PDF and printer drivers. */
  src: string;
  /** The same image in black and white for thermal printers; null when there is none. */
  bitmap: MonoBitmap | null;
};
/** Any item of a label template. */
type LabelItem =
  | TextItem
  | BarcodeItem
  | QrItem
  | DataMatrixItem
  | LineItem
  | BoxItem
  | ImageItem;
/** The kinds of item a template holds. */
type LabelItemType = LabelItem["type"];
/** A label: its size in millimetres and its items, drawn in order. */
type LabelTemplate = {
  /** Label width in millimetres. */
  widthMm: number;
  /** Label height in millimetres. */
  heightMm: number;
  /** The items, drawn in order (later ones on top). */
  items: readonly LabelItem[];
};
/** Values for the bindings of one label, by field name. */
type LabelData = Readonly<Record<string, string>>;
/** One distinct label and how many copies of it to print. */
type LabelPage = {
  /** Values for the template's bindings. */
  data: LabelData;
  /** Copies; 0 or less prints none. */
  copies: number;
};
/** Why an item did not come out as designed. */
type LabelWarningCode =
  | "EMPTY_VALUE"
  | "INVALID_VALUE"
  | "TEXT_TRUNCATED"
  | "CRAMPED"
  | "OUT_OF_BOUNDS"
  | "IMAGE_NOT_PRINTABLE";
/** A problem with one item of one label; the caller words it for its user. */
type LabelWarning = {
  /** The item's id. */
  itemId: string;
  /** What went wrong. */
  code: LabelWarningCode;
  /** More detail: the `BarcodeErrorCode` of an `INVALID_VALUE`, otherwise empty. */
  detail: string;
};
/** A drawing primitive in millimetres: what every renderer translates. */
type Primitive =
  | {
      /** A filled rectangle (a bar, a line, a filled box). */
      kind: "rect";
      x: number;
      y: number;
      width: number;
      height: number;
    }
  | {
      /** A rectangle outline drawn inside its box. */
      kind: "frame";
      x: number;
      y: number;
      width: number;
      height: number;
      thickness: number;
    }
  | {
      /** One line of text. */
      kind: "text";
      x: number;
      /** Top of the line. */
      y: number;
      width: number;
      /** Millimetres; `points` is the size the template asked for. */
      fontSize: number;
      points: number;
      bold: boolean;
      align: TextAlign;
      text: string;
      /** Spread the characters over `width` (barcode digits). */
      fit: boolean;
    }
  | {
      /** A matrix of square modules (a QR or Data Matrix code); `cells[y][x]`, true is dark. */
      kind: "matrix";
      x: number;
      y: number;
      module: number;
      cells: readonly (readonly boolean[])[];
    }
  | {
      /** An image; `src` is null when it is not a data URL a renderer may load. */
      kind: "image";
      x: number;
      y: number;
      width: number;
      height: number;
      src: string | null;
      bitmap: MonoBitmap | null;
    };

export type {
  BarcodeItem,
  BoxItem,
  DataMatrixItem,
  ImageItem,
  LabelData,
  LabelItem,
  LabelItemBase,
  LabelItemType,
  LabelPage,
  LabelTemplate,
  LabelWarning,
  LabelWarningCode,
  LineItem,
  MonoBitmap,
  Primitive,
  QrItem,
  TextItem,
};
