/** The raw ("JetDirect") port network label and receipt printers listen on. */
const RAW_PORT = 9100;

/** A printer's host and port. */
type NetworkAddress = {
  /** A host name, an IPv4 address or an IPv6 address (without brackets). */
  host: string;
  /** 1–65535. */
  port: number;
};

const HOST_NAME =
  /^(?=.{1,253}$)[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)*$/;
const IPV6 = /^[0-9A-Fa-f:.]+$/;
const BRACKETED = /^\[([0-9A-Fa-f:.]+)\](?::(\d{1,5}))?$/;
const HOST_AND_PORT = /^([^:]+)(?::(\d{1,5}))?$/;
const COLON = /:/g;

/**
 * `192.168.1.40`, `192.168.1.40:9100`, `printer.local:6101`, `fe80::1` or `[fe80::1]:9100`
 * as host and port (`defaultPort` when none is written); null when it is not an address.
 */
const parseNetworkAddress = (
  address: string,
  defaultPort = RAW_PORT
): NetworkAddress | null => {
  const text = address.trim();
  let host: string;
  let portText: string | undefined;
  const bracketed = BRACKETED.exec(text);
  if (bracketed !== null) {
    host = bracketed[1] as string;
    portText = bracketed[2];
  } else if ((text.match(COLON) ?? []).length > 1) {
    if (!IPV6.test(text)) return null;
    host = text;
  } else {
    const parts = HOST_AND_PORT.exec(text);
    if (parts === null || !HOST_NAME.test(parts[1] as string)) return null;
    host = parts[1] as string;
    portText = parts[2];
  }
  const port = portText === undefined ? defaultPort : Number(portText);
  if (port < 1 || port > 65_535) return null;
  return { host, port };
};

export type { NetworkAddress };
export { parseNetworkAddress, RAW_PORT };
