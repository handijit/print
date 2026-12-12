import type {
  CodePageId,
  Printer,
  PrinterConnection,
  PrinterLanguage,
  PrinterMedia,
} from "@handijitcom/print";

/** A `print_printer` row as SQLite returns it. */
type PrinterRow = {
  id: number;
  name: string;
  connection: PrinterConnection;
  address: string;
  language: PrinterLanguage;
  media: PrinterMedia;
  dpi: 203 | 300 | 600;
  width_um: number;
  height_um: number;
  gap_um: number;
  code_page: CodePageId | null;
  direction: 0 | 1 | null;
  fallback_printer_id: number | null;
  is_default: number;
  status: "active" | "passive";
  created_at: string;
  updated_at: string;
};

/** Micrometres per millimetre: sizes are kept as whole micrometres (ORTAK §4). */
const UM_PER_MM = 1000;

/** Millimetres as whole micrometres. */
const toUm = (mm: number): number => Math.round(mm * UM_PER_MM);

/** Whole micrometres as millimetres. */
const toMm = (um: number): number => um / UM_PER_MM;

const toPrinter = (row: PrinterRow): Printer => ({
  id: row.id,
  name: row.name,
  connection: row.connection,
  address: row.address,
  language: row.language,
  media: row.media,
  dpi: row.dpi,
  paper: {
    widthMm: toMm(row.width_um),
    heightMm: toMm(row.height_um),
    gapMm: toMm(row.gap_um),
  },
  codePage: row.code_page,
  direction: row.direction,
  fallbackPrinterId: row.fallback_printer_id,
  isDefault: row.is_default === 1,
  status: row.status,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

export type { PrinterRow };
export { toMm, toPrinter, toUm };
