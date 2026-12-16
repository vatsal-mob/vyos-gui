import { expect, test } from "vitest";
import { usePendingStore } from "../../src/store/pending";

test("rollback preserves edits and confirmation only clears the reviewed batch", () => {
  const { add, track, resolve, clear } = usePendingStore.getState();
  add(["first"]);
  track(1, ["first"]);
  resolve(1, false);
  expect(usePendingStore.getState().tokens).toEqual(["first"]);
  track(2, ["first"]);
  add(["later"]);
  resolve(1, true);
  expect(usePendingStore.getState().tokens).toEqual(["first", "later"]);
  resolve(2, true);
  expect(usePendingStore.getState().tokens).toEqual(["later"]);
  clear();
});
