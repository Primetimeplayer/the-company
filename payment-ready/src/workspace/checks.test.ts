import { describe, expect, it } from "vitest";
import { checkPack } from "./checks";
import type { Evidence, Pack, Requirement } from "./types";

const rule: Requirement = {
  id: "original",
  type: "Contract",
  label: "Signed subcontract",
  needsExpiry: false,
};
const contract: Evidence = {
  id: "file",
  name: "agreement.pdf",
  size: 400,
  mime: "application/pdf",
  type: "Contract",
  verified: true,
  reference: " p-42 ",
  amountPence: 10_000_000,
};
const variation = {
  id: "1",
  label: "Additional lighting",
  amountPence: 1_000_000,
  approved: true,
  signed: true,
};
const pack: Pack = {
  id: "p",
  revision: 1,
  name: "Fit-out",
  client: "Builder",
  company: "Electrician",
  reference: "P-42",
  number: 2,
  periodEnd: "2024-02-20",
  submissionDate: "2024-02-29",
  terms: {
    applicationDayOfMonth: 31,
    dueDateDaysAfterApplication: 7,
    paymentNoticeDaysAfterDueDate: 5,
    finalPaymentDaysAfterDueDate: 28,
    payLessNoticeDaysBeforeFinal: 7,
  },
  contractPence: 10_000_000,
  workPence: 7_500_000,
  retentionPercent: 5,
  previousPence: 6_000_000,
  claimedPence: 2_075_000,
  variations: [variation],
  requirements: [rule],
  documents: [contract],
  history: [],
  feedback: [],
};

function review(changes: Partial<Pack> = {}) {
  return checkPack({ ...pack, ...changes });
}

describe("Payment reconciliation", () => {
  it("applies retention once to cumulative gross and deducts the last net certificate", () => {
    const result = review();
    expect(result).toMatchObject({
      variationsPence: 1_000_000,
      revisedPence: 11_000_000,
      grossPence: 8_500_000,
      retentionPence: 425_000,
      duePence: 2_075_000,
      ready: true,
    });
    expect(result.passed).toBe(result.checks.length);
    expect(
      review({ retentionPercent: 0, claimedPence: 2_500_000 }),
    ).toMatchObject({
      duePence: 2_500_000,
      ready: true,
    });
  });

  it("rounds exactly half a penny up even for fractional retention rates", () => {
    // At 0.57%, £50 yields 28.5 pence. Floating-point multiplication alone gives 28.499999999999996.
    expect(
      review({
        workPence: 5_000,
        variations: [],
        previousPence: 0,
        retentionPercent: 0.57,
        claimedPence: undefined,
      }),
    ).toMatchObject({ retentionPence: 29, duePence: 4_971, ready: true });
  });

  it("shows a one-penny discrepancy without overwriting the calculated claim", () => {
    const result = review({ claimedPence: 2_075_001 });
    expect(result).toMatchObject({ duePence: 2_075_000, ready: false });
    const check = result.checks.find((item) => item.id === "amount-due");
    expect(check?.message).toContain("£20,750.01");
    expect(check?.message).toContain("£20,750.00");
    expect(check?.message).toContain("£0.01");
  });

  it.each([
    { approved: false, signed: true, revisedPence: 10_000_000 },
    { approved: true, signed: false, revisedPence: 11_000_000 },
    { approved: false, signed: false, revisedPence: 10_000_000 },
  ])(
    "blocks a variation with approved=$approved, signed=$signed but keeps the attempted claim",
    ({ approved, signed, revisedPence }) => {
      const result = review({
        variations: [{ ...variation, approved, signed }],
      });
      expect(result).toMatchObject({
        revisedPence,
        grossPence: 8_500_000,
        ready: false,
      });
      expect(
        result.checks.find((item) => item.id === "variation:1")?.status,
      ).toBe("fail");
    },
  );

  it("allows approved deductions and blocks negative claims", () => {
    const changes = {
      variations: [{ ...variation, amountPence: -1_000_000 }],
      claimedPence: undefined,
    };
    expect(review(changes)).toMatchObject({
      revisedPence: 9_000_000,
      grossPence: 6_500_000,
      duePence: 175_000,
      ready: true,
    });
    expect(review({ ...changes, previousPence: 6_175_001 })).toMatchObject({
      duePence: -1,
      ready: false,
    });
  });

  it.each([
    { contractPence: 0 },
    { workPence: 10_000_001 },
    { previousPence: -1 },
    { retentionPercent: -1 },
    { retentionPercent: 100.01 },
    { retentionPercent: 1.234 },
    { workPence: 1.1 },
    { workPence: Number.NaN },
    { contractPence: Number.MAX_SAFE_INTEGER },
  ])("blocks invalid or out-of-bounds inputs %j", (changes) => {
    expect(
      review({
        ...changes,
        claimedPence: undefined,
        documents: [{ ...contract, amountPence: undefined }],
      }).ready,
    ).toBe(false);
  });
});

describe("Dates and document review", () => {
  it("keeps the original deadlines for a late submission and excludes warnings from the pass count", () => {
    const result = review({ submissionDate: "2024-03-01" });
    expect(result).toMatchObject({
      applicationDate: "2024-02-29",
      dueDate: "2024-03-07",
      noticeDate: "2024-03-12",
      finalDate: "2024-04-04",
      payLessDate: "2024-03-28",
      ready: true,
    });
    expect(result.passed).toBe(result.checks.length - 1);
    expect(
      result.checks.find((item) => item.id === "application-date")?.status,
    ).toBe("warning");
  });

  it("rejects invalid calendar dates and terms", () => {
    expect(review({ periodEnd: "2025-02-29" }).ready).toBe(false);
    expect(review({ submissionDate: "" }).ready).toBe(false);
    expect(
      review({ terms: { ...pack.terms, applicationDayOfMonth: 32 } }).ready,
    ).toBe(false);
    expect(
      review({ terms: { ...pack.terms, dueDateDaysAfterApplication: 1e10 } })
        .ready,
    ).toBe(false);
    expect(review({ periodEnd: "9999-12-31" }).ready).toBe(false);
  });

  it("distinguishes no checklist from missing required evidence", () => {
    expect(review({ documents: [], requirements: [] })).toMatchObject({
      ready: true,
    });
    const result = review({ documents: [] });
    expect(result.ready).toBe(false);
    expect(result.checks).toContainEqual(
      expect.objectContaining({
        id: "requirement:original",
        status: "missing",
      }),
    );
  });

  it("requires a human review even for high-confidence extraction", () => {
    const extraction = {
      confidence: "high" as const,
      excerpt: "",
      source: "page 1",
      amounts: [10_000_000],
    };
    const result = review({
      documents: [{ ...contract, verified: false, extraction }],
    });
    expect(result.ready).toBe(false);
    expect(
      result.checks.find((item) => item.documentId === "file")?.message,
    ).toContain("Review the original");
  });

  it("blocks mismatched project references and types even on reviewed files", () => {
    const result = review({
      documents: [
        {
          ...contract,
          reference: "P-43",
          type: "Other",
          requirementId: rule.id,
        },
      ],
    });
    expect(result.ready).toBe(false);
    const check = result.checks.find((item) => item.documentId === contract.id);
    expect(check?.message).toMatch(/P-43.*P-42/);
    expect(check?.message).toMatch(/Other.*Contract/);
  });

  it("compares the relevant amount for each document, including additional files", () => {
    const valuation = {
      ...contract,
      id: "val",
      type: "Valuation" as const,
      amountPence: 8_500_000,
    };
    const invoice = {
      ...contract,
      id: "inv",
      type: "Invoice" as const,
      amountPence: 2_075_000,
    };
    const other = {
      ...contract,
      id: "other",
      type: "Other" as const,
      amountPence: 0,
    };
    expect(
      review({ documents: [contract, valuation, invoice, other] }).ready,
    ).toBe(true);
    for (const doc of [contract, valuation, invoice]) {
      const result = review({
        documents: [contract, { ...doc, id: "extra", amountPence: 0 }],
      });
      expect(result.ready).toBe(false);
      expect(
        result.checks.find((item) => item.documentId === "extra")?.message,
      ).toContain("£0.00");
    }
  });

  it("never counts the same file against two distinct requirements of the same type", () => {
    const requirements = [rule, { ...rule, id: "addendum" }];
    const original = { ...contract, requirementId: "original" };
    const addendum = {
      ...contract,
      id: "amendment",
      requirementId: "addendum",
    };
    expect(
      review({ requirements }).checks.filter(
        (item) => item.status === "missing",
      ),
    ).toHaveLength(2);
    expect(review({ requirements, documents: [original] }).ready).toBe(false);
    expect(
      review({ requirements, documents: [original, addendum] }).ready,
    ).toBe(true);
  });

  it("requires expiry if specified and treats the submission date as inclusive", () => {
    const requirements = [{ ...rule, needsExpiry: true }];
    for (const expiry of [undefined, "2024-02-28", "2024-02-31"]) {
      expect(
        review({ requirements, documents: [{ ...contract, expiry }] }).ready,
      ).toBe(false);
    }
    const result = review({
      requirements,
      documents: [{ ...contract, expiry: pack.submissionDate }],
    });
    expect(result.ready).toBe(true);
    expect(
      result.checks.find((item) => item.documentId === contract.id)?.status,
    ).toBe("warning");
  });
});
