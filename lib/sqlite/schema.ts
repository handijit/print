import { migrateModule, moduleSchemaVersion } from "@handijitcom/data/sqlite";
import type { SqlConnection, Transaction } from "@handijitcom/data/sqlite";

import { PRINT_TABLES } from "./tables";

/** The module's short name (ORTAK §2): its tables are `print_…`, its version `print_schema`. */
const NAME = "print";

/**
 * Version 1 of the print tables (ORTAK §2; `PRINT_TABLES` declares them). Both
 * auxiliary: integer keys, never synced, in the backup.
 *
 * - `print_printer`: a printer and its paper memory. Sizes are whole micrometres (no `REAL`,
 *   ORTAK §4); a receipt roll has height 0 and prints at its content's length. One default printer
 *   per media.
 * - `print_job`: a job from the moment it is queued. `payload` is what the printer is sent (raw
 *   commands, or the HTML of a page job as UTF-8) and `fallback_payload` the same job rendered
 *   for the fallback printer; both are dropped once the job is printed, so the history keeps
 *   what was printed (`items`, the names beside the ids) without its bytes.
 */
const PRINT_SCHEMA_V1_SQL = `
CREATE TABLE print_printer (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  connection TEXT NOT NULL CHECK (connection IN ('network', 'driver')),
  address TEXT NOT NULL DEFAULT '',
  language TEXT NOT NULL CHECK (language IN ('zpl', 'tspl', 'epl', 'escpos', 'page')),
  media TEXT NOT NULL CHECK (media IN ('label', 'receipt', 'sheet')),
  dpi INTEGER NOT NULL DEFAULT 203 CHECK (dpi IN (203, 300, 600)),
  width_um INTEGER NOT NULL CHECK (width_um > 0),
  height_um INTEGER NOT NULL CHECK (height_um >= 0),
  gap_um INTEGER NOT NULL DEFAULT 0 CHECK (gap_um >= 0),
  code_page TEXT CHECK (code_page IS NULL OR code_page IN ('pc857', 'wpc1254', 'pc437')),
  direction INTEGER CHECK (direction IS NULL OR direction IN (0, 1)),
  fallback_printer_id INTEGER REFERENCES print_printer (id) ON DELETE SET NULL,
  is_default INTEGER NOT NULL DEFAULT 0 CHECK (is_default IN (0, 1)),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'passive')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE UNIQUE INDEX print_printer_default_idx ON print_printer (media) WHERE is_default = 1;

CREATE TABLE print_job (
  id INTEGER PRIMARY KEY,
  queued_at TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('label', 'receipt', 'document')),
  title TEXT NOT NULL DEFAULT '',
  template_id TEXT,
  template_revision INTEGER,
  printer_id INTEGER REFERENCES print_printer (id) ON DELETE SET NULL,
  printer_name TEXT NOT NULL DEFAULT '',
  target TEXT NOT NULL CHECK (target IN ('printer', 'pdf')),
  labels INTEGER NOT NULL DEFAULT 1 CHECK (labels >= 0),
  copies INTEGER NOT NULL DEFAULT 1 CHECK (copies >= 0),
  origin TEXT NOT NULL DEFAULT 'manual',
  source_type TEXT,
  source_id TEXT,
  user_id TEXT,
  device TEXT,
  items TEXT NOT NULL DEFAULT '[]',
  payload_kind TEXT CHECK (payload_kind IS NULL OR payload_kind IN ('raw', 'html')),
  payload BLOB,
  page_width_um INTEGER,
  page_height_um INTEGER,
  fallback_printer_id INTEGER REFERENCES print_printer (id) ON DELETE SET NULL,
  fallback_payload_kind TEXT
    CHECK (fallback_payload_kind IS NULL OR fallback_payload_kind IN ('raw', 'html')),
  fallback_payload BLOB,
  status TEXT NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued', 'printing', 'sent', 'redirected', 'failed', 'cancelled')),
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  error TEXT,
  started_at TEXT,
  finished_at TEXT,
  CHECK ((source_type IS NULL) = (source_id IS NULL)),
  CHECK ((template_id IS NULL) = (template_revision IS NULL)),
  CHECK ((payload_kind = 'html') = (page_width_um IS NOT NULL AND page_height_um IS NOT NULL)
    OR fallback_payload_kind = 'html')
);
CREATE INDEX print_job_queue_idx ON print_job (status, id);
CREATE INDEX print_job_queued_at_idx ON print_job (queued_at);
`;

/** The steps, in order: step `n` takes the tables from version `n - 1` to `n`. */
const STEPS: readonly string[] = [PRINT_SCHEMA_V1_SQL];

/** The version this package's store expects. */
const PRINT_SCHEMA_VERSION = STEPS.length;

/** Options of `migratePrintSchema`. */
type MigratePrintOptions = {
  /** The host's transaction helper; default: savepoints, which nest in the host's transaction. */
  transaction?: Transaction;
};

/**
 * Brings the print tables to `PRINT_SCHEMA_VERSION` inside one transaction and records it in
 * `print_schema`, through `@handijitcom/data`'s module migration (ORTAK §8).
 * Idempotent. Call it from a step of the host's own migration chain, after `migrateDataTables`.
 * A database newer than this package throws data's `SchemaTooNewError` instead of being changed.
 */
const migratePrintSchema = (
  db: SqlConnection,
  { transaction }: MigratePrintOptions = {}
): { from: number; to: number } =>
  migrateModule(db, {
    name: NAME,
    steps: STEPS,
    ...(transaction === undefined ? {} : { transaction }),
  });

/** The version of the print tables in `db` (0 when there are none). Reads only. */
const printSchemaVersion = (db: SqlConnection): number =>
  moduleSchemaVersion(db, NAME);

/**
 * The module as an engine's migration chain takes it (`@handijitcom/engine-kit`'s
 * `defineEngineModule`, ORTAK §8): every engine declares it from here, so its name, layer, tables
 * and steps never drift between engines. It references no other module's tables (`after` is
 * empty).
 */
const PRINT_MODULE = Object.freeze({
  name: "print",
  layer: "infrastructure",
  tables: Object.freeze(Object.values(PRINT_TABLES)),
  steps: STEPS,
  after: Object.freeze([]),
} as const);

export type { MigratePrintOptions };
export {
  PRINT_MODULE,
  migratePrintSchema,
  PRINT_SCHEMA_V1_SQL,
  PRINT_SCHEMA_VERSION,
  printSchemaVersion,
};
