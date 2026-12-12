import { ServiceError } from "@handijitcom/data";
import type { JsonValue } from "@handijitcom/data";
import type { PrintProblem, PrintProblemCode } from "@handijitcom/print";

/**
 * Why the print store refused a call, in the ORTAK §10 codes:
 *
 * - `NOT_FOUND`: no printer or job with that id, or no active default printer for the media.
 * - `INVALID`: a printer's settings or a job's input do not hold; `fields` and `problems` say
 *   which.
 * - `WRONG_STATUS`: the printer is passive, or the job is not in a state the call works on
 *   (retrying a printed job, cancelling one that is printing); `details.reason` says which.
 */
type PrintStoreErrorCode = "NOT_FOUND" | "INVALID" | "WRONG_STATUS";

/** The sentence a form shows beside the field at fault, per problem. */
const PROBLEM_TEXTS: Readonly<Record<PrintProblemCode, string>> = {
  NAME_REQUIRED: "Ad gerekli.",
  INVALID_ADDRESS:
    "Adres geçersiz; ana makine ve isteğe bağlı port yazın (ör. 192.168.1.50:9100).",
  ADDRESS_REQUIRED: "Sistemdeki yazıcı adı gerekli.",
  LANGUAGE_NEEDS_NETWORK: "Bu dil yalnız ağ yazıcısında kullanılır.",
  LANGUAGE_NEEDS_DRIVER: "Sayfa yazdırma yalnız sürücülü yazıcıda kullanılır.",
  LANGUAGE_MEDIA_MISMATCH: "Yazıcı dili kâğıt türüne uymuyor.",
  INVALID_DPI: "Çözünürlük geçersiz.",
  INVALID_PAPER: "Kâğıt ölçüleri geçersiz.",
  INVALID_CODE_PAGE: "Kod sayfası geçersiz.",
  FALLBACK_IS_ITSELF: "Yedek yazıcı yazıcının kendisi olamaz.",
  FALLBACK_NOT_FOUND: "Yedek yazıcı bulunamadı.",
  INVALID_COUNT: "Sayı sıfır ya da pozitif bir tam sayı olmalı.",
};

/** Options of a `PrintStoreError`. */
type PrintStoreErrorOptions = {
  /** For `INVALID`: the fields at fault. */
  problems?: readonly PrintProblem[];
  /** For `WRONG_STATUS`: `printer_passive`, `job_status`, `not_claimed` or `no_payload`. */
  reason?: string;
  /** Facts that go with the refusal: the job's current status. */
  details?: Readonly<Record<string, JsonValue>>;
};

/**
 * A refused call of `@handijitcom/print/sqlite`'s store: `@handijitcom/data`'s `ServiceError`,
 * so the data process's bridge carries it to a screen with its code, its Turkish sentence and
 * the fields to correct (`fields`, one per problem). `problems` keeps the problem codes, which
 * `details.problems` carries across a process.
 */
class PrintStoreError extends ServiceError<PrintStoreErrorCode> {
  /** For `INVALID`: the fields at fault; empty otherwise. */
  readonly problems: readonly PrintProblem[];

  constructor(
    message: string,
    code: PrintStoreErrorCode,
    { problems = [], reason, details = {} }: PrintStoreErrorOptions = {}
  ) {
    super(message, code, {
      fields: problems.map(({ field, code: problem }) => ({
        field,
        message: PROBLEM_TEXTS[problem],
      })),
      details: {
        ...details,
        ...(reason === undefined ? {} : { reason }),
        ...(problems.length === 0
          ? {}
          : {
              problems: problems.map(({ field, code: problem }) => ({
                field,
                code: problem,
              })),
            }),
      },
    });
    this.name = "PrintStoreError";
    this.problems = problems;
  }
}

export type { PrintStoreErrorCode, PrintStoreErrorOptions };
export { PROBLEM_TEXTS, PrintStoreError };
