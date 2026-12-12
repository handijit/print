/**
 * The largest size not above `size` that is a whole number of `step`s (a printer dot), so
 * that a preview draws the bars a thermal printer can draw. Never less than one step.
 */
const snapDown = (size: number, step: number | undefined): number =>
  step === undefined || step <= 0
    ? size
    : Math.max(step, Math.floor(size / step + 1e-9) * step);

/** Runs of dark modules (`1`) as [start, length]. */
const barRuns = (modules: string): [number, number][] => {
  const runs: [number, number][] = [];
  let start = -1;
  for (let i = 0; i <= modules.length; i += 1) {
    const isBar = modules[i] === "1";
    if (isBar && start === -1) start = i;
    if (!isBar && start !== -1) {
      runs.push([start, i - start]);
      start = -1;
    }
  }
  return runs;
};

/** A row of matrix cells as a module string. */
const cellsToModules = (cells: readonly boolean[]): string =>
  cells.map((cell) => (cell ? "1" : "0")).join("");

export { barRuns, cellsToModules, snapDown };
