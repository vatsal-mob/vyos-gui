// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { expect, test } from "vitest";
import Login from "../../src/pages/Login";

test("router overrides are collapsed until requested", () => {
  render(<MemoryRouter><Login /></MemoryRouter>);
  expect(screen.queryByLabelText("VyOS Host")).toBeNull();
  fireEvent.click(screen.getByText("Advanced settings"));
  expect(screen.getByLabelText("VyOS Host")).toBeInstanceOf(HTMLInputElement);
});
