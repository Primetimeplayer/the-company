// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { sampleProject } from "@/fixtures/sample-project";
import { ProjectForm } from "./project-form";
import type { Pack } from "./types";

const existing: Pack = {
  id: "p1",
  revision: 3,
  name: "Riverside",
  reference: "RSA-102",
  client: "Northgate",
  company: "Brightline",
  number: 2,
  periodEnd: "2026-03-19",
  submissionDate: "2026-03-24",
  terms: sampleProject.subcontract.paymentTerms,
  contractPence: 200_000,
  workPence: 125_000,
  previousPence: 40_000,
  retentionPercent: 5,
  approvedAt: "2026-03-22",
  approvedBy: "Morgan",
  variations: [],
  history: [],
  feedback: [],
  requirements: [
    { id: "contract", label: "Contract", type: "Contract", needsExpiry: false },
  ],
  documents: [
    {
      id: "doc",
      requirementId: "contract",
      verified: true,
      type: "Contract",
      name: "contract.pdf",
      size: 413,
      mime: "application/pdf",
    },
  ],
};

function enter(label: RegExp, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

function click(name: string) {
  fireEvent.click(screen.getByRole("button", { name }));
}

const onSave = vi.fn<(pack: Pack) => void>();
const props = { onSave, onCancel: vi.fn(), busy: false };

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("ProjectForm", () => {
  it("creates a pack with precise UK amounts, a signed variation and a custom client requirement", () => {
    render(<ProjectForm {...props} />);
    enter(/Project name/, "  Riverside  ");
    enter(/Project reference/, "RS-1");
    enter(/Client or main contractor/, "Northgate");
    enter(/Your company/, "Brightline");
    enter(/Period end/, "2026-02-20");
    enter(/Submission date/, "2026-02-25");
    enter(/Original contract value/, "£10,001.59");
    enter(/Work completed/, "70");
    enter(/Retention/, "0.57");
    click("Add variation");
    enter(/Variation description/, "Credit");
    enter(/Amount claimed/, "-£20");
    fireEvent.click(screen.getByLabelText("Approved"));
    fireEvent.click(screen.getByLabelText("Signed"));
    // Exactly 28.5p of retention must be rounded up in both the preview and the pack.
    expect(screen.getByText("£49.71")).toBeTruthy();
    enter(/Add requirement/, "Other");
    fireEvent.change(screen.getAllByLabelText("Requirement name").at(-1)!, {
      target: { value: "Site diary" },
    });
    click("Create project");
    const [pack] = onSave.mock.calls[0];
    expect(pack).toMatchObject({
      name: "Riverside",
      reference: "RS-1",
      contractPence: 1_000_159,
      workPence: 7_000,
      terms: { applicationDayOfMonth: 25 },
      retentionPercent: 0.57,
      variations: [
        { label: "Credit", amountPence: -2000, approved: true, signed: true },
      ],
    });
    expect(pack.requirements.map((r) => r.label)).toEqual([
      "Contract",
      "Valuation",
      "Site diary",
    ]);
  });

  it("keeps the explicit contractual date and reopens changed requirements and approvals", () => {
    render(<ProjectForm {...props} initial={existing} />);
    fireEvent.click(screen.getByText("Payment terms"));
    enter(/Application day of month/, "23");
    enter(/Submission date/, "2026-03-27");
    fireEvent.click(screen.getByText("Contract", { selector: "summary span" }));
    fireEvent.change(screen.getAllByLabelText(/Requirement name/)[0], {
      target: { value: "Signed subcontract" },
    });
    click("Save changes");
    const [pack] = onSave.mock.calls[0];
    expect(pack).toMatchObject({
      id: existing.id,
      revision: 3,
      terms: { applicationDayOfMonth: 23 },
      documents: [{ id: "doc", requirementId: "contract", verified: false }],
    });
    expect(pack.approvedAt).toBeUndefined();
    expect(pack.approvedBy).toBeUndefined();
    expect(existing.documents[0].verified).toBe(true);
  });

  it("prevents invalid claims and accepts a corrected value", () => {
    render(<ProjectForm {...props} initial={existing} />);
    for (const invalid of ["0", "-1", "1.999", "1,23.45"]) {
      enter(/Original contract value/, invalid);
      click("Save changes");
      expect(onSave).not.toHaveBeenCalled();
    }
    enter(/Original contract value/, "2,000.05");
    enter(/Previously certified/, "-1");
    click("Save changes");
    expect(onSave).not.toHaveBeenCalled();
    enter(/Previously certified/, "25.90");
    click("Save changes");
    expect(onSave.mock.calls[0][0]).toMatchObject({
      contractPence: 200005,
      previousPence: 2590,
    });
  });

  it("does not duplicate a preset contract or save a cancelled project", () => {
    render(<ProjectForm {...props} preset={existing.requirements} />);
    expect(
      screen.getAllByText("Contract", { selector: "summary span" }),
    ).toHaveLength(1);
    click("Cancel");
    expect(props.onCancel).toHaveBeenCalledOnce();
    expect(onSave).not.toHaveBeenCalled();
  });
});
