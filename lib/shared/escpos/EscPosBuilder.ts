import type { TextAlign } from "../../types/common";
import type { CodePageId } from "./code-pages";
import { CODE_PAGES, encodeCodePageText } from "./code-pages";
import type { CutKind, DrawerPin, TextSize } from "./commands";
import { escpos } from "./commands";

/**
 * Builds an ESC/POS print job. The printer is initialised and the code table selected first;
 * text is encoded with the chosen code page. Every method returns the builder, so calls chain.
 */
class EscPosBuilder {
  /** The code page text is encoded with. */
  readonly codePage: CodePageId;
  /** The ESC t number that selects it on this printer. */
  readonly codeTableNumber: number;
  private readonly bytes: number[] = [];

  /**
   * `codeTableNumber` is Epson's number for the page by default; pass the printer's own when
   * it numbers its tables differently (Star and Citizen put PC857 on 8).
   */
  constructor(
    codePage: CodePageId,
    codeTableNumber: number = CODE_PAGES[codePage].epsonNumber
  ) {
    this.codePage = codePage;
    this.codeTableNumber = codeTableNumber;
    this.raw(escpos.initialize(), escpos.codeTable(codeTableNumber));
  }

  /** Appends command bytes as they are. */
  raw(...commands: readonly number[][]): this {
    for (const command of commands) this.bytes.push(...command);
    return this;
  }

  /** Appends text without a line feed. */
  text(text: string): this {
    return this.raw(encodeCodePageText(text, this.codePage));
  }

  /** Appends text and a line feed. */
  line(text = ""): this {
    return this.text(text).raw(escpos.lineFeed());
  }

  /** Sets the justification of the lines that follow. */
  align(align: TextAlign): this {
    return this.raw(escpos.align(align));
  }

  /** Turns bold on or off. */
  bold(isOn: boolean): this {
    return this.raw(escpos.bold(isOn));
  }

  /** Sets the character size. */
  size(size: TextSize): this {
    return this.raw(escpos.size(size));
  }

  /** Prints and feeds `lines` lines. */
  feed(lines: number): this {
    return this.raw(escpos.feed(lines));
  }

  /** Feeds to the cutter (plus `feedDots`) and cuts; partial by default. */
  cut(kind: CutKind = "partial", feedDots = 0): this {
    return this.raw(escpos.cut(kind, feedDots));
  }

  /** Pulses the cash drawer on `pin` (2 by default). */
  drawerKick(pin: DrawerPin = 2): this {
    return this.raw(escpos.drawerKick(pin));
  }

  /** The job's bytes. The builder can go on growing; each call returns a new copy. */
  build(): Uint8Array {
    return Uint8Array.from(this.bytes);
  }
}

export { EscPosBuilder };
