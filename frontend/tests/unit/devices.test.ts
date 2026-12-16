import { expect, test } from "vitest";
import { dailyCoverage, deviceCSV } from "../../src/lib/devices";
test("CSV protects spreadsheet cells and distinguishes absent data", () => {
  const csv = deviceCSV(
    [
      {
        mac: "02:00:00:00:00:05",
        profile: { alias: '=test,"foo"' },
        active: true,
        reserved: false,
        entries: [],
      },
    ],
    false,
    false,
  );
  expect(csv).toContain(`"'=test,""foo"""`);
  expect(csv).toContain('"Unknown","Unknown","Unknown"');
});
test("overlapping snapshots show daily peaks without summing bytes", () => {
  expect(
    dailyCoverage([
      { ts: 60, bytes: 800 },
      { ts: 120, bytes: 900 },
      { ts: 86400, bytes: 50 },
    ]),
  ).toEqual([
    ["1970-01-02", { count: 1, peak: 50 }],
    ["1970-01-01", { count: 2, peak: 900 }],
  ]);
});
