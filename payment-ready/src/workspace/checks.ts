import { isValid, parseISO } from "date-fns";
import { formatGBP, formatPercent, sumPence } from "@/domain/money";
import {
  addDaysISO,
  applicationDateForPeriod,
  daysBetweenISO,
  formatDate,
} from "@/lib/dates";
import type { Evidence, Pack, Requirement, Review } from "./types";

type Check = Review["checks"][number];

function isCalendarDate(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && isValid(parseISO(value));
}

function reconcile(pack: Pack, checks: Check[]) {
  const {
    contractPence,
    workPence,
    variations,
    retentionPercent,
    previousPence,
    claimedPence,
  } = pack;
  // Keep the entire attempted valuation visible, even when a variation blocks approval.
  const variationsPence = sumPence(variations.map((v) => v.amountPence));
  const grossPence = workPence + variationsPence;
  const revisedPence =
    contractPence +
    sumPence(variations.filter((v) => v.approved).map((v) => v.amountPence));

  // Integer basis points avoid floating-point errors at half-penny boundaries.
  const basisPoints = Math.round(retentionPercent * 100);
  const validRate =
    basisPoints >= 0 &&
    basisPoints <= 10_000 &&
    basisPoints / 100 === retentionPercent;
  const retentionPence =
    validRate && Number.isSafeInteger(grossPence) && grossPence >= 0
      ? Number((BigInt(grossPence) * BigInt(basisPoints) + 5_000n) / 10_000n)
      : 0;
  // The previous certificate is already net of retention.
  const duePence = grossPence - retentionPence - previousPence;
  const figures = {
    variationsPence,
    grossPence,
    revisedPence,
    retentionPence,
    duePence,
  };
  const amounts = [
    contractPence,
    workPence,
    previousPence,
    claimedPence ?? 0,
    ...Object.values(figures),
    ...variations.map((v) => v.amountPence),
  ];
  if (
    !validRate ||
    !amounts.every(Number.isSafeInteger) ||
    contractPence <= 0 ||
    workPence < 0 ||
    previousPence < 0 ||
    (claimedPence ?? 0) < 0
  ) {
    checks.push({
      id: "figures",
      title: "Check the project figures",
      status: "fail",
      target: "project",
      message: !validRate
        ? "Enter retention between 0% and 100% with at most two decimal places."
        : "Enter a positive contract value and amounts in whole pence. Only variations can be deductions.",
    });
    return figures;
  }

  const withinBase = workPence <= contractPence;
  const withinRevised = grossPence <= revisedPence;
  const withinLimits = withinBase && withinRevised && grossPence >= 0;
  checks.push({
    id: "contract",
    title: "Contract limits",
    target: "project",
    status: withinLimits ? "pass" : "fail",
    message:
      `Base work of ${formatGBP(workPence)} ${withinBase ? "is within" : "exceeds"} the original contract of ${formatGBP(contractPence)}. ` +
      (grossPence < 0
        ? `Deductions bring the gross valuation to ${formatGBP(grossPence)}. Check the negative balance.`
        : `The gross valuation of ${formatGBP(grossPence)} ${withinRevised ? "is within" : "exceeds"} the revised value of ${formatGBP(revisedPence)}.`),
  });
  for (const variation of variations) {
    const needed = [
      !variation.approved && "approval",
      !variation.signed && "a signature",
    ].filter(Boolean);
    checks.push({
      id: `variation:${variation.id}`,
      title: variation.label,
      target: "project",
      status: needed.length ? "fail" : "pass",
      message: needed.length
        ? `The ${formatGBP(variation.amountPence)} variation needs ${needed.join(" and ")}. Confirm or remove it from this claim.`
        : `${formatGBP(variation.amountPence)} recorded as approved and signed.`,
    });
  }

  const mismatch = claimedPence !== undefined && claimedPence !== duePence;
  const working = `${formatGBP(grossPence)} gross less ${formatGBP(retentionPence)} retention (${formatPercent(retentionPercent)}) and ${formatGBP(previousPence)} previously certified net gives ${formatGBP(duePence)}.`;
  checks.push({
    id: "amount-due",
    title: "Net claim",
    target: "project",
    status: mismatch || duePence < 0 ? "fail" : "pass",
    message:
      working +
      (mismatch
        ? ` The stated ${formatGBP(claimedPence)} differs by ${formatGBP(Math.abs(claimedPence - duePence))}.`
        : "") +
      (duePence < 0
        ? " The calculation is negative. Check the valuation and previous certificate."
        : ""),
  });
  return figures;
}

function timetable(
  { terms, periodEnd, submissionDate }: Pack,
  checks: Check[],
) {
  const base = {
    id: "application-date",
    title: "Application date",
    target: "project",
  } as const;
  const invalidDates = () => {
    checks.push({
      ...base,
      status: "fail",
      message: "Check the period end, submission date and payment terms.",
    });
    return {
      applicationDate: "",
      dueDate: "",
      finalDate: "",
      noticeDate: "",
      payLessDate: "",
    };
  };
  const offsets = [
    terms.dueDateDaysAfterApplication,
    terms.paymentNoticeDaysAfterDueDate,
    terms.finalPaymentDaysAfterDueDate,
    terms.payLessNoticeDaysBeforeFinal,
  ];
  if (
    !isCalendarDate(periodEnd) ||
    !isCalendarDate(submissionDate) ||
    !Number.isInteger(terms.applicationDayOfMonth) ||
    terms.applicationDayOfMonth < 1 ||
    terms.applicationDayOfMonth > 31 ||
    offsets.some((days) => !Number.isInteger(days) || days < 0 || days > 365)
  ) {
    return invalidDates();
  }
  // Late submissions never silently move the contractual timetable.
  const applicationDate = applicationDateForPeriod(
    periodEnd,
    terms.applicationDayOfMonth,
  );
  const latest =
    terms.dueDateDaysAfterApplication +
    Math.max(
      terms.finalPaymentDaysAfterDueDate,
      terms.paymentNoticeDaysAfterDueDate,
    );
  if (
    !isCalendarDate(applicationDate) ||
    daysBetweenISO(applicationDate, "9999-12-31") < latest
  )
    return invalidDates();
  const dueDate = addDaysISO(
    applicationDate,
    terms.dueDateDaysAfterApplication,
  );
  const finalDate = addDaysISO(dueDate, terms.finalPaymentDaysAfterDueDate);
  const noticeDate = addDaysISO(dueDate, terms.paymentNoticeDaysAfterDueDate);
  const payLessDate = addDaysISO(
    finalDate,
    -terms.payLessNoticeDaysBeforeFinal,
  );
  const late = submissionDate > applicationDate;
  checks.push({
    ...base,
    status: late ? "warning" : "pass",
    message: late
      ? `Planned submission on ${formatDate(submissionDate)} is after ${formatDate(applicationDate)}. Confirm the timetable with your client.`
      : `Planned submission on ${formatDate(submissionDate)} is on or before ${formatDate(applicationDate)}.`,
  });
  return { applicationDate, dueDate, finalDate, noticeDate, payLessDate };
}

function reviewFile(
  pack: Pack,
  doc: Evidence,
  requirement: Requirement | undefined,
  figures: ReturnType<typeof reconcile>,
): Check {
  const issues: string[] = [];
  const missing: string[] = [];
  const details: string[] = [];
  let expiresSoon = false;
  if (!doc.verified)
    missing.push("Review the original and confirm the details.");
  if (requirement && doc.type !== requirement.type) {
    issues.push(
      `This is marked as ${doc.type}. The requirement calls for ${requirement.type}.`,
    );
  }
  if (doc.reference?.trim()) {
    if (
      doc.reference.trim().toUpperCase() !== pack.reference.trim().toUpperCase()
    ) {
      issues.push(`Reference ${doc.reference} differs from ${pack.reference}.`);
    } else {
      details.push(`Reference ${pack.reference} matches.`);
    }
  }
  // Other document amounts have no single, unambiguous counterpart in the pack.
  const expected = {
    Contract: { label: "original contract", value: pack.contractPence },
    Valuation: { label: "cumulative gross", value: figures.grossPence },
    Invoice: { label: "net claim", value: figures.duePence },
  };
  if (
    doc.amountPence !== undefined &&
    (doc.type === "Contract" ||
      doc.type === "Valuation" ||
      doc.type === "Invoice")
  ) {
    const { label, value } = expected[doc.type];
    if (doc.amountPence !== value) {
      issues.push(
        `The recorded ${formatGBP(doc.amountPence)} differs from the ${label} of ${formatGBP(value)}.`,
      );
    } else {
      details.push(`${formatGBP(value)} matches the ${label}.`);
    }
  }
  if (doc.expiry) {
    if (!isCalendarDate(doc.expiry)) {
      issues.push("Enter a valid expiry date.");
    } else if (isCalendarDate(pack.submissionDate)) {
      const days = daysBetweenISO(pack.submissionDate, doc.expiry);
      if (days < 0) {
        issues.push(
          `Expiry on ${formatDate(doc.expiry)} precedes submission on ${formatDate(pack.submissionDate)}. Attach a renewal.`,
        );
      } else {
        expiresSoon = days <= 30;
        details.push(
          `Expires on ${formatDate(doc.expiry)}.${expiresSoon ? " Check whether a renewal is needed." : ""}`,
        );
      }
    }
  } else if (requirement?.needsExpiry) {
    missing.push("Add the required expiry date.");
  }
  return {
    id: `document:${doc.id}`,
    title: requirement?.label ?? doc.name,
    target: "evidence",
    documentId: doc.id,
    status: issues.length
      ? "fail"
      : missing.length
        ? "missing"
        : expiresSoon
          ? "warning"
          : "pass",
    message: [
      `${doc.name} ${doc.verified ? "was marked as reviewed." : "needs review."}`,
      ...issues,
      ...missing,
      ...details,
    ].join(" "),
  };
}

export function checkPack(pack: Pack): Review {
  const checks: Check[] = [];
  const figures = reconcile(pack, checks);
  const dates = timetable(pack, checks);
  if (!pack.requirements.length) {
    checks.push({
      id: "requirements",
      title: "Client requirements",
      target: "project",
      status: "warning",
      message:
        "No evidence requirements are listed. Confirm the checklist with your client.",
    });
  }

  // A file can satisfy one named requirement. A type alone is ambiguous for repeated rules.
  const covered = new Set<string>();
  for (const doc of pack.documents) {
    const sameType = pack.requirements.filter((rule) => rule.type === doc.type);
    const rule = doc.requirementId
      ? pack.requirements.find(
          (candidate) => candidate.id === doc.requirementId,
        )
      : sameType.length === 1
        ? sameType[0]
        : undefined;
    const check = reviewFile(pack, doc, rule, figures);
    if (rule && !covered.has(rule.id)) {
      check.id = `requirement:${rule.id}`;
      covered.add(rule.id);
    }
    checks.push(check);
  }
  for (const rule of pack.requirements) {
    if (!covered.has(rule.id)) {
      checks.push({
        id: `requirement:${rule.id}`,
        title: rule.label,
        status: "missing",
        target: "evidence",
        message: `Attach or link a file of type “${rule.type}” for ${pack.client} and confirm its details.`,
      });
    }
  }

  return {
    ...figures,
    ...dates,
    checks,
    passed: checks.filter((check) => check.status === "pass").length,
    ready: checks.every(
      (check) => check.status === "pass" || check.status === "warning",
    ),
  };
}
