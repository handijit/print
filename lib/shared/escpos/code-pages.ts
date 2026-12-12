/**
 * Character code tables of ESC/POS receipt printers, for Turkish text.
 *
 * A receipt printer prints single bytes; which glyph a byte from 80h to FFh is depends on
 * the table selected with `ESC t n`. The page numbers are Epson's (TM-T20II Technical
 * Reference Guide, "Code Page": Page13 PC857, Page48 WPC1254, Page0 PC437; the same number
 * is the `n` of ESC t). Other makers number the same tables differently (Star and Citizen
 * put PC857 on 8), so the number can be overridden per printer.
 *
 * The 80h–FFh halves below are the Unicode mapping tables of the code pages
 * (unicode.org/Public/MAPPINGS/VENDORS/MICSFT/PC/CP857.TXT and CP437.TXT, and
 * MICSFT/WINDOWS/CP1254.TXT), one character per byte; U+FFFD marks a byte the page leaves
 * undefined.
 */

/** The code pages the encoder knows. */
type CodePageId = "pc857" | "wpc1254" | "pc437";

/** A code page: Epson's table number and the characters of bytes 80h–FFh. */
type CodePage = {
  /** Epson's `n` for ESC t. */
  readonly epsonNumber: number;
  /** Bytes 80h–FFh, one UTF-16 character each; U+FFFD where the page has none. */
  readonly high: string;
};

const PC857_HIGH =
  "ÇüéâäàåçêëèïîıÄÅÉæÆôöòûùİÖÜø£ØŞşáíóúñÑĞğ¿®¬½¼¡«»░▒▓│┤ÁÂÀ©╣║╗╝¢¥┐└┴┬├─┼ãÃ╚╔╩╦╠═╬¤ºªÊËÈ\ufffdÍÎÏ┘┌█▄¦Ì▀ÓßÔÒõÕµ\ufffd×ÚÛÙìÿ¯´\u00ad±\ufffd¾¶§÷¸°¨·¹³²■\u00a0";

const WPC1254_HIGH =
  "€\ufffd‚ƒ„…†‡ˆ‰Š‹Œ\ufffd\ufffd\ufffd\ufffd‘’“”•–—˜™š›œ\ufffd\ufffdŸ\u00a0¡¢£¤¥¦§¨©ª«¬\u00ad®¯°±²³´µ¶·¸¹º»¼½¾¿ÀÁÂÃÄÅÆÇÈÉÊËÌÍÎÏĞÑÒÓÔÕÖ×ØÙÚÛÜİŞßàáâãäåæçèéêëìíîïğñòóôõö÷øùúûüışÿ";

const PC437_HIGH =
  "ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜ¢£¥₧ƒáíóúñÑªº¿⌐¬½¼¡«»░▒▓│┤╡╢╖╕╣║╗╝╜╛┐└┴┬├─┼╞╟╚╔╩╦╠═╬╧╨╤╥╙╘╒╓╫╪┘┌█▄▌▐▀αßΓπΣσµτΦΘΩδ∞φε∩≡±≥≤⌠⌡÷≈°∙·√ⁿ²■\u00a0";

/** The code pages by id. */
const CODE_PAGES: Readonly<Record<CodePageId, CodePage>> = {
  pc857: { epsonNumber: 13, high: PC857_HIGH },
  wpc1254: { epsonNumber: 48, high: WPC1254_HIGH },
  pc437: { epsonNumber: 0, high: PC437_HIGH },
};

const UNDEFINED_BYTE = "\ufffd";

/**
 * What a character becomes when the page has no glyph for it: Turkish letters lose their
 * marks, typographic punctuation becomes ASCII, the lira sign becomes "TL". Every value is
 * ASCII.
 */
const FALLBACKS: Readonly<Record<string, string>> = {
  ı: "i",
  İ: "I",
  ş: "s",
  Ş: "S",
  ğ: "g",
  Ğ: "G",
  ç: "c",
  Ç: "C",
  ö: "o",
  Ö: "O",
  ü: "u",
  Ü: "U",
  "₺": "TL",
  "€": "EUR",
  "\u2018": "'",
  "\u2019": "'",
  "\u201c": '"',
  "\u201d": '"',
  "\u2013": "-",
  "\u2014": "-",
  "…": "...",
  "•": "*",
  "×": "x",
  "\u00a0": " ",
};

// One reverse table per page, built on first use; three entries at most.
const reverseTables = new Map<CodePageId, Map<string, number>>();

const reverseOf = (id: CodePageId): Map<string, number> => {
  const cached = reverseTables.get(id);
  if (cached !== undefined) return cached;
  const table = new Map<string, number>();
  [...CODE_PAGES[id].high].forEach((character, index) => {
    if (character !== UNDEFINED_BYTE) table.set(character, 0x80 + index);
  });
  reverseTables.set(id, table);
  return table;
};

/**
 * Text as the bytes of a code page, composed (NFC) first. Control characters are dropped (a
 * stray ESC in a product name must not become a command); a character the page lacks falls
 * back (`FALLBACKS`), and failing that becomes "?".
 */
const encodeCodePageText = (text: string, id: CodePageId): number[] => {
  const table = reverseOf(id);
  const bytes: number[] = [];
  for (const character of text.normalize("NFC")) {
    const code = character.codePointAt(0) as number;
    if (code >= 0x20 && code < 0x7f) {
      bytes.push(code);
      continue;
    }
    if (code < 0x20 || code === 0x7f) continue;
    const mapped = table.get(character);
    if (mapped !== undefined) {
      bytes.push(mapped);
      continue;
    }
    const fallback = Object.hasOwn(FALLBACKS, character)
      ? (FALLBACKS[character] as string)
      : "?";
    for (const part of fallback) bytes.push(part.charCodeAt(0));
  }
  return bytes;
};

/** How many columns a text takes on a page (fallbacks such as "TL" take two). */
const printedLength = (text: string, id: CodePageId): number =>
  encodeCodePageText(text, id).length;

export type { CodePage, CodePageId };
export { CODE_PAGES, encodeCodePageText, printedLength };
