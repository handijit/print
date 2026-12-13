import { DatabaseSync } from "node:sqlite";

import {
  migrateDataTables,
  migrateModule,
  moduleSchemaVersion,
} from "@handijitcom/data/sqlite";
import { describe, expect, test } from "vitest";

import {
  PRINT_MODULE,
  PRINT_SCHEMA_VERSION,
  PRINT_TABLES,
} from "../../lib/sqlite";

describe("PRINT_MODULE", () => {
  test("should declare the module an engine's migration chain takes, frozen", () => {
    expect(PRINT_MODULE.name).toBe("print");
    expect(PRINT_MODULE.layer).toBe("infrastructure");
    expect(PRINT_MODULE.after).toEqual([]);
    expect(PRINT_MODULE.tables).toEqual(Object.values(PRINT_TABLES));
    expect(PRINT_MODULE.steps).toHaveLength(PRINT_SCHEMA_VERSION);
    expect(
      PRINT_MODULE.tables.every((table) => table.prefix === "print_")
    ).toBe(true);
    for (const part of [PRINT_MODULE, PRINT_MODULE.tables, PRINT_MODULE.after])
      expect(Object.isFrozen(part)).toBe(true);
  });

  test("should bring a new file to the package's version with its steps", () => {
    const db = new DatabaseSync(":memory:");
    migrateDataTables(db);
    expect(
      migrateModule(db, { name: PRINT_MODULE.name, steps: PRINT_MODULE.steps })
    ).toEqual({ from: 0, to: PRINT_SCHEMA_VERSION });
    expect(moduleSchemaVersion(db, "print")).toBe(PRINT_SCHEMA_VERSION);
    db.close();
  });
});
