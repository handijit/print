import type { DataContext, SqlValue } from "@handijitcom/data/sqlite";
import { printerProblems } from "@handijitcom/print";
import type {
  Printer,
  PrinterInput,
  PrinterMedia,
  PrintProblem,
} from "@handijitcom/print";

import { PrintStoreError } from "./print-store-error";
import type { PrinterRow } from "./rows";
import { toMm, toPrinter, toUm } from "./rows";

/** What a job is: labels, a receipt or a document (A4, A5). */
type PrintJobKind = "label" | "receipt" | "document";

/**
 * Where a job is in the queue: `queued`, `printing` (claimed by a sender), then `sent`,
 * `redirected` (printed on the fallback printer), `failed` or `cancelled`.
 */
type PrintJobStatus =
  "queued" | "printing" | "sent" | "redirected" | "failed" | "cancelled";

/** What a printer is sent for a job. */
type PrintPayload =
  | {
      kind: "raw";
      /** ZPL, TSPL or EPL commands, or ESC/POS bytes; text is kept as UTF-8. */
      data: string | Uint8Array;
    }
  | {
      kind: "html";
      /** The document. */
      html: string;
      /** The page width in millimetres. */
      widthMm: number;
      /** The page height in millimetres, or `"content"` for a roll printed at its content's length. */
      heightMm: number | "content";
    };

/** What `enqueue` takes. */
type PrintJobInput = {
  kind: PrintJobKind;
  /** What the history shows: the template's name, `Raf etiketi`. Default empty. */
  title?: string;
  /**
   * The printer; null renders the job for a PDF (`target: "pdf"`, never claimed by the queue:
   * the host makes the PDF and calls `complete`). Absent: the default printer of the kind's
   * media (`label`, `receipt`, `sheet` for a document).
   */
  printerId?: number | null;
  /**
   * Renders the job for a printer: called for the job's printer (or with null for a PDF) and
   * for its fallback printer when it has an active one. `renderLabelPayload(template, pages,
   * labelTargetOf(printer))` for labels.
   */
  render: (printer: Printer | null) => PrintPayload;
  /** Distinct labels (or pages). Default 1. */
  labels?: number;
  /** Copies in all. Default 1. */
  copies?: number;
  /** The `doc-template` template and revision the job was printed from. */
  template?: { id: string; revision: number } | null;
  /** Why it was printed, in the host's words: `manual`, `document`, `reprint`, `lan`. Default `manual`. */
  origin?: string;
  /** The record it was printed for (ORTAK §2: `<short name>.<entity>` and its id, e.g. `workorder.work_order`). */
  source?: { type: string; id: string } | null;
  /** Who asked (an `access` user id); default the data context's signed-in user. */
  userId?: string | null;
  /** The device that asked (a phone on the local network); null for this computer. */
  device?: string | null;
  /** What was printed, JSON-serialisable, so the host can print it again. Default `[]`. */
  items?: unknown;
};

/** A job as the history shows it (without its payload). */
type PrintJob = {
  id: number;
  /** When it was queued, ISO 8601 UTC. */
  queuedAt: string;
  kind: PrintJobKind;
  title: string;
  template: { id: string; revision: number } | null;
  /** The printer it went to (the fallback after a redirect); null for a PDF or a deleted printer. */
  printerId: number | null;
  /** The printer's name when the job was queued or redirected, kept after the printer is deleted. */
  printerName: string;
  target: "printer" | "pdf";
  labels: number;
  copies: number;
  origin: string;
  source: { type: string; id: string } | null;
  userId: string | null;
  device: string | null;
  items: unknown;
  status: PrintJobStatus;
  /** How many times a sender claimed it. */
  attempts: number;
  /**
   * Why it failed: a `PrinterErrorCode` (`UNREACHABLE`, `TIMEOUT` …), `INTERRUPTED` (the program
   * stopped while it printed), `PRINTER_GONE`, `PRINTER_PASSIVE`, or the sender's message.
   */
  error: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  /** Whether its payload is still kept (a queued, failed or cancelled job), so `retry` works. */
  hasPayload: boolean;
};

/** A job a sender claimed: what to send, and where. */
type ClaimedPrintJob = {
  job: PrintJob;
  printer: Printer;
  payload: PrintPayload;
  /** The fallback printer and the job rendered for it; null when there is none. */
  fallback: { printer: Printer; payload: PrintPayload } | null;
};

/** Options of `listJobs`. */
type ListPrintJobsOptions = {
  /** Rows per page, 1–500. Default 50. */
  limit?: number;
  /** The `next` of the previous page: jobs older than this id. */
  before?: number | null;
  /** Only jobs in these states. */
  status?: readonly PrintJobStatus[];
};

type JobRow = {
  id: number;
  queued_at: string;
  kind: PrintJobKind;
  title: string;
  template_id: string | null;
  template_revision: number | null;
  printer_id: number | null;
  printer_name: string;
  target: "printer" | "pdf";
  labels: number;
  copies: number;
  origin: string;
  source_type: string | null;
  source_id: string | null;
  user_id: string | null;
  device: string | null;
  items: string;
  payload_kind: "raw" | "html" | null;
  payload: Uint8Array | null;
  page_width_um: number | null;
  page_height_um: number | null;
  fallback_printer_id: number | null;
  fallback_payload_kind: "raw" | "html" | null;
  fallback_payload: Uint8Array | null;
  status: PrintJobStatus;
  attempts: number;
  error: string | null;
  started_at: string | null;
  finished_at: string | null;
};

/** The print store of one data file (`createPrintStore`). */
type PrintStore = {
  listPrinters(): Printer[];
  getPrinter(id: number): Printer | null;
  savePrinter(input: PrinterInput): Printer;
  removePrinter(id: number): void;
  choosePrinter(media: PrinterMedia): Printer | null;
  rememberPaper(
    id: number,
    paper: { widthMm: number; heightMm: number; gapMm: number }
  ): Printer;
  enqueue(input: PrintJobInput): PrintJob;
  claimNext(): ClaimedPrintJob | null;
  complete(id: number, options?: { redirected?: boolean }): PrintJob;
  fail(id: number, error: string): PrintJob;
  retry(id: number): PrintJob;
  cancel(id: number): PrintJob;
  recover(): number;
  getJob(id: number): PrintJob | null;
  listJobs(options?: ListPrintJobsOptions): {
    rows: PrintJob[];
    next: number | null;
  };
  queueLength(): number;
  pruneJobs(before: string): number;
};

/** A job row as `JOB_COLUMNS` reads it: without its payloads, with whether it has one. */
type HistoryRow = Omit<
  JobRow,
  | "payload"
  | "page_width_um"
  | "page_height_um"
  | "fallback_payload_kind"
  | "fallback_payload"
> & { has_payload: number };

const MEDIA_OF: Readonly<Record<PrintJobKind, PrinterMedia>> = {
  label: "label",
  receipt: "receipt",
  document: "sheet",
};
const FINISHED: readonly PrintJobStatus[] = [
  "sent",
  "redirected",
  "failed",
  "cancelled",
];
const MAX_LIMIT = 500;
const JOB_COLUMNS = `id, queued_at, kind, title, template_id, template_revision, printer_id,
  printer_name, target, labels, copies, origin, source_type, source_id, user_id, device, items,
  payload_kind, payload IS NOT NULL AS has_payload, fallback_printer_id, status, attempts, error, started_at,
  finished_at`;

const encoder = new TextEncoder();
const decoder = new TextDecoder();

const toJob = (row: HistoryRow): PrintJob => ({
  id: row.id,
  queuedAt: row.queued_at,
  kind: row.kind,
  title: row.title,
  template:
    row.template_id === null
      ? null
      : // The table keeps the two together.
        { id: row.template_id, revision: row.template_revision as number },
  printerId: row.printer_id,
  printerName: row.printer_name,
  target: row.target,
  labels: row.labels,
  copies: row.copies,
  origin: row.origin,
  source:
    row.source_type === null || row.source_id === null
      ? null
      : { type: row.source_type, id: row.source_id },
  userId: row.user_id,
  device: row.device,
  items: JSON.parse(row.items) as unknown,
  status: row.status,
  attempts: row.attempts,
  error: row.error,
  startedAt: row.started_at,
  finishedAt: row.finished_at,
  hasPayload: row.has_payload === 1,
});

/** A payload as the columns keep it: its kind and bytes, and the page size of a page job. */
const payloadColumns = (
  payload: PrintPayload
): {
  kind: "raw" | "html";
  bytes: Uint8Array;
  width: number | null;
  height: number | null;
} =>
  payload.kind === "raw"
    ? {
        kind: "raw",
        bytes:
          typeof payload.data === "string"
            ? encoder.encode(payload.data)
            : payload.data,
        width: null,
        height: null,
      }
    : {
        kind: "html",
        bytes: encoder.encode(payload.html),
        width: toUm(payload.widthMm),
        height: payload.heightMm === "content" ? 0 : toUm(payload.heightMm),
      };

const payloadOf = (
  kind: "raw" | "html",
  bytes: Uint8Array,
  width: number | null,
  height: number | null
): PrintPayload =>
  kind === "raw"
    ? { kind: "raw", data: new Uint8Array(bytes) }
    : {
        kind: "html",
        html: decoder.decode(bytes),
        // A page job always has its size; 0 is a roll's height.
        widthMm: toMm(width as number),
        heightMm: height === 0 ? "content" : toMm(height as number),
      };

const invalid = (message: string, problems: readonly PrintProblem[]): never => {
  throw new PrintStoreError(message, "INVALID", { problems });
};

const isCount = (value: number): boolean =>
  Number.isSafeInteger(value) && value >= 0;

/**
 * The print store over the host's data context: printers with their paper memory and default
 * per media, and the persistent print queue with its history (`print_printer`, `print_job`;
 * ORTAK §2). Every write runs in the context's transaction and stamps the file's
 * clock. `migratePrintSchema` must have run.
 */
const createPrintStore = (data: DataContext): PrintStore => {
  const { db, transaction, now } = data;
  const run = (sql: string, ...params: SqlValue[]) =>
    db.prepare(sql).run(...params);
  const get = <T>(sql: string, ...params: SqlValue[]): T | undefined =>
    db.prepare(sql).get(...params) as T | undefined;
  const all = <T>(sql: string, ...params: SqlValue[]): T[] =>
    db.prepare(sql).all(...params) as T[];

  // ------------------------------------------------------------------------------ printers

  const printerRow = (id: number): PrinterRow | undefined =>
    get<PrinterRow>("SELECT * FROM print_printer WHERE id = ?", id);

  const mustPrinter = (id: number): PrinterRow => {
    const row = printerRow(id);
    if (row === undefined) {
      throw new PrintStoreError("Yazıcı bulunamadı.", "NOT_FOUND");
    }
    return row;
  };

  /** Every printer: defaults first, then by name and id. */
  const listPrinters = (): Printer[] =>
    all<PrinterRow>(
      "SELECT * FROM print_printer ORDER BY is_default DESC, name, id"
    ).map(toPrinter);

  /** One printer, or null. */
  const getPrinter = (id: number): Printer | null => {
    const row = printerRow(id);
    return row === undefined ? null : toPrinter(row);
  };

  /**
   * Adds a printer (no `id`) or changes one. Throws a `PrintStoreError`: `INVALID` with the
   * fields at fault (`printerProblems`, and a fallback that does not exist), `NOT_FOUND` for a
   * printer that is gone. Making it the default takes the mark from its media's other printer.
   */
  const savePrinter = (input: PrinterInput): Printer => {
    const problems = printerProblems(input);
    if (
      input.fallbackPrinterId !== null &&
      input.fallbackPrinterId !== input.id &&
      printerRow(input.fallbackPrinterId) === undefined
    ) {
      problems.push({ field: "fallbackPrinterId", code: "FALLBACK_NOT_FOUND" });
    }
    if (problems.length > 0)
      invalid("Yazıcı kaydedilemedi; işaretli alanları düzeltin.", problems);
    return transaction(() => {
      const at = now();
      const id = input.id ?? null;
      if (id !== null) mustPrinter(id);
      if (input.isDefault) {
        run(
          "UPDATE print_printer SET is_default = 0, updated_at = ? WHERE media = ? AND is_default = 1 AND id IS NOT ?",
          at,
          input.media,
          id
        );
      }
      const values: SqlValue[] = [
        input.name.trim(),
        input.connection,
        input.address.trim(),
        input.language,
        input.media,
        input.dpi,
        toUm(input.paper.widthMm),
        toUm(input.paper.heightMm),
        toUm(input.paper.gapMm),
        input.codePage,
        input.direction,
        input.fallbackPrinterId,
        input.isDefault ? 1 : 0,
        input.status,
      ];
      if (id === null) {
        const result = run(
          `INSERT INTO print_printer (name, connection, address, language, media, dpi, width_um,
             height_um, gap_um, code_page, direction, fallback_printer_id, is_default, status,
             created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          ...values,
          at,
          at
        );
        return toPrinter(mustPrinter(Number(result.lastInsertRowid)));
      }
      run(
        `UPDATE print_printer SET name = ?, connection = ?, address = ?, language = ?, media = ?,
           dpi = ?, width_um = ?, height_um = ?, gap_um = ?, code_page = ?, direction = ?,
           fallback_printer_id = ?, is_default = ?, status = ?, updated_at = ?
         WHERE id = ?`,
        ...values,
        at,
        id
      );
      return toPrinter(mustPrinter(id));
    });
  };

  /**
   * Deletes a printer. Printers that fell back on it lose their fallback; its jobs keep its name
   * and lose the link, and queued ones fail when a sender claims them (`PRINTER_GONE`).
   */
  const removePrinter = (id: number): void => {
    transaction(() => {
      mustPrinter(id);
      run(
        "UPDATE print_printer SET fallback_printer_id = NULL, updated_at = ? WHERE fallback_printer_id = ?",
        now(),
        id
      );
      run("UPDATE print_job SET printer_id = NULL WHERE printer_id = ?", id);
      run(
        "UPDATE print_job SET fallback_printer_id = NULL WHERE fallback_printer_id = ?",
        id
      );
      run("DELETE FROM print_printer WHERE id = ?", id);
    });
  };

  /** The default printer of a media when it is active; null when there is none. */
  const choosePrinter = (media: PrinterMedia): Printer | null => {
    const row = get<PrinterRow>(
      "SELECT * FROM print_printer WHERE media = ? AND is_default = 1 AND status = 'active'",
      media
    );
    return row === undefined ? null : toPrinter(row);
  };

  /**
   * The paper memory: keeps the size a printer was last used with (a label size picked in the
   * print dialog). Throws `NOT_FOUND`, or `INVALID` for a size the printer's media cannot have.
   */
  const rememberPaper = (
    id: number,
    paper: { widthMm: number; heightMm: number; gapMm: number }
  ): Printer =>
    transaction(() => {
      const current = toPrinter(mustPrinter(id));
      const problems = printerProblems({ ...current, paper }).filter(
        (problem) => problem.field === "paper"
      );
      if (problems.length > 0) invalid("Kâğıt ölçüleri geçersiz.", problems);
      run(
        "UPDATE print_printer SET width_um = ?, height_um = ?, gap_um = ?, updated_at = ? WHERE id = ?",
        toUm(paper.widthMm),
        toUm(paper.heightMm),
        toUm(paper.gapMm),
        now(),
        id
      );
      return toPrinter(mustPrinter(id));
    });

  // ---------------------------------------------------------------------------------- jobs

  const jobRow = (id: number) =>
    get<HistoryRow>(`SELECT ${JOB_COLUMNS} FROM print_job WHERE id = ?`, id);

  const mustJob = (id: number) => {
    const row = jobRow(id);
    if (row === undefined) {
      throw new PrintStoreError("Yazdırma işi bulunamadı.", "NOT_FOUND");
    }
    return row;
  };

  /** One job of the history, or null. */
  const getJob = (id: number): PrintJob | null => {
    const row = jobRow(id);
    return row === undefined ? null : toJob(row);
  };

  /**
   * Queues a job: renders it for its printer (and that printer's active fallback) through
   * `input.render` and keeps the payloads until it is printed. A job without a printer
   * (`printerId: null`) is a PDF the host makes itself. Throws a `PrintStoreError`: `NOT_FOUND`
   * for a printer that is not there (or no default for the media), `WRONG_STATUS` for a passive printer, `INVALID`
   * for counts that are not whole numbers from 0.
   */
  const enqueue = (input: PrintJobInput): PrintJob =>
    transaction(() => {
      const labels = input.labels ?? 1;
      const copies = input.copies ?? 1;
      const problems: PrintProblem[] = [];
      if (!isCount(labels))
        problems.push({ field: "labels", code: "INVALID_COUNT" });
      if (!isCount(copies))
        problems.push({ field: "copies", code: "INVALID_COUNT" });
      if (problems.length > 0)
        invalid("İş kuyruğa alınamadı; sayılar geçersiz.", problems);
      let printer: Printer | null = null;
      if (input.printerId === undefined) {
        printer = choosePrinter(MEDIA_OF[input.kind]);
        if (printer === null) {
          throw new PrintStoreError(
            "Bu iş için etkin bir varsayılan yazıcı yok.",
            "NOT_FOUND",
            { details: { media: MEDIA_OF[input.kind] } }
          );
        }
      } else if (input.printerId !== null) {
        printer = toPrinter(mustPrinter(input.printerId));
        if (printer.status !== "active") {
          throw new PrintStoreError(
            "Yazıcı pasif; iş gönderilemez.",
            "WRONG_STATUS",
            { reason: "printer_passive" }
          );
        }
      }
      const main = payloadColumns(input.render(printer));
      const backupRow =
        printer?.fallbackPrinterId === null || printer === null
          ? undefined
          : printerRow(printer.fallbackPrinterId);
      const backup =
        backupRow === undefined || backupRow.status !== "active"
          ? null
          : toPrinter(backupRow);
      const second =
        backup === null ? null : payloadColumns(input.render(backup));
      const at = now();
      const result = run(
        `INSERT INTO print_job (queued_at, kind, title, template_id, template_revision,
           printer_id, printer_name, target, labels, copies, origin, source_type, source_id,
           user_id, device, items, payload_kind, payload, page_width_um, page_height_um,
           fallback_printer_id, fallback_payload_kind, fallback_payload, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'queued')`,
        at,
        input.kind,
        input.title ?? "",
        input.template?.id ?? null,
        input.template?.revision ?? null,
        printer?.id ?? null,
        printer?.name ?? "",
        printer === null ? "pdf" : "printer",
        labels,
        copies,
        input.origin ?? "manual",
        input.source?.type ?? null,
        input.source?.id ?? null,
        input.userId === undefined ? data.actor() : input.userId,
        input.device ?? null,
        JSON.stringify(input.items ?? []),
        main.kind,
        main.bytes,
        // A page job's size is the job's, whichever printer takes the page.
        main.width ?? second?.width ?? null,
        main.height ?? second?.height ?? null,
        backup?.id ?? null,
        second?.kind ?? null,
        second?.bytes ?? null
      );
      return toJob(mustJob(Number(result.lastInsertRowid)));
    });

  /**
   * Hands the oldest queued printer job to a sender: marks it `printing`, counts the attempt and
   * returns what to send where. A job whose printer was deleted or made passive meanwhile fails
   * (`PRINTER_GONE`, `PRINTER_PASSIVE`) and the next one is taken. Null when the queue is empty.
   */
  const claimNext = (): ClaimedPrintJob | null =>
    transaction(() => {
      for (;;) {
        const row = get<JobRow>(
          "SELECT * FROM print_job WHERE status = 'queued' AND target = 'printer' ORDER BY id LIMIT 1"
        );
        if (row === undefined) return null;
        const at = now();
        const printer =
          row.printer_id === null ? undefined : printerRow(row.printer_id);
        if (printer === undefined || printer.status !== "active") {
          run(
            "UPDATE print_job SET status = 'failed', error = ?, finished_at = ? WHERE id = ?",
            printer === undefined ? "PRINTER_GONE" : "PRINTER_PASSIVE",
            at,
            row.id
          );
          continue;
        }
        // Only a job still queued is claimed, so two senders never take the same one.
        run(
          "UPDATE print_job SET status = 'printing', attempts = attempts + 1, error = NULL, started_at = ?, finished_at = NULL WHERE id = ? AND status = 'queued'",
          at,
          row.id
        );
        const backup =
          row.fallback_printer_id === null
            ? undefined
            : printerRow(row.fallback_printer_id);
        return {
          job: toJob(mustJob(row.id)),
          printer: toPrinter(printer),
          payload: payloadOf(
            row.payload_kind as "raw" | "html",
            row.payload as Uint8Array,
            row.page_width_um,
            row.page_height_um
          ),
          fallback:
            backup === undefined ||
            backup.status !== "active" ||
            row.fallback_payload === null
              ? null
              : {
                  printer: toPrinter(backup),
                  payload: payloadOf(
                    row.fallback_payload_kind as "raw" | "html",
                    row.fallback_payload,
                    row.page_width_um,
                    row.page_height_um
                  ),
                },
        };
      }
    });

  const moveJob = (
    id: number,
    from: readonly PrintJobStatus[],
    change: (row: HistoryRow) => void
  ): PrintJob =>
    transaction(() => {
      const row = mustJob(id);
      if (!from.includes(row.status)) {
        throw new PrintStoreError(
          "İş bu durumdayken bu işlem yapılamaz.",
          "WRONG_STATUS",
          { reason: "job_status", details: { status: row.status } }
        );
      }
      change(row);
      return toJob(mustJob(id));
    });

  /**
   * Records that a job was printed: `sent`, or `redirected` with `{ redirected: true }` when the
   * fallback printed it (the job then names the fallback). A PDF job is completed from
   * `queued`; a printer job from `printing`. Its payloads are dropped.
   */
  const complete = (
    id: number,
    options: { redirected?: boolean } = {}
  ): PrintJob =>
    moveJob(id, ["printing", "queued"], (row) => {
      if (row.status === "queued" && row.target !== "pdf") {
        throw new PrintStoreError(
          "İş yazıcı kuyruğunda; önce gönderilmesi gerekir.",
          "WRONG_STATUS",
          { reason: "not_claimed" }
        );
      }
      const at = now();
      const fallback =
        options.redirected === true && row.fallback_printer_id !== null
          ? printerRow(row.fallback_printer_id)
          : undefined;
      run(
        `UPDATE print_job SET status = ?, error = NULL, finished_at = ?, started_at = COALESCE(started_at, ?),
           printer_id = COALESCE(?, printer_id), printer_name = COALESCE(?, printer_name),
           payload = NULL, fallback_payload = NULL
         WHERE id = ?`,
        options.redirected === true ? "redirected" : "sent",
        at,
        at,
        fallback?.id ?? null,
        fallback?.name ?? null,
        id
      );
    });

  /** Records that a claimed job failed, with why (`PrinterErrorCode` or a message); keeps its payload. */
  const fail = (id: number, error: string): PrintJob =>
    moveJob(id, ["printing", "queued"], () => {
      run(
        "UPDATE print_job SET status = 'failed', error = ?, finished_at = ? WHERE id = ?",
        error,
        now(),
        id
      );
    });

  /** Puts a failed or cancelled job back in the queue (it still has its payload). */
  const retry = (id: number): PrintJob =>
    moveJob(id, ["failed", "cancelled"], (row) => {
      if (row.has_payload !== 1) {
        throw new PrintStoreError(
          "İşin içeriği saklanmamış; yeniden gönderilemez.",
          "WRONG_STATUS",
          { reason: "no_payload" }
        );
      }
      run(
        "UPDATE print_job SET status = 'queued', error = NULL, started_at = NULL, finished_at = NULL WHERE id = ?",
        id
      );
    });

  /** Takes a queued or failed job out of the queue; `retry` can bring it back. */
  const cancel = (id: number): PrintJob =>
    moveJob(id, ["queued", "failed"], () => {
      run(
        "UPDATE print_job SET status = 'cancelled', finished_at = ? WHERE id = ?",
        now(),
        id
      );
    });

  /**
   * After a restart: jobs left `printing` (the program stopped while it sent them) fail as
   * `INTERRUPTED`, never resent by themselves, since the printer may have printed them. Returns
   * how many. Call it once when the program opens the file, before the queue runs.
   */
  const recover = (): number =>
    transaction(() =>
      Number(
        run(
          "UPDATE print_job SET status = 'failed', error = 'INTERRUPTED', finished_at = ? WHERE status = 'printing'",
          now()
        ).changes
      )
    );

  /** The history, newest first, a page at a time (keyset by id). */
  const listJobs = (
    options: ListPrintJobsOptions = {}
  ): { rows: PrintJob[]; next: number | null } => {
    const limit = Math.min(
      MAX_LIMIT,
      Math.max(1, Math.floor(options.limit ?? 50))
    );
    const statuses = options.status ?? [];
    const where = [
      ...(options.before === undefined || options.before === null
        ? []
        : ["id < ?"]),
      ...(statuses.length === 0
        ? []
        : [`status IN (${statuses.map(() => "?").join(", ")})`]),
    ];
    const params: SqlValue[] = [
      ...(options.before === undefined || options.before === null
        ? []
        : [options.before]),
      ...statuses,
    ];
    const rows = all<HistoryRow>(
      `SELECT ${JOB_COLUMNS} FROM print_job${where.length === 0 ? "" : ` WHERE ${where.join(" AND ")}`}
       ORDER BY id DESC LIMIT ?`,
      ...params,
      limit + 1
    );
    const page = rows.slice(0, limit).map(toJob);
    return {
      rows: page,
      next: rows.length > limit ? (page[page.length - 1] as PrintJob).id : null,
    };
  };

  /** Jobs waiting for a sender. */
  const queueLength = (): number =>
    (
      get<{ n: number }>(
        "SELECT COUNT(*) AS n FROM print_job WHERE status = 'queued' AND target = 'printer'"
      ) as { n: number }
    ).n;

  /** Deletes finished jobs queued before an instant (ISO 8601 UTC); returns how many. */
  const pruneJobs = (before: string): number =>
    transaction(() =>
      Number(
        run(
          `DELETE FROM print_job WHERE queued_at < ? AND status IN (${FINISHED.map(() => "?").join(", ")})`,
          before,
          ...FINISHED
        ).changes
      )
    );

  return {
    listPrinters,
    getPrinter,
    savePrinter,
    removePrinter,
    choosePrinter,
    rememberPaper,
    enqueue,
    claimNext,
    complete,
    fail,
    retry,
    cancel,
    recover,
    getJob,
    listJobs,
    queueLength,
    pruneJobs,
  };
};

export type {
  ClaimedPrintJob,
  ListPrintJobsOptions,
  PrintJob,
  PrintJobInput,
  PrintJobKind,
  PrintJobStatus,
  PrintPayload,
  PrintStore,
};
export { createPrintStore };
