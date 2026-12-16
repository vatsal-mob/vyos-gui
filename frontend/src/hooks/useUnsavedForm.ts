import { useCallback } from "react";
import { useBeforeUnload, useBlocker } from "react-router-dom";

export function useUnsavedForm(dirty: boolean) {
  const blocker = useBlocker(dirty);
  useBeforeUnload(
    useCallback(
      (event) => {
        if (dirty) {
          event.preventDefault();
          event.returnValue = "";
        }
      },
      [dirty],
    ),
  );
  return blocker;
}
