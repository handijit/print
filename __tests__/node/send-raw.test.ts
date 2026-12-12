import { Buffer } from "node:buffer";
import { createServer } from "node:net";
import type { AddressInfo, Server } from "node:net";

import { afterEach, describe, expect, test, vi } from "vitest";

import { PrinterError } from "@handijitcom/print";

import { sendRaw } from "../../lib/node/send-raw";
import type { RawSocket } from "../../lib/node/send-raw";

const servers: Server[] = [];
afterEach(() => {
  for (const server of servers.splice(0)) server.close();
});

/** A local raw-port printer: collects what it receives. */
const fakePrinter = async (): Promise<{
  port: number;
  received: Promise<Buffer>;
}> => {
  let resolveReceived: (data: Buffer) => void = () => undefined;
  const received = new Promise<Buffer>((resolve) => {
    resolveReceived = resolve;
  });
  const server = createServer((socket) => {
    const chunks: Buffer[] = [];
    socket.on("data", (chunk: Buffer) => chunks.push(chunk));
    socket.on("end", () => {
      resolveReceived(Buffer.concat(chunks));
      socket.end();
    });
  });
  servers.push(server);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return { port: (server.address() as AddressInfo).port, received };
};

const failure = async (work: Promise<unknown>): Promise<string> => {
  try {
    await work;
    return "resolved";
  } catch (error) {
    return error instanceof PrinterError ? error.code : "OTHER";
  }
};

type Script = "silent" | { error: string; afterMs?: number };

/** A socket that does what the test says, for the paths a real network cannot show reliably. */
const scriptedSocket = (script: Script) => {
  const destroy = vi.fn();
  const connect = (): RawSocket => {
    const listeners: Record<string, ((value?: unknown) => void) | undefined> =
      {};
    const socket = {
      once: (event: string, listener: (value?: never) => void) => {
        listeners[event] = listener as (value?: unknown) => void;
        return socket;
      },
      end: () => socket,
      destroy,
    } as unknown as RawSocket;
    if (script !== "silent") {
      setTimeout(() => {
        const error = Object.assign(new Error(script.error), {
          code: script.error,
        });
        listeners.error?.(error);
      }, script.afterMs ?? 1);
    }
    return socket;
  };
  return { connect, destroy };
};

describe("sendRaw", () => {
  test("should deliver text as UTF-8 and bytes as they are", async () => {
    const printer = await fakePrinter();
    await sendRaw({
      host: "127.0.0.1",
      port: printer.port,
      data: "^XA^FDŞ^FS^XZ",
    });
    expect((await printer.received).toString("utf8")).toBe("^XA^FDŞ^FS^XZ");
    const second = await fakePrinter();
    await sendRaw({
      host: "127.0.0.1",
      port: second.port,
      data: new Uint8Array([1, 2, 3]),
    });
    expect([...(await second.received)]).toEqual([1, 2, 3]);
  });

  test("should report a closed port as refused", async () => {
    const printer = await fakePrinter();
    const server = servers.pop();
    await new Promise<void>((resolve) => server?.close(() => resolve()));
    expect(
      await failure(
        sendRaw({ host: "127.0.0.1", port: printer.port, data: "x" })
      )
    ).toBe("REFUSED");
  });

  test("should give up on a printer that does not answer and close the socket", async () => {
    const socket = scriptedSocket("silent");
    expect(
      await failure(
        sendRaw({
          host: "10.0.0.9",
          data: "x",
          timeoutMs: 20,
          connect: socket.connect,
        })
      )
    ).toBe("TIMEOUT");
    expect(socket.destroy).toHaveBeenCalledTimes(1);
  });

  test("should name network failures", async () => {
    const cases: [string, string][] = [
      ["ECONNREFUSED", "REFUSED"],
      ["ETIMEDOUT", "TIMEOUT"],
      ["EHOSTUNREACH", "UNREACHABLE"],
      ["ENETUNREACH", "UNREACHABLE"],
      ["ENOTFOUND", "UNREACHABLE"],
      ["EAI_AGAIN", "UNREACHABLE"],
      ["EHOSTDOWN", "UNREACHABLE"],
      ["EPIPE", "FAILED"],
    ];
    for (const [code, expected] of cases) {
      expect(
        await failure(
          sendRaw({
            host: "h",
            data: "x",
            connect: scriptedSocket({ error: code }).connect,
          })
        )
      ).toBe(expected);
    }
  });

  test("should report a socket that cannot be opened as failed", async () => {
    expect(
      await failure(
        sendRaw({
          host: "h",
          data: "x",
          connect: () => {
            throw new Error("no sockets");
          },
        })
      )
    ).toBe("FAILED");
    await expect(
      sendRaw({
        host: "h",
        data: "x",
        connect: () => {
          throw "odd";
        },
      })
    ).rejects.toThrow("odd");
  });

  test("should settle once when an error follows the timeout", async () => {
    const socket = scriptedSocket({ error: "ECONNRESET", afterMs: 30 });
    expect(
      await failure(
        sendRaw({ host: "h", data: "x", timeoutMs: 5, connect: socket.connect })
      )
    ).toBe("TIMEOUT");
    await new Promise((resolve) => setTimeout(resolve, 40));
    expect(socket.destroy).toHaveBeenCalledTimes(1);
  });

  test("should fall back to five seconds for a timeout that is not a usable delay", async () => {
    vi.useFakeTimers();
    for (const timeoutMs of [Number.NaN, 0, -1, 2 ** 31]) {
      const outcome = failure(
        sendRaw({
          host: "h",
          data: "x",
          timeoutMs,
          connect: scriptedSocket("silent").connect,
        })
      );
      await vi.advanceTimersByTimeAsync(4999);
      let settled = false;
      void outcome.then(() => {
        settled = true;
      });
      await vi.advanceTimersByTimeAsync(0);
      expect(settled).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      expect(await outcome).toBe("TIMEOUT");
    }
    expect(vi.getTimerCount()).toBe(0);
  });
});
