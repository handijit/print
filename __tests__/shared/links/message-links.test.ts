import { describe, expect, test } from "vitest";

import {
  smsUri,
  whatsAppChatUrl,
} from "../../../lib/shared/links/message-links";

describe("message links", () => {
  test("should put a number in international form and encode the text", () => {
    expect(whatsAppChatUrl("+90 (532) 123-45-67")).toBe(
      "https://wa.me/905321234567"
    );
    expect(
      whatsAppChatUrl("0090 532 123 45 67", "Aracınız hazır! (İş emri 12)")
    ).toBe(
      "https://wa.me/905321234567?text=Arac%C4%B1n%C4%B1z%20haz%C4%B1r%21%20%28%C4%B0%C5%9F%20emri%2012%29"
    );
    expect(whatsAppChatUrl("0532 123 45 67", "", { countryCode: "90" })).toBe(
      "https://wa.me/905321234567"
    );
    expect(whatsAppChatUrl("905321234567", "", { countryCode: "90" })).toBe(
      "https://wa.me/905321234567"
    );
    expect(whatsAppChatUrl("4915112345678")).toBe(
      "https://wa.me/4915112345678"
    );
    expect(smsUri("+905321234567")).toBe("sms:+905321234567");
    expect(smsUri("+905321234567", "Kod: 123*'")).toBe(
      "sms:+905321234567?body=Kod%3A%20123%2A%27"
    );
    // A lone surrogate becomes U+FFFD instead of throwing.
    expect(smsUri("+905321234567", "a\uD800")).toBe(
      "sms:+905321234567?body=a%EF%BF%BD"
    );
  });

  test("should refuse what it cannot put in international form", () => {
    const wrong: [string, { countryCode?: string }][] = [
      ["0532 123 45 67", {}],
      ["0532 123 45 67", { countryCode: "0" }],
      ["532 123 45 67", { countryCode: "90" }],
      ["905321234567", { countryCode: "abc" }],
      ["+90 532", {}],
      ["+0090532123", {}],
      ["+1234567890123456", {}],
      ["telefon", {}],
      ["", {}],
    ];
    for (const [phone, options] of wrong) {
      expect(() => whatsAppChatUrl(phone, "", options)).toThrow(RangeError);
      expect(() => smsUri(phone, "", options)).toThrow(RangeError);
    }
  });
});
