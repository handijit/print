import { PrinterError } from "@handijitcom/print";

import type { PrintWindow } from "./print-window";

const MM_PER_INCH = 25.4;
/** CSS pixels per inch: the unit a print layout is in. */
const CSS_PX_PER_INCH = 96;
/** Added below the content so its last line never spills onto a second page by rounding. */
const SLACK_MM = 1;
/** The shortest and longest roll page the helpers print. */
const MIN_HEIGHT_MM = 10;
const MAX_HEIGHT_MM = 5000;

type LayoutMetrics = {
  cssContentSize?: { height: number };
  contentSize?: { height: number };
};

/**
 * The height of the document loaded in `window`, laid out for print at `widthMm`, in
 * millimetres (rounded up to a tenth, with 1 mm to spare, between 10 mm and 5 m). It reads the
 * layout through the DevTools protocol (`Emulation.setEmulatedMedia`, `setDeviceMetricsOverride`,
 * `Page.getLayoutMetrics`), so the page's JavaScript stays off. Rejects with a `PrinterError`
 * (`FAILED`) when the window has no debugger or the protocol fails.
 */
const measureLoadedHeightMm = async (
  window: PrintWindow,
  widthMm: number
): Promise<number> => {
  const tool = window.webContents.debugger;
  if (tool === undefined) {
    throw new PrinterError(
      "FAILED",
      "Measuring a roll needs the window's webContents.debugger"
    );
  }
  const wasAttached = tool.isAttached();
  try {
    if (!wasAttached) tool.attach("1.3");
    await tool.sendCommand("Emulation.setEmulatedMedia", { media: "print" });
    await tool.sendCommand("Emulation.setDeviceMetricsOverride", {
      width: Math.max(1, Math.round((widthMm * CSS_PX_PER_INCH) / MM_PER_INCH)),
      height: 1,
      deviceScaleFactor: 1,
      mobile: false,
    });
    const metrics = (await tool.sendCommand(
      "Page.getLayoutMetrics"
    )) as LayoutMetrics;
    await tool.sendCommand("Emulation.clearDeviceMetricsOverride");
    await tool.sendCommand("Emulation.setEmulatedMedia", { media: "" });
    const px = metrics.cssContentSize?.height ?? metrics.contentSize?.height;
    if (px === undefined || !Number.isFinite(px)) {
      throw new PrinterError("FAILED", "The page reported no layout height");
    }
    const mm = Math.ceil(((px * MM_PER_INCH) / CSS_PX_PER_INCH) * 10) / 10;
    // Rounded again, so the length prints as tenths (`265.6`, never `265.59999999999997`).
    const length = Math.round((mm + SLACK_MM) * 10) / 10;
    return Math.min(MAX_HEIGHT_MM, Math.max(MIN_HEIGHT_MM, length));
  } catch (error) {
    if (error instanceof PrinterError) throw error;
    throw new PrinterError(
      "FAILED",
      error instanceof Error ? error.message : String(error)
    );
  } finally {
    if (!wasAttached && tool.isAttached()) tool.detach();
  }
};

export { measureLoadedHeightMm };
