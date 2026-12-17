import { addMonthsISO } from "@/lib/dates";
import { extractEvidence } from "./extract";
import type { Evidence, Pack, Requirement } from "./types";

export function reopen(pack: Pack): Pack {
  return { ...pack, approvedAt: undefined, approvedBy: undefined };
}

// Never assume a submitted application was certified. The contractor must
// enter the latest certificate and up-to-date work for the new period.
export function nextApplication(pack: Pack): Pack {
  return {
    ...reopen(pack),
    id: crypto.randomUUID(),
    revision: 0,
    number: pack.number + 1,
    periodEnd: addMonthsISO(pack.periodEnd, 1),
    submissionDate: addMonthsISO(pack.submissionDate, 1),
    documents: [],
    feedback: [],
    history: [],
    claimedPence: undefined,
    workPence: 0,
    previousPence: 0,
    variations: pack.variations.map((item) => ({
      ...item,
      approved: false,
      signed: false,
    })),
    requirements: pack.requirements.map((rule) => ({
      ...rule,
      id: crypto.randomUUID(),
    })),
  };
}

export function recordFeedback(
  pack: Pack,
  text: string,
  documentId?: string,
  requirement?: Requirement,
) {
  const feedback = {
    id: crypto.randomUUID(),
    text: text.trim(),
    date: new Date().toISOString(),
    documentId,
    requirementId: requirement?.id,
  };
  return {
    ...reopen(pack),
    feedback: [feedback, ...pack.feedback],
    requirements: requirement
      ? [...pack.requirements, requirement]
      : pack.requirements,
  };
}

// A fully editable example uses the same file reader and storage as a real pack.
export async function exampleProject() {
  const files: Record<string, Blob> = {};
  const requirements: Requirement[] = [];
  const documents: Evidence[] = [];
  for (const [type, text] of [
    ["Contract", "Original contract value £100,000.00"],
    ["Valuation", "Cumulative gross £80,000.00"],
  ] as const) {
    const id = crypto.randomUUID();
    const requirementId = crypto.randomUUID();
    const file = new File(
      [
        type,
        "\nWestfield House (fictional)\nProject reference WH-04\n",
        text,
        "\nPayment Ready example only",
      ],
      type + ".txt",
      { type: "text/plain" },
    );
    files[id] = file;
    const extraction = await extractEvidence(file);
    requirements.push({
      id: requirementId,
      type,
      label: type,
      needsExpiry: false,
    });
    documents.push({
      id,
      requirementId,
      type,
      name: file.name,
      size: file.size,
      mime: file.type,
      extraction,
      amountPence: extraction.amount,
      reference: extraction.reference,
      verified: false,
    });
  }
  const pack: Pack = {
    id: crypto.randomUUID(),
    revision: 0,
    name: "Westfield House (example)",
    reference: "WH-04",
    client: "Beacon Build (example)",
    company: "Hill Electrical (example)",
    number: 4,
    periodEnd: "2026-03-20",
    submissionDate: "2026-03-23",
    terms: {
      applicationDayOfMonth: 25,
      dueDateDaysAfterApplication: 7,
      paymentNoticeDaysAfterDueDate: 5,
      finalPaymentDaysAfterDueDate: 28,
      payLessNoticeDaysBeforeFinal: 7,
    },
    contractPence: 10_000_000,
    workPence: 8_000_000,
    previousPence: 5_500_000,
    retentionPercent: 5,
    variations: [],
    requirements,
    documents,
    feedback: [],
    history: [],
  };
  return { pack, files };
}
