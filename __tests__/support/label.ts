import type {
  BarcodeItem,
  LabelItem,
  LabelTemplate,
  MonoBitmap,
  TextItem,
} from "../../lib/types/label";

/** A text item with test defaults. */
const text = (overrides: Partial<TextItem> = {}): LabelItem => ({
  id: "t",
  type: "text",
  x: 2,
  y: 2,
  width: 36,
  height: 8,
  text: "{product.name}",
  fontSize: 10,
  bold: false,
  align: "left",
  maxLines: 2,
  ...overrides,
});

/** A barcode item with test defaults. */
const barcode = (overrides: Partial<BarcodeItem> = {}): LabelItem => ({
  id: "b",
  type: "barcode",
  x: 2,
  y: 12,
  width: 36,
  height: 14,
  symbology: "auto",
  value: "{barcode}",
  showText: true,
  ...overrides,
});

const DATA = {
  "product.name": "Kurşun kalem HB",
  barcode: "8690001000011",
  price: "12,50 ₺",
};

/** A 16×2 bitmap: left half black. */
const BITMAP: MonoBitmap = {
  width: 16,
  height: 2,
  data: btoa(String.fromCharCode(0xff, 0x00, 0xff, 0x00)),
};

const PNG = "data:image/png;base64,iVBORw0KGgo=";

/** A 40×30 mm shelf label: name, EAN-13, price on the right in bold. */
const SHELF: LabelTemplate = {
  widthMm: 40,
  heightMm: 30,
  items: [
    text(),
    barcode(),
    text({
      id: "p",
      y: 26,
      height: 4,
      text: "Fiyat: {price}",
      fontSize: 8,
      align: "right",
      bold: true,
    }),
  ],
};

export { barcode, BITMAP, DATA, PNG, SHELF, text };
