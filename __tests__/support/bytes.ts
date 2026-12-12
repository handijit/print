/** Bytes as space-separated lowercase hex, the way the ESC/POS reference prints them. */
const hex = (bytes: Uint8Array | readonly number[]): string =>
  [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join(" ");

/** The hex of an ASCII text. */
const ascii = (text: string): string =>
  hex([...text].map((character) => character.charCodeAt(0)));

export { ascii, hex };
