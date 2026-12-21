// The pure entry: barcodes, GS1, label layout and its renderers (SVG, HTML, ZPL, TSPL, EPL),
// pre-printed forms, message links, ESC/POS receipts, printers and their errors. It imports
// neither `node:*` nor `electron`, so it loads in Electron's main process, a renderer, a worker
// and Node alike. This file holds no logic; the list below IS the public contract.
import { BarcodeError } from "./shared/barcode/barcode-error";
import type { BarcodeErrorCode } from "./shared/barcode/barcode-error";
import { encodeCode128 } from "./shared/barcode/code128";
import {
  encodeDataMatrix,
  encodeGs1DataMatrix,
} from "./shared/barcode/datamatrix";
import type { DataMatrixOptions } from "./shared/barcode/datamatrix";
import { encodeEan13, encodeEan8 } from "./shared/barcode/ean";
import {
  gs1CheckDigit,
  gtin14FromGtin,
  isValidGs1,
} from "./shared/barcode/gs1";
import { encodeGs1128 } from "./shared/barcode/gs1-128";
import { encodeItf14 } from "./shared/barcode/itf14";
import { detectSymbology, encodeLinear } from "./shared/barcode/linear";
import { encodeQr } from "./shared/barcode/qr";
import type { QrOptions } from "./shared/barcode/qr";
import { qrByteCapacity } from "./shared/barcode/qr-tables";
import {
  readVariableMeasureEan13,
  variableMeasureEan13,
} from "./shared/barcode/variable-measure";
import type {
  VariableMeasure,
  VariableMeasureRule,
} from "./shared/barcode/variable-measure";
import {
  CODE_PAGES,
  encodeCodePageText,
  printedLength,
} from "./shared/escpos/code-pages";
import type { CodePage, CodePageId } from "./shared/escpos/code-pages";
import { escpos } from "./shared/escpos/commands";
import type {
  CutKind,
  DrawerPin,
  EscPosCommands,
  TextSize,
} from "./shared/escpos/commands";
import { EscPosBuilder } from "./shared/escpos/EscPosBuilder";
import {
  columnsFor,
  renderDrawerKick,
  renderReceipt,
  wrapReceiptText,
} from "./shared/escpos/receipt";
import type {
  PaperWidth,
  Receipt,
  ReceiptBlock,
  ReceiptOptions,
} from "./shared/escpos/receipt";
import { calibrationTemplate, MARK_INSET_MM } from "./shared/form/calibration";
import type { CalibrationPage } from "./shared/form/calibration";
import { renderFormPage } from "./shared/form/form-page";
import type {
  FormPage,
  FormPageOptions,
  FormSheet,
} from "./shared/form/form-page";
import {
  AT_SIGHT,
  chequeFields,
  compactWords,
  kurusFigures,
  promissoryNoteFields,
  promissoryNoteTemplate,
} from "./shared/form/instruments";
import type {
  AmountToWords,
  ChequeInput,
  InstrumentOptions,
  NoteParty,
  PromissoryNoteInput,
} from "./shared/form/instruments";
import {
  calibratedOffsets,
  layoutOffsetsProblems,
  MAX_OFFSET_MM,
  offsetTemplate,
} from "./shared/form/offsets";
import type {
  CalibrationMeasure,
  LayoutOffsetProblem,
  LayoutOffsets,
  OffsetMm,
} from "./shared/form/offsets";
import {
  gs1ElementString,
  gs1HumanReadable,
} from "./shared/gs1/element-string";
import type { Gs1Field, Gs1Input } from "./shared/gs1/element-string";
import { parseGs1 } from "./shared/gs1/parse-gs1";
import type {
  Gs1Data,
  Gs1Element,
  Gs1Form,
  Gs1Measure,
  Gs1ParseError,
  Gs1ParseErrorCode,
  ParseGs1Options,
  ParseGs1Result,
} from "./shared/gs1/parse-gs1";
import { bindText, fieldsOf, templateFields } from "./shared/label/bindings";
import { documentFontCss } from "./shared/label/document-font-css";
import { renderEpl } from "./shared/label/epl";
import type { EplOptions } from "./shared/label/epl";
import { renderLabelPayload } from "./shared/label/label-payload";
import type { LabelPayload, LabelTarget } from "./shared/label/label-payload";
import { renderLabelSvg, renderLabelsHtml } from "./shared/label/label-svg";
import type {
  LabelsHtmlOptions,
  LabelSvg,
  LabelSvgOptions,
} from "./shared/label/label-svg";
import { layoutLabel } from "./shared/label/layout-label";
import type { LabelLayout, LayoutOptions } from "./shared/label/layout-label";
import {
  MAX_NUMBERED_LABELS,
  numberedLabelPages,
} from "./shared/label/numbered";
import type { NumberedLabelOptions } from "./shared/label/numbered";
import { LABEL_STOCKS, stockLabelTemplate } from "./shared/label/stocks";
import type {
  LabelPaperName,
  LabelStock,
  LabelStockId,
  StockLabelOptions,
} from "./shared/label/stocks";
import { measureText, wrapLabelText } from "./shared/label/text-metrics";
import type {
  MeasureTextOptions,
  TextFont,
  WrapLabelTextOptions,
  WrappedText,
} from "./shared/label/text-metrics";
import type {
  PrintMethod,
  ThermalOptions,
} from "./shared/label/thermal-options";
import { renderTspl, tsplString } from "./shared/label/tspl";
import { MM_PER_INCH, POINT_IN_MM } from "./shared/label/units.constants";
import { renderZpl, zplFieldData } from "./shared/label/zpl";
import { smsUri, whatsAppChatUrl } from "./shared/links/message-links";
import type { MessageLinkOptions } from "./shared/links/message-links";
import {
  parseNetworkAddress,
  RAW_PORT,
} from "./shared/printer/network-address";
import type { NetworkAddress } from "./shared/printer/network-address";
import { labelTargetOf, printerProblems } from "./shared/printer/printer";
import type {
  Printer,
  PrinterConnection,
  PrinterInput,
  PrinterLanguage,
  PrinterMedia,
  PrinterPaper,
  PrintProblem,
  PrintProblemCode,
} from "./shared/printer/printer";
import { PrinterError } from "./shared/printer/printer-error";
import type { PrinterErrorCode } from "./shared/printer/printer-error";
import {
  layoutDataMatrix,
  layoutLinear,
  layoutQr,
  linearRects,
} from "./shared/render/barcode-layout";
import type {
  LinearLayout,
  LinearLayoutOptions,
  LinearText,
  QrLayout,
} from "./shared/render/barcode-layout";
import {
  dataMatrixSvgElements,
  linearSvgElements,
  qrSvgElements,
  renderBarcodeSvg,
} from "./shared/render/barcode-svg";
import type { BarcodeSvgOptions } from "./shared/render/barcode-svg";
import type {
  Barcode,
  DataMatrixCode,
  LinearBarcode,
  LinearSymbology,
  QrCode,
  QrEcc,
  Symbology,
} from "./types/barcode";
import type { Box, TextAlign } from "./types/common";
import type {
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
} from "./types/label";

export {
  AT_SIGHT,
  BarcodeError,
  bindText,
  calibratedOffsets,
  calibrationTemplate,
  chequeFields,
  CODE_PAGES,
  columnsFor,
  compactWords,
  dataMatrixSvgElements,
  detectSymbology,
  documentFontCss,
  encodeCode128,
  encodeCodePageText,
  encodeDataMatrix,
  encodeEan13,
  encodeEan8,
  encodeGs1128,
  encodeGs1DataMatrix,
  encodeItf14,
  encodeLinear,
  encodeQr,
  escpos,
  EscPosBuilder,
  fieldsOf,
  gs1CheckDigit,
  gs1ElementString,
  gs1HumanReadable,
  gtin14FromGtin,
  isValidGs1,
  kurusFigures,
  LABEL_STOCKS,
  labelTargetOf,
  layoutDataMatrix,
  layoutLabel,
  layoutLinear,
  layoutOffsetsProblems,
  layoutQr,
  linearRects,
  linearSvgElements,
  MARK_INSET_MM,
  MAX_NUMBERED_LABELS,
  MAX_OFFSET_MM,
  measureText,
  MM_PER_INCH,
  numberedLabelPages,
  offsetTemplate,
  parseGs1,
  parseNetworkAddress,
  POINT_IN_MM,
  printedLength,
  PrinterError,
  printerProblems,
  promissoryNoteFields,
  promissoryNoteTemplate,
  qrByteCapacity,
  qrSvgElements,
  RAW_PORT,
  readVariableMeasureEan13,
  renderBarcodeSvg,
  renderDrawerKick,
  renderEpl,
  renderFormPage,
  renderLabelPayload,
  renderLabelsHtml,
  renderLabelSvg,
  renderReceipt,
  renderTspl,
  renderZpl,
  smsUri,
  stockLabelTemplate,
  templateFields,
  tsplString,
  variableMeasureEan13,
  whatsAppChatUrl,
  wrapLabelText,
  wrapReceiptText,
  zplFieldData,
};
export type {
  AmountToWords,
  Barcode,
  BarcodeErrorCode,
  BarcodeItem,
  BarcodeSvgOptions,
  Box,
  BoxItem,
  CalibrationMeasure,
  CalibrationPage,
  ChequeInput,
  CodePage,
  CodePageId,
  CutKind,
  DataMatrixCode,
  DataMatrixItem,
  DataMatrixOptions,
  DrawerPin,
  EplOptions,
  EscPosCommands,
  FormPage,
  FormPageOptions,
  FormSheet,
  Gs1Data,
  Gs1Element,
  Gs1Field,
  Gs1Form,
  Gs1Input,
  Gs1Measure,
  Gs1ParseError,
  Gs1ParseErrorCode,
  ImageItem,
  InstrumentOptions,
  LabelData,
  LabelItem,
  LabelItemBase,
  LabelItemType,
  LabelLayout,
  LabelPage,
  LabelPaperName,
  LabelPayload,
  LabelsHtmlOptions,
  LabelStock,
  LabelStockId,
  LabelSvg,
  LabelSvgOptions,
  LabelTarget,
  LabelTemplate,
  LabelWarning,
  LabelWarningCode,
  LayoutOffsetProblem,
  LayoutOffsets,
  LayoutOptions,
  LinearBarcode,
  LinearLayout,
  LinearLayoutOptions,
  LinearSymbology,
  LinearText,
  LineItem,
  MeasureTextOptions,
  MessageLinkOptions,
  MonoBitmap,
  NetworkAddress,
  NoteParty,
  NumberedLabelOptions,
  OffsetMm,
  PaperWidth,
  ParseGs1Options,
  ParseGs1Result,
  Primitive,
  Printer,
  PrinterConnection,
  PrinterErrorCode,
  PrinterInput,
  PrinterLanguage,
  PrinterMedia,
  PrinterPaper,
  PrintMethod,
  PrintProblem,
  PrintProblemCode,
  PromissoryNoteInput,
  QrCode,
  QrEcc,
  QrItem,
  QrLayout,
  QrOptions,
  Receipt,
  ReceiptBlock,
  ReceiptOptions,
  StockLabelOptions,
  Symbology,
  TextAlign,
  TextFont,
  TextItem,
  TextSize,
  ThermalOptions,
  VariableMeasure,
  VariableMeasureRule,
  WrapLabelTextOptions,
  WrappedText,
};
