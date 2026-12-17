// @vitest-environment jsdom
import "fake-indexeddb/auto";
import {
  cleanup,
  render,
  screen,
  fireEvent,
  waitFor,
} from "@testing-library/react";
import { afterEach, it, expect, vi } from "vitest";
import { Workspace } from "./workspace";
import { listPacks } from "./storage";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
it("creates a pack, gates approval, reopens on feedback and restores the updated project", async () => {
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  window.location.hash = "new";
  render(<Workspace />);
  await screen.findByText("New project");
  for (const [label, value] of [
    [/Project name/, "Riverside"],
    [/Project reference/, "RB-17"],
    [/Client or main contractor/, "Acorn Build"],
    [/Your company/, "Example Ltd"],
    [/Original contract value/, "100000"],
    [/Work completed to date/, "85000"],
    [/Previously certified/, "60000"],
    [/Retention \(%/, "5"],
  ] as const) {
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  }
  const button = (name: string) => screen.getByRole("button", { name });
  fireEvent.click(button("Remove requirement Contract"));
  fireEvent.click(button("Remove requirement Valuation"));
  fireEvent.click(button("Create project"));
  await screen.findByText("Approval and download");
  expect(screen.getByText("£20,750.00")).toBeTruthy();
  expect(button("Approve pack").hasAttribute("disabled")).toBe(true);
  fireEvent.change(screen.getByLabelText("Reviewer name"), {
    target: { value: "Sam" },
  });
  fireEvent.click(screen.getByLabelText(/I have checked/));
  fireEvent.click(button("Approve pack"));
  await screen.findByText("Download pack (ZIP)");
  expect((await listPacks())[0].approvedBy).toBe("Sam");
  fireEvent.click(screen.getByText("Feedback & activity"));
  await screen.findByText("Record a correction");
  fireEvent.change(screen.getByLabelText("Client feedback"), {
    target: { value: "Please include the signed delivery note." },
  });
  fireEvent.click(screen.getByLabelText("Add an evidence requirement"));
  fireEvent.change(screen.getByLabelText("Requirement"), {
    target: { value: "Signed delivery note" },
  });
  fireEvent.click(button("Save feedback"));
  await waitFor(async () =>
    expect((await listPacks())[0].approvedAt).toBeUndefined(),
  );
  cleanup();
  render(<Workspace />);
  await screen.findByText("Record a correction");
  fireEvent.click(screen.getByText("Readiness report"));
  await screen.findByText("Signed delivery note");
  expect(screen.queryByText("Approve pack")).toBeNull();
  expect(screen.queryByText("Download pack (ZIP)")).toBeNull();
}, 15000);
