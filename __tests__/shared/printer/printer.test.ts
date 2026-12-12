import { describe, expect, test } from "vitest";

import {
  parseNetworkAddress,
  RAW_PORT,
} from "../../../lib/shared/printer/network-address";
import { PrinterError } from "../../../lib/shared/printer/printer-error";

describe("parseNetworkAddress", () => {
  test("should read host and port", () => {
    expect(RAW_PORT).toBe(9100);
    expect(parseNetworkAddress("192.168.1.40")).toEqual({
      host: "192.168.1.40",
      port: 9100,
    });
    expect(parseNetworkAddress(" 192.168.1.40:6101 ")).toEqual({
      host: "192.168.1.40",
      port: 6101,
    });
    expect(parseNetworkAddress("etiket-yazici.local")).toEqual({
      host: "etiket-yazici.local",
      port: 9100,
    });
    expect(parseNetworkAddress("[fe80::1]:9101")).toEqual({
      host: "fe80::1",
      port: 9101,
    });
    expect(parseNetworkAddress("[fe80::1]")).toEqual({
      host: "fe80::1",
      port: 9100,
    });
    expect(parseNetworkAddress("fe80::1")).toEqual({
      host: "fe80::1",
      port: 9100,
    });
    expect(parseNetworkAddress("10.0.0.5", 515)).toEqual({
      host: "10.0.0.5",
      port: 515,
    });
    expect(parseNetworkAddress("host:65535")).toEqual({
      host: "host",
      port: 65_535,
    });
  });

  test("should refuse what is not an address", () => {
    for (const bad of [
      "",
      "yazıcı",
      "a b",
      "host:",
      "host:0",
      "host:70000",
      "fe80::zz",
      "-host",
      "http://x",
      "[fe80::1]:0",
    ]) {
      expect(parseNetworkAddress(bad)).toBeNull();
    }
  });
});

describe("PrinterError", () => {
  test("should carry its code and name", () => {
    const error = new PrinterError("REFUSED", "10.0.0.5:9100 refused");
    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe("PrinterError");
    expect(error.code).toBe("REFUSED");
    expect(error.message).toBe("10.0.0.5:9100 refused");
  });
});
