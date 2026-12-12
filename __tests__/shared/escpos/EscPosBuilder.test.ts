import { describe, expect, test } from "vitest";

import { EscPosBuilder } from "../../../lib/shared/escpos/EscPosBuilder";
import { hex } from "../../support/bytes";

describe("EscPosBuilder", () => {
  test("should start every job by selecting the code page, the number overridable", () => {
    expect(hex(new EscPosBuilder("pc857").build())).toBe("1b 40 1b 74 0d");
    expect(hex(new EscPosBuilder("wpc1254").build())).toBe("1b 40 1b 74 30");
    const star = new EscPosBuilder("pc857", 8);
    expect(star.codePage).toBe("pc857");
    expect(star.codeTableNumber).toBe(8);
    expect(hex(star.line("ı").build())).toBe("1b 40 1b 74 08 8d 0a");
  });

  test("should chain text and styles in order", () => {
    const bytes = new EscPosBuilder("pc437")
      .align("center")
      .bold(true)
      .size("tall")
      .text("A")
      .line()
      .feed(2)
      .cut()
      .cut("full", 3)
      .drawerKick()
      .drawerKick(5)
      .raw([0x01], [0x02, 0x03])
      .build();
    expect(hex(bytes)).toBe(
      [
        "1b 40 1b 74 00",
        "1b 61 01",
        "1b 45 01",
        "1d 21 01",
        "41",
        "0a",
        "1b 64 02",
        "1d 56 42 00",
        "1d 56 41 03",
        "1b 70 00 32 64",
        "1b 70 01 32 64",
        "01 02 03",
      ].join(" ")
    );
  });

  test("should return a new copy from each build", () => {
    const builder = new EscPosBuilder("pc857");
    const first = builder.build();
    builder.text("x");
    expect(first).toHaveLength(5);
    expect(builder.build()).toHaveLength(6);
  });
});
