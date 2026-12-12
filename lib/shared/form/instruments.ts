import type { LabelData, LabelItem, LabelTemplate } from "../../types/label";
import { POINT_IN_MM } from "../label/units.constants";

/** The layout's line height in font sizes (`layoutLabel`). */
const LINE_HEIGHT = 1.15;

/**
 * Writes an amount in words in its currency: given the same amount, the currency and the
 * minor unit digits as the figures, so the number cannot differ. The currency's name and its
 * minor unit are the function's to write: `@handijitcom/tr`'s `liraInWords` (349050 → "üç bin
 * dört yüz doksan lira elli kuruş") knows only TRY, so bind it for TRY alone and refuse any
 * other currency (README, "A cheque on a bank's leaf"): a EUR cheque whose words say "lira" is
 * a lira cheque, as the words prevail over the figures (TTK 676, for notes by 778/2-c and for
 * cheques by 818/1-b).
 */
type AmountToWords = (
  amount: number,
  currency: string,
  minorDigits: number
) => string;

/** How a cheque's or a note's values are written. */
type InstrumentOptions = {
  /** The amount in words. */
  amountToWords: AmountToWords;
  /** The character written on both sides of the figures and the words. Default `"#"`. */
  guard?: string;
  /**
   * The currency's minor unit digits (ORTAK §4: TRY, USD, EUR 2; JPY 0; KWD and
   * `HAS-G` 3), from `@handijitcom/tr-codes`' `minorUnitOf(currency)`; a whole number 0–3.
   * Default 2. The amount is held in this minor unit, so JPY 3750 is "3.750", KWD 3750
   * "3,750".
   */
  minorDigits?: number;
};

/** What a drawer writes on a bank's cheque leaf; the leaf carries the rest. */
type ChequeInput = {
  /** In the currency's minor unit (kuruş for TRY; `minorDigits`); a whole number above 0. */
  amount: number;
  /** ISO 4217, e.g. `"TRY"`. */
  currency: string;
  /** The day the cheque is drawn (keşide tarihi), `YYYY-MM-DD`. */
  date: string;
  /** Where it is drawn (keşide yeri). */
  place: string;
  /** Who it is paid to (lehtar); empty for a bearer cheque. */
  payee: string;
};

/** A note (bono, emre yazılı senet) and what TTK 776 asks of it. */
type PromissoryNoteInput = {
  /** In the currency's minor unit (kuruş for TRY; `minorDigits`); a whole number above 0. */
  amount: number;
  /** ISO 4217. */
  currency: string;
  /** The day it is drawn up (düzenlenme tarihi), `YYYY-MM-DD`. */
  issueDate: string;
  /** Where it is drawn up (düzenlenme yeri). */
  issuePlace: string;
  /** The due day (vade), `YYYY-MM-DD`, not before `issueDate`; null for payment at sight (TTK 777/2). */
  dueDate: string | null;
  /** Where it is paid (ödeme yeri). */
  paymentPlace: string;
  /** Who it is paid to or to whose order (lehtar). */
  payee: string;
  /** Who promises to pay (düzenleyen, borçlu). */
  debtor: NoteParty;
  /** A guarantor (aval veren, kefil); null when none. */
  guarantor?: NoteParty | null;
  /** The note's number in its series; empty when none. */
  serial?: string;
  /** How the value was received, e.g. "nakden", "malen". Default "nakden". */
  valueReceived?: string;
};

/** A debtor or guarantor of a note. */
type NoteParty = {
  name: string;
  /** Empty when not written. */
  address?: string;
  /** VKN or TCKN; empty when not written. */
  taxId?: string;
};

const ISO_DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** `YYYY-MM-DD` as `DD.MM.YYYY`; throws a `RangeError` for a day that is not on the calendar. */
const dayText = (day: string, caller: string, field: string): string => {
  const match = ISO_DAY.exec(day);
  if (match !== null) {
    const [, year, month, date] = match as unknown as [
      string,
      string,
      string,
      string,
    ];
    const value = new Date(Date.UTC(+year, +month - 1, +date));
    if (
      value.getUTCFullYear() === +year &&
      value.getUTCMonth() === +month - 1 &&
      value.getUTCDate() === +date
    ) {
      return `${date}.${month}.${year}`;
    }
  }
  throw new RangeError(`${caller}: ${field} must be a day as YYYY-MM-DD`);
};

const assertAmount = (amount: number, caller: string): void => {
  if (!Number.isSafeInteger(amount) || amount <= 0) {
    throw new RangeError(
      `${caller}: amount must be a whole number of kuruş above 0`
    );
  }
};

/** The most minor unit digits a currency has (ORTAK §4: KWD, `HAS-G`). */
const MAX_MINOR_DIGITS = 3;

const assertMinorDigits = (minorDigits: number, caller: string): void => {
  if (
    !Number.isInteger(minorDigits) ||
    minorDigits < 0 ||
    minorDigits > MAX_MINOR_DIGITS
  ) {
    throw new RangeError(
      `${caller}: minorDigits must be a whole number from 0 to ${MAX_MINOR_DIGITS}`
    );
  }
};

/**
 * An amount held in its currency's minor unit in Turkish figures: thousands by dots, the
 * minor unit after a comma, 1234567 → "12.345,67"; with `minorDigits` 0 (JPY) 3750 → "3.750",
 * with 3 (KWD, `HAS-G`) 3750 → "3,750". Throws a `RangeError` for an amount that is not a safe
 * integer or `minorDigits` that is not a whole number 0–3.
 */
const kurusFigures = (amount: number, minorDigits = 2): string => {
  if (!Number.isSafeInteger(amount)) {
    throw new RangeError(
      "kurusFigures: amount must be a whole number of kuruş"
    );
  }
  assertMinorDigits(minorDigits, "kurusFigures");
  const absolute = Math.abs(amount);
  const scale = 10 ** minorDigits;
  const minor = absolute % scale;
  const major = String((absolute - minor) / scale).replace(
    /\B(?=(\d{3})+(?!\d))/g,
    "."
  );
  const sign = amount < 0 ? "-" : "";
  return minorDigits === 0
    ? `${sign}${major}`
    : `${sign}${major},${String(minor).padStart(minorDigits, "0")}`;
};

/**
 * Words run together, each capitalised the Turkish way ("on iki bin" → "OnİkiBin"), so no
 * word can be slipped in between: how amounts are written on cheques and notes.
 */
const compactWords = (words: string): string =>
  words
    .split(/\s+/)
    .filter(Boolean)
    .map(
      (word) => `${word.charAt(0).toLocaleUpperCase("tr-TR")}${word.slice(1)}`
    )
    .join("");

const currencyText = (currency: string): string =>
  currency === "TRY" ? "TL" : currency;

const amountFields = (
  amount: number,
  currency: string,
  options: InstrumentOptions,
  caller: string
): LabelData => {
  assertAmount(amount, caller);
  const minorDigits = options.minorDigits ?? 2;
  assertMinorDigits(minorDigits, caller);
  const guard = options.guard ?? "#";
  const words = compactWords(
    options.amountToWords(amount, currency, minorDigits)
  );
  if (words === "") {
    throw new RangeError(`${caller}: amountToWords gave no words`);
  }
  return {
    amount: `${guard}${kurusFigures(amount, minorDigits)}${guard}`,
    amountInWords: `${guard}${words}${guard}`,
    currency: currencyText(currency),
  };
};

/**
 * What a drawer writes on a cheque leaf, as fields for a leaf template (`renderFormPage`):
 * `amount` ("#12.345,67#", to the currency's `minorDigits`), `amountInWords`
 * ("#OnİkiBin…Kuruş#", from `amountToWords` with the same amount, currency and minor digits),
 * `currency` ("TL" for TRY), `date` ("14.11.2026"), `place`, `payee`. Throws a `RangeError`
 * for an amount that is not a whole number above 0, `minorDigits` that is not 0–3 or a date
 * that is not a day.
 */
// TTK 780 (a cheque's elements) and 676 (words prevail over figures), Türk Ticaret Kanunu
// 6102: https://www.mevzuat.gov.tr/mevzuatmetin/1.5.6102.pdf
const chequeFields = (
  input: ChequeInput,
  options: InstrumentOptions
): LabelData => ({
  ...amountFields(input.amount, input.currency, options, "chequeFields"),
  date: dayText(input.date, "chequeFields", "date"),
  place: input.place.trim(),
  payee: input.payee.trim(),
});

/** What a note says when it has no due day (TTK 777/2). */
const AT_SIGHT = "Görüldüğünde";

/**
 * A note's values as fields for `promissoryNoteTemplate` or a pre-printed note form:
 * `amount`, `amountInWords`, `currency`, `issueDate`, `issuePlace`, `dueDate` ("Görüldüğünde"
 * when null), `paymentPlace`, `payee`, `debtorName`, `debtorAddress`, `debtorTaxId`,
 * `guarantorName`, `guarantorAddress`, `guarantorTaxId`, `serial`, `valueReceived`. Throws a
 * `RangeError` for an amount that is not a whole number above 0, `minorDigits` that is not
 * 0–3, a date that is not a day, a due day before the issue day, or an empty payee, payment place, issue place or
 * debtor name (TTK 776/d–f).
 */
// TTK 776 (a note's elements) and 777 (a note without a due day is payable at sight):
// https://www.mevzuat.gov.tr/mevzuatmetin/1.5.6102.pdf
const promissoryNoteFields = (
  input: PromissoryNoteInput,
  options: InstrumentOptions
): LabelData => {
  const caller = "promissoryNoteFields";
  const issueDate = dayText(input.issueDate, caller, "issueDate");
  let dueDate = AT_SIGHT;
  if (input.dueDate !== null) {
    dueDate = dayText(input.dueDate, caller, "dueDate");
    // ISO days compare as text.
    if (input.dueDate < input.issueDate) {
      throw new RangeError(`${caller}: dueDate must not be before issueDate`);
    }
  }
  const required = {
    payee: input.payee,
    paymentPlace: input.paymentPlace,
    issuePlace: input.issuePlace,
    "debtor.name": input.debtor.name,
  };
  for (const [field, value] of Object.entries(required)) {
    if (value.trim() === "") {
      throw new RangeError(`${caller}: ${field} is required`);
    }
  }
  const guarantor = input.guarantor ?? null;
  return {
    ...amountFields(input.amount, input.currency, options, caller),
    issueDate,
    issuePlace: input.issuePlace.trim(),
    dueDate,
    paymentPlace: input.paymentPlace.trim(),
    payee: input.payee.trim(),
    debtorName: input.debtor.name.trim(),
    debtorAddress: input.debtor.address?.trim() ?? "",
    debtorTaxId: input.debtor.taxId?.trim() ?? "",
    guarantorName: guarantor?.name.trim() ?? "",
    guarantorAddress: guarantor?.address?.trim() ?? "",
    guarantorTaxId: guarantor?.taxId?.trim() ?? "",
    serial: input.serial?.trim() ?? "",
    valueReceived: input.valueReceived?.trim() || "nakden",
  };
};

const text = (
  id: string,
  box: [x: number, y: number, width: number, height: number],
  value: string,
  fontSize: number,
  extra: { bold?: boolean; align?: "left" | "center" | "right" } = {}
): LabelItem => {
  const [x, y, width, height] = box;
  return {
    id,
    type: "text",
    x,
    y,
    width,
    height,
    text: value,
    fontSize,
    bold: extra.bold ?? false,
    align: extra.align ?? "left",
    maxLines: Math.max(
      1,
      Math.floor(height / (fontSize * POINT_IN_MM * LINE_HEIGHT))
    ),
  };
};

const frame = (
  id: string,
  box: [x: number, y: number, width: number, height: number]
): LabelItem => {
  const [x, y, width, height] = box;
  return {
    id,
    type: "box",
    x,
    y,
    width,
    height,
    thickness: 0.3,
    filled: false,
  };
};

/**
 * A note (bono) to print whole on a blank A5 sheet in landscape (210 × 148 mm), with
 * `promissoryNoteFields`' values: the word "BONO", the unconditional promise to pay the amount
 * to the payee or to their order, the due day, the payment place, the issue day and place,
 * and a box for the debtor's signature (TTK 776/a–g), the guarantor's (aval) beside it. A
 * program copies it into its template store and may change the wording, but not drop one of
 * those elements: a note without one is not a note (TTK 777/1).
 */
const promissoryNoteTemplate = (): LabelTemplate => ({
  widthMm: 210,
  heightMm: 148,
  items: [
    frame("border", [5, 5, 200, 138]),
    text("serial", [10, 9, 60, 6], "No: {serial}", 10),
    text("title", [70, 8, 70, 9], "BONO", 18, { bold: true, align: "center" }),
    text("dueDate", [140, 9, 60, 6], "Vade: {dueDate}", 10, { align: "right" }),
    frame("amountBox", [140, 17, 60, 10]),
    text("amount", [142, 19, 56, 7], "{amount} {currency}", 12, {
      bold: true,
      align: "right",
    }),
    text(
      "promise",
      [10, 32, 190, 34],
      "İşbu bono karşılığında vadesinde {payee} veya emrine {amountInWords} ({amount} {currency}) kayıtsız ve şartsız ödeyeceğim. Bedeli {valueReceived} ahzolunmuştur.",
      11
    ),
    text("paymentPlace", [10, 68, 190, 6], "Ödeme yeri: {paymentPlace}", 10),
    text(
      "issue",
      [10, 75, 190, 6],
      "Düzenlenme yeri ve tarihi: {issuePlace}, {issueDate}",
      10
    ),
    text("debtorTitle", [10, 86, 92, 6], "Düzenleyen (borçlu)", 10, {
      bold: true,
    }),
    text("debtorName", [10, 92, 92, 6], "{debtorName}", 10),
    text("debtorAddress", [10, 98, 92, 10], "{debtorAddress}", 8),
    text("debtorTaxId", [10, 108, 92, 5], "VKN/TCKN: {debtorTaxId}", 8),
    frame("debtorSignature", [10, 115, 92, 24]),
    text("debtorSignatureLabel", [12, 116, 88, 5], "İmza", 8),
    text("guarantorTitle", [108, 86, 92, 6], "Kefil (aval)", 10, {
      bold: true,
    }),
    text("guarantorName", [108, 92, 92, 6], "{guarantorName}", 10),
    text("guarantorAddress", [108, 98, 92, 10], "{guarantorAddress}", 8),
    text("guarantorTaxId", [108, 108, 92, 5], "VKN/TCKN: {guarantorTaxId}", 8),
    frame("guarantorSignature", [108, 115, 92, 24]),
    text("guarantorSignatureLabel", [110, 116, 88, 5], "İmza", 8),
  ],
});

export type {
  AmountToWords,
  ChequeInput,
  InstrumentOptions,
  NoteParty,
  PromissoryNoteInput,
};
export {
  AT_SIGHT,
  chequeFields,
  compactWords,
  kurusFigures,
  promissoryNoteFields,
  promissoryNoteTemplate,
};
