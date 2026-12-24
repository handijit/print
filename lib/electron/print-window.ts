/** The part of Electron's `WebContentsPrintOptions` the helpers pass. */
type SilentPrintOptions = {
  /** Always true: no dialog. */
  silent: boolean;
  /** The printer's system name; the system default printer when absent. */
  deviceName?: string;
  /** Print backgrounds and SVG fills. */
  printBackground: boolean;
  /** No margins: the page is the label. */
  margins: { marginType: "none" };
  /** Microns. */
  pageSize: { width: number; height: number };
};

/** The part of Electron's `PrintToPDFOptions` the helpers pass. */
type PdfOptions = {
  /** Inches. */
  pageSize: { width: number; height: number };
  /** Inches. */
  margins: { top: number; bottom: number; left: number; right: number };
  /** Print backgrounds and SVG fills. */
  printBackground: boolean;
  /** Let the document's `@page` size win. */
  preferCSSPageSize: boolean;
};

/**
 * The part of Electron's `webContents.debugger` (the DevTools protocol) the content measure
 * uses: it lays the page out at a roll's width and reads its height without running a script
 * in the page, which keeps JavaScript off.
 */
type PrintDebugger = {
  attach(protocolVersion?: string): void;
  detach(): void;
  isAttached(): boolean;
  sendCommand(
    method: string,
    params?: Record<string, unknown>
  ): Promise<unknown>;
};

/**
 * What a print window is: the part of Electron's `BrowserWindow` the helpers use, so that a
 * `BrowserWindow` fits and tests need no Electron.
 */
type PrintWindow = {
  loadURL(url: string): Promise<void>;
  webContents: {
    print(
      options: SilentPrintOptions,
      callback: (success: boolean, failureReason: string) => void
    ): void;
    printToPDF(options: PdfOptions): Promise<Uint8Array>;
    /** Needed only for a roll printed at its content's length (`heightMm: "content"`). */
    debugger?: PrintDebugger;
  };
  destroy(): void;
};

/** What measuring and loading a roll uses of a window (`loadHtmlRoll`). */
type RollWindow = {
  loadURL(url: string): Promise<void>;
  webContents: Pick<PrintWindow["webContents"], "debugger" | "printToPDF">;
};

/** Makes a fresh print window: `() => new BrowserWindow(PRINT_WINDOW_OPTIONS)`. */
type PrintWindowFactory = () => PrintWindow;

/** A page size in millimetres (the label's, or a sheet's). */
type PageSizeMm = {
  /** Page width in millimetres. */
  widthMm: number;
  /** Page height in millimetres. */
  heightMm: number;
};

/**
 * The page size of a print job: a page's, or a receipt roll's width with `"content"`, which
 * prints the document on one page exactly as long as its content.
 */
type JobSizeMm = {
  /** Page width in millimetres. */
  widthMm: number;
  /** Page height in millimetres, or `"content"` to measure it (a receipt roll). */
  heightMm: number | "content";
};

/**
 * The options of the hidden window a print job is drawn in: no script, no Node, sandboxed,
 * never shown. Create it with `new BrowserWindow(PRINT_WINDOW_OPTIONS)`. A hidden window
 * rather than an offscreen-rendered one, because printing from offscreen rendering is not
 * dependable.
 */
const PRINT_WINDOW_OPTIONS = {
  show: false,
  width: 800,
  height: 600,
  webPreferences: {
    javascript: false,
    sandbox: true,
    contextIsolation: true,
    nodeIntegration: false,
    spellcheck: false,
    images: true,
  },
} as const;

export type {
  JobSizeMm,
  PageSizeMm,
  PdfOptions,
  PrintDebugger,
  PrintWindow,
  PrintWindowFactory,
  RollWindow,
  SilentPrintOptions,
};
export { PRINT_WINDOW_OPTIONS };
