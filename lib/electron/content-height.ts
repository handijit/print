import { PrinterError } from "@handijitcom/print";

import type { PrintDebugger, RollWindow } from "./print-window";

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

type NodeIds = { root?: { nodeId: number }; nodeIds?: number[] };
type BoxModel = { model?: { height: number } };

/**
 * The tallest record (`hd-sheet`) of a merged document in CSS px, or null when the document is one
 * record: every record stands on a page of its own, so the page is as long as the tallest of them,
 * not as all of them together.
 */
const tallestSheetPx = async (tool: PrintDebugger): Promise<number | null> => {
  const { root } = (await tool.sendCommand("DOM.getDocument", {
    depth: 0,
  })) as NodeIds;
  const { nodeIds = [] } = (await tool.sendCommand("DOM.querySelectorAll", {
    nodeId: root?.nodeId,
    selector: ".hd-sheet",
  })) as NodeIds;
  if (nodeIds.length < 2) return null;
  let tallest = 0;
  for (const nodeId of nodeIds) {
    const { model } = (await tool.sendCommand("DOM.getBoxModel", {
      nodeId,
    })) as BoxModel;
    tallest = Math.max(tallest, model?.height ?? 0);
  }
  return tallest > 0 ? tallest : null;
};

/**
 * The height of the document loaded in `window`, laid out for print at `widthMm`, in
 * millimetres (rounded up to a tenth, with 1 mm to spare, between 10 mm and 5 m); of records
 * merged into one document, the tallest one's. It reads the
 * layout through the DevTools protocol (`Emulation.setEmulatedMedia`, `setDeviceMetricsOverride`,
 * `Page.getLayoutMetrics`), so the page's JavaScript stays off. Rejects with a `PrinterError`
 * (`FAILED`) when the window has no debugger or the protocol fails.
 */
const measureLoadedHeightMm = async (
  window: RollWindow,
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
    const sheet = await tallestSheetPx(tool);
    await tool.sendCommand("Emulation.clearDeviceMetricsOverride");
    await tool.sendCommand("Emulation.setEmulatedMedia", { media: "" });
    const px =
      sheet ?? metrics.cssContentSize?.height ?? metrics.contentSize?.height;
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
