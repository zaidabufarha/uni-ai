import * as fc from "fast-check";
import { expect, test } from "vitest";
import { clamp } from "./clamp";

test("pulls values outside the range to its nearest end", () => {
  expect(clamp(-1, 0, 10)).toBe(0);
  expect(clamp(11, 0, 10)).toBe(10);
});

test("stays in range, and leaves values already in range alone", async () => {
  await fc.assert(
    fc.property(fc.integer(), fc.integer(), fc.nat(), (value, min, size) => {
      const max = min + size;
      const result = clamp(value, min, max);
      expect(result).toBeGreaterThanOrEqual(min);
      expect(result).toBeLessThanOrEqual(max);
      if (value >= min && value <= max) expect(result).toBe(value);
    }),
  );
});
