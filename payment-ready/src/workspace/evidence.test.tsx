// @vitest-environment jsdom
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { sampleProject } from "@/fixtures/sample-project";
import { EvidencePanel } from "./evidence";
import { extractEvidence } from "./extract";
import type { Evidence, Pack } from "./types";

vi.mock("./extract", () => ({ extractEvidence: vi.fn() }));

const base: Pack = {
  id: "p1",
  revision: 1,
  name: "Riverside",
  reference: "EF-1",
  client: "Northgate",
  company: "Brightline",
  number: 1,
  periodEnd: "2026-02-20",
  submissionDate: "2026-02-25",
  terms: sampleProject.subcontract.paymentTerms,
  contractPence: 100_000,
  workPence: 50_000,
  previousPence: 0,
  retentionPercent: 0,
  variations: [],
  feedback: [],
  history: [],
  documents: [],
  requirements: [
    {
      type: "Contract",
      id: "contract",
      label: "Signed subcontract",
      needsExpiry: false,
    },
    {
      type: "Certificate",
      id: "policy",
      label: "Insurance",
      needsExpiry: true,
    },
  ],
};
const original = new File(["Contract EF-1"], "Contract.txt", {
  type: "text/plain",
});
const saved: Evidence = {
  id: "d1",
  type: "Contract",
  name: original.name,
  size: original.size,
  mime: original.type,
  verified: true,
  requirementId: "contract",
};
const getFile = async () => original;
const onSave =
  vi.fn<
    (pack: Pack, action: string, files?: Record<string, Blob>) => Promise<void>
  >();
const onProcessing = vi.fn();
const revoke = vi.fn();

function Harness({ initial = base }: { initial?: Pack }) {
  const [pack, setPack] = useState(initial);
  return (
    <EvidencePanel
      pack={pack}
      busy={false}
      getFile={getFile}
      onProcessing={onProcessing}
      onSave={async (next, action, files) => {
        await onSave(next, action, files);
        setPack(next);
      }}
    />
  );
}

function browse(...files: File[]) {
  fireEvent.change(screen.getByLabelText("Evidence files"), {
    target: { files },
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal(
    "URL",
    class extends URL {
      static createObjectURL = () => "blob:local-file";
      static revokeObjectURL = revoke;
    },
  );
  vi.mocked(extractEvidence).mockResolvedValue({
    type: "Contract",
    amount: 100_000,
    amounts: [100_000],
    reference: "EF-1",
    source: "Line 1",
    confidence: "high",
    excerpt: "Contract EF-1",
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("evidence review", () => {
  it("saves the original with an unverified suggestion, then records exact pence and human confirmation", async () => {
    render(<Harness />);
    browse(original);
    const view = await screen.findByRole("link", { name: "View file" });
    expect(view.getAttribute("href")).toBe("blob:local-file");
    expect(
      screen.getByRole("link", { name: "Download" }).getAttribute("download"),
    ).toBe(original.name);
    const [pack, , files] = onSave.mock.calls[0];
    const doc = pack.documents[0];
    expect(doc).toMatchObject({
      verified: false,
      requirementId: "contract",
      reference: "EF-1",
      amountPence: 100_000,
    });
    expect(files?.[doc.id]).toBe(original);
    expect(onProcessing.mock.calls).toEqual([[true], [false]]);
    expect(screen.getByText(/high confidence/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Contract value (£)"), {
      target: { value: "£1,025.09" },
    });
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Save details" }));
    await screen.findByText("Verified");
    expect(onSave.mock.calls[1][0].documents[0]).toMatchObject({
      amountPence: 102_509,
      verified: true,
    });
    fireEvent.change(screen.getByLabelText("Project reference"), {
      target: { value: "EF-2" },
    });
    expect(screen.getByRole<HTMLInputElement>("checkbox").checked).toBe(false);
    expect(screen.getByText(/reference differs/)).toBeTruthy();
  });

  it("accepts valid dropped files while explaining invalid files and preserving manual entry", async () => {
    vi.mocked(extractEvidence).mockRejectedValue(new Error("Unreadable"));
    render(<Harness />);
    const huge = new File(["1"], "large.pdf");
    Object.defineProperty(huge, "size", { value: 12 * 1024 * 1024 + 1 });
    const files = [
      new File(["x"], "unsafe.html"),
      huge,
      new File([], "empty.csv"),
      original,
    ];
    fireEvent.drop(screen.getByRole("region", { name: "Attach evidence" }), {
      dataTransfer: { files },
    });
    await screen.findByText(/No text could be read/);
    expect(screen.getByRole("alert").textContent).toMatch(
      /unsupported.*12 MB.*empty/,
    );
    expect(extractEvidence).toHaveBeenCalledTimes(1);
    expect(onSave.mock.calls[0][0].documents).toHaveLength(1);
    expect(onSave.mock.calls[0][0].documents[0]).toMatchObject({
      type: "Other",
      verified: false,
    });
  });

  it("requires a user choice for ambiguous links and a date before verifying a certificate", async () => {
    const second = {
      ...base.requirements[0],
      id: "order",
      label: "Purchase order",
    };
    render(
      <Harness
        initial={{ ...base, requirements: [...base.requirements, second] }}
      />,
    );
    browse(original);
    const requirement =
      await screen.findByLabelText<HTMLSelectElement>("Client requirement");
    expect(requirement.value).toBe("");
    fireEvent.change(requirement, { target: { value: "policy" } });
    expect(
      screen.getByLabelText<HTMLSelectElement>("Document type").value,
    ).toBe("Certificate");
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Save details" }));
    expect(screen.getByRole("alert").textContent).toMatch(/expiry date/);
    expect(onSave).toHaveBeenCalledTimes(1);
    fireEvent.change(screen.getByLabelText(/Expiry date/), {
      target: { value: "2027-01-01" },
    });
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Save details" }));
    await screen.findByText("Verified");
    expect(onSave.mock.calls[1][0].documents[0]).toMatchObject({
      type: "Certificate",
      requirementId: "policy",
      expiry: "2027-01-01",
      verified: true,
    });
  });

  it("blocks fractional pennies, requests confirmation for removal and revokes the preview URL", async () => {
    render(<Harness initial={{ ...base, documents: [saved] }} />);
    await screen.findByRole("link", { name: "View file" });
    fireEvent.change(screen.getByLabelText("Contract value (£)"), {
      target: { value: "1.999" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save details" }));
    expect(screen.getByRole("alert").textContent).toMatch(/two decimal places/);
    fireEvent.click(screen.getByRole("button", { name: "Remove" }));
    expect(onSave).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Remove file" }));
    await waitFor(() => expect(revoke).toHaveBeenCalledWith("blob:local-file"));
    expect(onSave.mock.calls[0][0].documents).toEqual([]);
  });

  it("accepts only files that fit in a project and assigns distinct IDs to same-name files", async () => {
    render(<Harness />);
    const file = new File(["1"], "note.pdf");
    Object.defineProperty(file, "size", { value: 10 * 1024 * 1024 });
    browse(...Array(6).fill(file));
    await screen.findByText(/50 MB project limit/);
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(onSave.mock.calls[0][0].documents).toHaveLength(5);
    expect(Object.keys(onSave.mock.calls[0][2] ?? {})).toHaveLength(5);
    browse(original);
    expect(screen.getByRole("alert").textContent).toMatch(/50 MB/);
    expect(onSave).toHaveBeenCalledTimes(1);
  });

  it("opens the requested evidence and clears approval when that evidence is edited", async () => {
    const docs = [
      { ...saved, id: "another", name: "another.docx", verified: false },
      saved,
    ];
    const pack = {
      ...base,
      documents: docs,
      approvedAt: "2026-02-24",
      approvedBy: "J. Smith",
    };
    render(
      <EvidencePanel
        initialDocumentId={saved.id}
        pack={pack}
        busy={false}
        getFile={getFile}
        onSave={onSave}
      />,
    );
    expect(await screen.findByRole("link", { name: "View file" })).toBeTruthy();
    expect(
      screen
        .getByRole("button", { name: /Contract.txt/ })
        .getAttribute("aria-expanded"),
    ).toBe("true");
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Save details" }));
    await screen.findByText("Updated Contract.txt");
    expect(onSave.mock.calls[0][0].approvedAt).toBeUndefined();
    expect(onSave.mock.calls[0][0].approvedBy).toBeUndefined();
  });

  it("recovers from a storage error without listing unsaved uploads", async () => {
    onSave.mockRejectedValueOnce(new Error("Storage is full"));
    render(<Harness />);
    browse(original);
    await screen.findByText("Storage is full");
    expect(screen.queryByText("Attached files")).toBeNull();
    expect(onProcessing).toHaveBeenLastCalledWith(false);
    browse(original);
    await screen.findByRole("link", { name: "Download" });
    expect(screen.queryByText("Storage is full")).toBeNull();
  });
});
