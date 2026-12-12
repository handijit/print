import { DatabaseSync } from "node:sqlite";

import { createDataContext, migrateDataTables } from "@handijitcom/data/sqlite";
import type { DataContext } from "@handijitcom/data/sqlite";

import type { PrinterInput } from "../../lib/index";
import { createPrintStore, migratePrintSchema } from "../../lib/sqlite";
import type { PrintStore } from "../../lib/sqlite";

/** 2026-11-13 09:00:00 UTC; the clock moves one second per call. */
const START = Date.UTC(2026, 10, 13, 9, 0, 0);

/** A Zebra on the network: 40 × 30 mm labels with a 2 mm gap, the label default. */
const ZEBRA: PrinterInput = {
  name: "Depo Zebra",
  connection: "network",
  address: "192.168.1.40",
  language: "zpl",
  media: "label",
  dpi: 203,
  paper: { widthMm: 40, heightMm: 30, gapMm: 2 },
  codePage: null,
  direction: null,
  fallbackPrinterId: null,
  isDefault: true,
  status: "active",
};

/** A TSC on the network, not the default. */
const TSC: PrinterInput = {
  ...ZEBRA,
  name: "Kasa TSC",
  address: "192.168.1.41",
  language: "tspl",
  isDefault: false,
};

/** An 80 mm receipt printer on ESC/POS. */
const RECEIPT: PrinterInput = {
  ...ZEBRA,
  name: "Kasa fiş",
  address: "192.168.1.50",
  language: "escpos",
  media: "receipt",
  paper: { widthMm: 80, heightMm: 0, gapMm: 0 },
  codePage: "pc857",
};

/** An A4 laser printer through the system's driver. */
const LASER: PrinterInput = {
  ...ZEBRA,
  name: "Ofis lazer",
  connection: "driver",
  address: "HP LaserJet",
  language: "page",
  media: "sheet",
  dpi: 600,
  paper: { widthMm: 210, heightMm: 297, gapMm: 0 },
};

/** A fresh in-memory file with the data and print tables, a store and its context. */
const openPrintFile = (): {
  db: DatabaseSync;
  data: DataContext;
  store: PrintStore;
} => {
  const db = new DatabaseSync(":memory:");
  migrateDataTables(db);
  migratePrintSchema(db);
  let time = START - 1000;
  const data = createDataContext(db, {
    now: () => (time += 1000),
    actor: () => "user-ayse",
  });
  return { db, data, store: createPrintStore(data) };
};

export { LASER, openPrintFile, RECEIPT, TSC, ZEBRA };
