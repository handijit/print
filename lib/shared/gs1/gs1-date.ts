const YYMMDD = /^(\d{2})(\d{2})(\d{2})$/;

/** A GS1 date field read as a calendar day. */
type Gs1Date = {
  /** The calendar day, `YYYY-MM-DD`. */
  date: string;
  /** The field's day was `00`: the date is the month's last day (GS1 General Specifications 7.12). */
  endOfMonth: boolean;
};

const pad = (value: number, length: number): string =>
  String(value).padStart(length, "0");

/**
 * The full year of a two-digit GS1 year, by the General Specifications' rule (7.12): a year
 * 51 to 99 ahead of the current one is in the previous century, one 50 to 99 behind it is in
 * the next century, any other is in the current century.
 */
const gs1Year = (yy: number, currentYear: number): number => {
  const century = Math.floor(currentYear / 100) * 100;
  const difference = yy - (currentYear % 100);
  if (difference >= 51) return century - 100 + yy;
  if (difference <= -50) return century + 100 + yy;
  return century + yy;
};

/** Days in a month of the Gregorian calendar (the platform's calendar does the arithmetic). */
const daysInMonth = (year: number, month: number): number =>
  new Date(Date.UTC(year, month, 0)).getUTCDate();

/**
 * Reads a GS1 `YYMMDD` field (`11`, `13`, `15`, `17` …) as a calendar day, the century by
 * `currentYear`. A day `00` is the month's last day. Null when the field is not a date.
 */
const readGs1Date = (field: string, currentYear: number): Gs1Date | null => {
  const match = YYMMDD.exec(field);
  if (match === null) return null;
  const year = gs1Year(Number(match[1]), currentYear);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12) return null;
  const last = daysInMonth(year, month);
  if (day > last) return null;
  const endOfMonth = day === 0;
  return {
    date: `${pad(year, 4)}-${pad(month, 2)}-${pad(endOfMonth ? last : day, 2)}`,
    endOfMonth,
  };
};

export type { Gs1Date };
export { gs1Year, readGs1Date };
