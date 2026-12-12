/** A printer the operating system knows. */
type SystemPrinter = {
  /** The system name, which `printHtmlSilently` takes as `deviceName`. */
  name: string;
  /** The name to show; the system name when the system gives none. */
  displayName: string;
  /** The system's description (often the model or the connection). */
  description: string;
};

/** What `listSystemPrinters` needs: the part of Electron's `WebContents` it uses. */
type PrinterSource = {
  getPrintersAsync(): Promise<
    { name: string; displayName: string; description: string }[]
  >;
};

/** Options of `listSystemPrinters`. */
type ListSystemPrintersOptions = {
  /** The locale the list is sorted in. Default `"tr"`. */
  locale?: string;
};

/**
 * The printers the operating system knows, from any window's `webContents`, sorted by the
 * name to show.
 */
const listSystemPrinters = async (
  webContents: PrinterSource,
  { locale = "tr" }: ListSystemPrintersOptions = {}
): Promise<SystemPrinter[]> =>
  (await webContents.getPrintersAsync())
    .map(({ name, displayName, description }) => ({
      name,
      displayName: displayName === "" ? name : displayName,
      description,
    }))
    .sort((a, b) => a.displayName.localeCompare(b.displayName, locale));

export type { ListSystemPrintersOptions, PrinterSource, SystemPrinter };
export { listSystemPrinters };
