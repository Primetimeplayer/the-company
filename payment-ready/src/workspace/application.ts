import { addMonthsISO } from "@/lib/dates";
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

// The demo lives in memory, separate from the user's saved packs.
export const deliveryFile = "DN-2841-delivery-note.pdf";
export async function readDemoFile(name: string) {
  const response = await fetch("/demo/" + name);
  const file = await response.blob();
  if (!response.ok || (await file.slice(0, 5).text()) !== "%PDF-")
    throw new Error("Could not load the sample PDF. Refresh to try again.");
  return file.slice(0, file.size, "application/pdf");
}
export async function exampleProject(read = readDemoFile) {
  const files: Record<string, Blob> = {};
  const requirements: Requirement[] = [
    {
      id: "contract",
      type: "Contract",
      label: "Signed subcontract",
      needsExpiry: false,
    },
    {
      id: "variation",
      type: "Variation",
      label: "Approved variation order",
      needsExpiry: false,
    },
    {
      id: "hours",
      type: "Timesheet",
      label: "Weekly timesheet",
      needsExpiry: false,
    },
    {
      id: "delivery",
      type: "Delivery note",
      label: "Signed delivery note",
      needsExpiry: false,
    },
  ];
  const documents: Evidence[] = await Promise.all(
    [
      ["WH-04-subcontract.pdf", 10000000],
      ["VO-017-lighting.pdf", 240000],
      ["TS-0320-timesheet.pdf", 192000],
    ].map(async ([name, amount], i) => {
      const { id, type } = requirements[i];
      const blob = await read(String(name));
      files[id] = blob;
      return {
        id,
        type,
        name: String(name),
        size: blob.size,
        mime: "application/pdf",
        verified: true,
        reference: "WH-04",
        amountPence: Number(amount),
        requirementId: id,
      };
    }),
  );
  const pack: Pack = {
    id: "demo",
    revision: 1,
    name: "Westfield House",
    reference: "WH-04",
    client: "Northgate Build Ltd",
    company: "Brightline Electrical Ltd",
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
    contractPence: 10000000,
    workPence: 7760000,
    previousPence: 5500000,
    retentionPercent: 5,
    claimedPence: 2100000,
    variations: [
      {
        id: "vo17",
        label: "VO-017 · Level 3 emergency lighting",
        amountPence: 240000,
        approved: true,
        signed: true,
      },
    ],
    requirements,
    documents,
    feedback: [],
    history: [
      {
        date: "2026-03-23T09:30:00Z",
        action: "J. Patel reviewed the contract, variation and timesheet",
      },
      {
        date: "2026-03-23T09:15:00Z",
        action: "Created application 04 for the electrical fit-out",
      },
    ],
  };
  return { pack, files };
}
