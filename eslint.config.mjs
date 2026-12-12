import { library, patterns } from "@handijitcom/config/eslint";

// One layer per entry (section 21): where its code runs decides what it may import, and
// scripts/verify-build.mjs checks the same on the built files.
const ENTRIES = ["node", "sqlite", "electron"];

// One entry reaches another by its published name, never by a relative path. The preset seals
// the other layers' folders; this also refuses `../<entry>`, another entry's barrel, and the
// pure entry's own folders.
const otherEntries = (own) => ({
  group: [
    ...ENTRIES.filter((entry) => entry !== own).flatMap((entry) => [
      `../${entry}`,
      `../${entry}/*`,
    ]),
    "../shared/*",
    "../../shared/*",
    "../types/*",
    "../index",
  ],
  message:
    "Import another entry by its published name: @handijitcom/print or @handijitcom/print/<entry>.",
});

const NO_ELECTRON = {
  ...patterns.electron,
  message:
    "The package never imports Electron: the program passes its BrowserWindow factory and webContents in.",
};

const entry = (name, environment, restrict = []) => ({
  environment,
  zod: "forbid",
  restrict: [otherEntries(name), NO_ELECTRON, ...restrict],
});

export default [
  ...library({
    rootDir: import.meta.dirname,
    layers: {
      // The pure entry loads in every process: main, a preload, a page and a worker.
      index: {
        environment: "shared",
        files: ["lib/index.ts", "lib/shared/**/*.ts", "lib/types/**/*.ts"],
        zod: "forbid",
        restrict: [
          {
            group: [
              "@handijitcom/print",
              "@handijitcom/print/*",
              "@handijitcom/data",
              "@handijitcom/data/*",
            ],
            message:
              "The pure entry stands alone; it depends on no other entry and not on @handijitcom/data.",
          },
        ],
      },
      // Electron main or Node: raw TCP, files, and node:sqlite through @handijitcom/data.
      node: entry("node", "main"),
      sqlite: entry("sqlite", "main"),
      // Electron main, but kept off Node as well as Electron: it only drives the window it is given.
      electron: entry("electron", "preload"),
    },
  }),
  {
    files: ["scripts/**/*.mjs"],
    rules: { "no-console": "off" },
  },
];
