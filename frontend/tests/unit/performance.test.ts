import { test, expect } from "vitest";
import { chartRows, csv, mean, selectRange } from "../../src/lib/performance";
import type { Sample } from "../../src/hooks/useMonitoring";
const point = (ts: number, cpu_percent = 0): Sample => ({
  ts,
  cpu_percent,
  memory_percent: 60,
  download_mbps: null,
  upload_mbps: 1,
});
test("only append newer live readings to minute windows", () => {
  const saved = [point(60), point(120)];
  const recent = [point(115), point(120), point(125)];
  expect(selectRange(saved, recent, [100, 130], false)).toEqual([
    point(120),
    point(125),
  ]);
  expect(selectRange(saved, recent, [0, 130], true)).toEqual(saved);
});
test("leave gaps in reduced series and export zeroes separately from missing values", () => {
  const rows = Array.from({ length: 1000 }, (_, i) => point(i * 60));
  rows.splice(200, 5);
  expect(
    chartRows(rows, false, ["cpu_percent"]).some((p) => p.cpu_percent == null),
  ).toBe(true);
  expect(csv([point(0)])).toContain("1970-01-01T00:00:00.000Z,1,,1,0,60");
  expect(
    mean(
      [point(0), { ...point(1, 80), counts: { cpu_percent: 3 } }],
      "cpu_percent",
    ),
  ).toBe(60);
});
