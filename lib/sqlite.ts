// The SQLite entry: printers with their paper memory and the persistent print queue with its
// history, on @handijitcom/data. This file holds no logic; the list below IS the public contract.
import { createPrintQueue } from "./sqlite/print-queue";
import type {
  DrainResult,
  PrintQueue,
  PrintSender,
} from "./sqlite/print-queue";
import { createPrintStore } from "./sqlite/print-store";
import type {
  ClaimedPrintJob,
  ListPrintJobsOptions,
  PrintJob,
  PrintJobInput,
  PrintJobKind,
  PrintJobStatus,
  PrintPayload,
  PrintStore,
} from "./sqlite/print-store";
import { PrintStoreError } from "./sqlite/print-store-error";
import type { PrintStoreErrorCode } from "./sqlite/print-store-error";
import {
  PRINT_MODULE,
  migratePrintSchema,
  PRINT_SCHEMA_V1_SQL,
  PRINT_SCHEMA_VERSION,
  printSchemaVersion,
} from "./sqlite/schema";
import type { MigratePrintOptions } from "./sqlite/schema";
import { PRINT_TABLES } from "./sqlite/tables";

export {
  PRINT_MODULE,
  createPrintQueue,
  createPrintStore,
  migratePrintSchema,
  PRINT_SCHEMA_V1_SQL,
  PRINT_SCHEMA_VERSION,
  PRINT_TABLES,
  printSchemaVersion,
  PrintStoreError,
};
export type {
  ClaimedPrintJob,
  DrainResult,
  ListPrintJobsOptions,
  MigratePrintOptions,
  PrintJob,
  PrintJobInput,
  PrintJobKind,
  PrintJobStatus,
  PrintPayload,
  PrintQueue,
  PrintSender,
  PrintStore,
  PrintStoreErrorCode,
};
