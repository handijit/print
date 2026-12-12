/** Options of `whatsAppChatUrl` and `smsUri`. */
type MessageLinkOptions = {
  /**
   * The country calling code a national number (one leading 0, `0532 …`) is read in, e.g.
   * `"90"`. Without it a national number is refused: a link must carry the full number. With
   * it, bare digits without `+` or `00` must start with this code (`90532…`): a national
   * number typed without its 0 (`532 …`) is refused, not read as another country's (+53).
   */
  countryCode?: string;
};

// E.164: at most 15 digits, country code included (ITU-T E.164 §6). The shortest number
// taken here is 7 digits, so a stray short code is not read as a phone number.
const MIN_DIGITS = 7;
const MAX_DIGITS = 15;
const SEPARATORS = /[\s().\-/]/g;
const COUNTRY_CODE = /^[1-9]\d{0,2}$/;
const LONE_SURROGATE =
  /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;

/**
 * A phone number in international form as digits without `+`: separators dropped, `+` or `00`
 * read as the international prefix, a national number with one leading 0 read in
 * `countryCode`, bare digits read as international (with `countryCode`, only when they start
 * with it). Throws a `RangeError` for anything else.
 */
const internationalDigits = (
  phone: string,
  options: MessageLinkOptions,
  caller: string
): string => {
  const compact = phone.replace(SEPARATORS, "");
  let digits: string;
  if (/^\+\d+$/.test(compact)) digits = compact.slice(1);
  else if (/^00\d+$/.test(compact)) digits = compact.slice(2);
  else if (/^0[1-9]\d*$/.test(compact)) {
    const { countryCode } = options;
    if (countryCode === undefined || !COUNTRY_CODE.test(countryCode)) {
      throw new RangeError(
        `${caller}: a national number needs a country code (countryCode)`
      );
    }
    digits = `${countryCode}${compact.slice(1)}`;
  } else if (/^[1-9]\d*$/.test(compact)) {
    const { countryCode } = options;
    // A number typed in by hand (a cabin label's line, E20) without its leading 0 would
    // otherwise go to another country and be printed for good.
    if (
      countryCode !== undefined &&
      (!COUNTRY_CODE.test(countryCode) || !compact.startsWith(countryCode))
    ) {
      throw new RangeError(
        `${caller}: a number without + or 00 must start with the country code ${countryCode}, or a national number with 0`
      );
    }
    digits = compact;
  } else {
    throw new RangeError(`${caller}: not a phone number`);
  }
  if (
    digits.startsWith("0") ||
    digits.length < MIN_DIGITS ||
    digits.length > MAX_DIGITS
  ) {
    throw new RangeError(`${caller}: not a phone number in international form`);
  }
  return digits;
};

/**
 * Percent-encodes text as UTF-8, leaving only RFC 3986's unreserved characters
 * (`A–Z a–z 0–9 - . _ ~`) as they are: `encodeURIComponent` leaves `! ' ( ) *` too, which are
 * reserved (RFC 3986 §2.2) and RFC 5724 wants every reserved character encoded.
 */
const percentEncode = (text: string): string =>
  // A lone surrogate (half of a cut emoji) becomes U+FFFD instead of a URIError.
  encodeURIComponent(text.replace(LONE_SURROGATE, "\uFFFD")).replace(
    /[!'()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`
  );

/**
 * A WhatsApp click-to-chat link that opens a chat with `phone`, the message `text` typed in
 * (the user still sends it): `https://wa.me/<number>?text=<urlencodedtext>`, the number in
 * full international form without zeros, brackets or dashes. For a QR code on a label or a
 * receipt. Throws a `RangeError` for a number it cannot put in international form.
 */
// WhatsApp Help Center, "How to use click to chat":
// https://faq.whatsapp.com/5913398998672934
const whatsAppChatUrl = (
  phone: string,
  text = "",
  options: MessageLinkOptions = {}
): string => {
  const number = internationalDigits(phone, options, "whatsAppChatUrl");
  return text === ""
    ? `https://wa.me/${number}`
    : `https://wa.me/${number}?text=${percentEncode(text)}`;
};

/**
 * An `sms:` URI that opens the messaging app addressed to `phone`, `body` typed in:
 * `sms:+<number>?body=<percent-encoded UTF-8>`, the number in global form. Throws a
 * `RangeError` for a number it cannot put in international form.
 */
// RFC 5724, "URI Scheme for Global System for Mobile Communications (GSM) Short Message
// Service (SMS)", §2.2 (syntax) and §2.5 (body): https://www.rfc-editor.org/rfc/rfc5724
const smsUri = (
  phone: string,
  body = "",
  options: MessageLinkOptions = {}
): string => {
  const number = internationalDigits(phone, options, "smsUri");
  return body === ""
    ? `sms:+${number}`
    : `sms:+${number}?body=${percentEncode(body)}`;
};

export type { MessageLinkOptions };
export { smsUri, whatsAppChatUrl };
