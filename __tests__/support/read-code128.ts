import { expect } from "vitest";

// ISO/IEC 15417 patterns, written out apart from the encoder: bar, space, bar… widths.
// prettier-ignore
const PATTERNS = [
  "212222", "222122", "222221", "121223", "121322", "131222", "122213", "122312", "132212",
  "221213", "221312", "231212", "112232", "122132", "122231", "113222", "123122", "123221",
  "223211", "221132", "221231", "213212", "223112", "312131", "311222", "321122", "321221",
  "312212", "322112", "322211", "212123", "212321", "232121", "111323", "131123", "131321",
  "112313", "132113", "132311", "211313", "231113", "231311", "112133", "112331", "132131",
  "113123", "113321", "133121", "313121", "211331", "231131", "213113", "213311", "213131",
  "311123", "311321", "331121", "312113", "312311", "332111", "314111", "221411", "431111",
  "111224", "111422", "121124", "121421", "141122", "141221", "112214", "112412", "122114",
  "122411", "142112", "142211", "241211", "221114", "413111", "241112", "134111", "111242",
  "121142", "121241", "114212", "124112", "124211", "411212", "421112", "421211", "212141",
  "214121", "412121", "111143", "111341", "131141", "114113", "114311", "411113", "411311",
  "113141", "114131", "311141", "411131", "211412", "211214", "211232",
];

/**
 * Reads Code 128 modules back to what a scanner sends: start set, checksum and stop checked,
 * FNC1 as GS (0x1D) and a leading FNC1 reported as `gs1`.
 */
const readCode128 = (modules: string): { text: string; gs1: boolean } => {
  const widths = (modules.match(/1+|0+/g) ?? []).map((run) => run.length);
  expect(widths.slice(-7).join("")).toBe("2331112");
  const values: number[] = [];
  for (let i = 0; i < widths.length - 7; i += 6) {
    const value = PATTERNS.indexOf(widths.slice(i, i + 6).join(""));
    expect(value).toBeGreaterThanOrEqual(0);
    values.push(value);
  }
  const check = values.pop() as number;
  const sum = values.reduce((total, v, i) => total + v * (i === 0 ? 1 : i), 0);
  expect(sum % 103).toBe(check);
  const start = values.shift() as number;
  let set = start === 103 ? "A" : start === 104 ? "B" : "C";
  expect(start).toBeGreaterThanOrEqual(103);
  let text = "";
  let shift = false;
  let gs1 = false;
  values.forEach((value, index) => {
    const current = shift ? (set === "A" ? "B" : "A") : set;
    shift = false;
    if (value === 102) {
      if (index === 0) gs1 = true;
      else text += "\x1D";
    } else if (current === "C" && value < 100) {
      text += String(value).padStart(2, "0");
    } else if (value === 98 && current !== "C") {
      shift = true;
    } else if (value === 99) set = "C";
    else if (value === 100) set = "B";
    else if (value === 101) set = "A";
    else if (current === "A") {
      text += String.fromCharCode(value < 64 ? value + 32 : value - 64);
    } else text += String.fromCharCode(value + 32);
  });
  return { text, gs1 };
};

export { readCode128 };
