// shortcut: placeholder so the test tools have something to run, delete when phase 1 adds real rules
export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}
