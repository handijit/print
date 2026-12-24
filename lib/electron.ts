// The Electron glue for the main process: silent print and print-to-PDF from a hidden window,
// and the system printer list. The package never imports Electron; the program passes its
// objects in. This file holds no logic; the list below IS the public contract.
import { htmlDataUrl } from "./electron/html-data-url";
import { listSystemPrinters } from "./electron/list-system-printers";
import type {
  ListSystemPrintersOptions,
  PrinterSource,
  SystemPrinter,
} from "./electron/list-system-printers";
import {
  loadHtmlRoll,
  measureHtmlHeight,
  printHtmlSilently,
  printHtmlToPdf,
} from "./electron/print-html";
import type { PdfJob, SilentPrintJob } from "./electron/print-html";
import { PRINT_WINDOW_OPTIONS } from "./electron/print-window";
import type {
  JobSizeMm,
  PageSizeMm,
  PdfOptions,
  PrintDebugger,
  PrintWindow,
  PrintWindowFactory,
  RollWindow,
  SilentPrintOptions,
} from "./electron/print-window";

export {
  htmlDataUrl,
  listSystemPrinters,
  loadHtmlRoll,
  measureHtmlHeight,
  PRINT_WINDOW_OPTIONS,
  printHtmlSilently,
  printHtmlToPdf,
};
export type {
  JobSizeMm,
  ListSystemPrintersOptions,
  PageSizeMm,
  PdfJob,
  PdfOptions,
  PrintDebugger,
  PrinterSource,
  PrintWindow,
  PrintWindowFactory,
  RollWindow,
  SilentPrintJob,
  SilentPrintOptions,
  SystemPrinter,
};
