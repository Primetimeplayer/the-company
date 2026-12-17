import {
  isImage,
  readEvidence,
  type EvidenceText,
  type SourceLine,
} from "./extract-read";
import type { DocumentType, Extraction } from "./types";

const kinds: [DocumentType, RegExp][] = [
  [
    "Delivery note",
    /\b(?:delivery\s*(?:note|ticket|docket)|proof of delivery|pod)\b/i,
  ],
  ["Timesheet", /\btime\s*sheet[s]?\b/i],
  ["Invoice", /\b(?:invoice|inv)\b/i],
  [
    "Certificate",
    /\b(?:insurance|certificate|public liability|employers'? liability|cscs)\b/i,
  ],
  [
    "Valuation",
    /\b(?:valuations?|application for payment|payment application|payment claim)\b/i,
  ],
  ["Variation", /\b(?:variation|change order|variation order|vo)\b/i],
  [
    "Contract",
    /\b(?:sub[ -]?)?contract\b(?!\s*(?:ref|number|id|code|no\b))|\bpurchase order\b/i,
  ],
  ["Photo", /\b(?:photo(?:graph)?s?|site image)\b/i],
];

function classify(text: string) {
  const title = text.slice(0, 120).replace(/[_-]/g, " ");
  return kinds.find(([, match]) => match.test(title))?.[0];
}

function isoDate(raw: string) {
  const parts = raw.toLowerCase().split(/[ ./-]+/);
  const [day, month, year] = /^\d{4}$/.test(parts[0]) ? parts.reverse() : parts;
  const monthNumber =
    Number(month) ||
    1 +
      "jan feb mar apr may jun jul aug sep oct nov dec"
        .split(" ")
        .indexOf(month.slice(0, 3));
  const date = new Date(
    Date.UTC(Number(year), monthNumber - 1, parseInt(day, 10)),
  );
  if (
    date.getUTCDate() !== parseInt(day, 10) ||
    date.getUTCMonth() !== monthNumber - 1
  )
    return;
  return date.toISOString().slice(0, 10);
}

const projectReference =
  /\b(?:project|job|site|works|contract|scheme)[ _-]*(?:(?:ref(?:erence)?|code|number|no|id)\b\.?|#)\s*[:#=-]?\s*([a-z0-9][\w./-]{0,59})\b/i;
const shortReference =
  /(?:^|\|)\s*ref(?:erence)?\b\.?\s*[:#=-]?\s*([a-z0-9][\w./-]{0,59})\b/i;
const expiry =
  /\b(?:expir(?:es|y|ation)(?: date)?|date of expiry|valid (?:to|until|through)|cover ends)(?: on)?\s*[:=-]?\s*((?:\d{4}-\d{1,2}-\d{1,2})|(?:\d{1,2}[/.-]\d{1,2}[/.-]\d{4})|(?:\d{1,2}(?:st|nd|rd|th)? [a-z]{3,9} \d{4}))\b/i;

function poundsToPence(raw: string) {
  const unsigned = raw.replace(/(?:GBP|[£−()\s-])/gi, "");
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(unsigned)) return;
  const [pounds, fraction = ""] = unsigned.replaceAll(",", "").split(".");
  const pence = Number(pounds + fraction.padEnd(2, "0"));
  if (!Number.isSafeInteger(pence)) return;
  return /[-−(]/.test(raw) ? -pence : pence;
}

function amountRank(before: string, type?: DocumentType) {
  const label = before
    .trim()
    .replace(/[:=]$/, "")
    .trim()
    .replace(/\(?(?:£|GBP)\)?$/i, "")
    .trim();
  if (/\btotal\s*\|\s*(?:amount|value)$/i.test(label)) return 6;
  if (
    /\b(?:cumulative gross|gross valuation|gross to date|gross work to date|total work to date|total to date)$/i.test(
      label,
    )
  ) {
    return type === "Valuation" ? 9 : 4;
  }
  if (/\b(?:net due|net payable|net amount due)$/i.test(label)) return 8;
  if (
    /\b(?:amount due|balance due|total due|payment due|total payable|current claim|amount claimed|claim this period)$/i.test(
      label,
    )
  )
    return 7;
  if (
    /\b(?:revised |original )?(?:sub)?contract (?:value|sum|amount)$/i.test(
      label,
    )
  ) {
    return type === "Contract" && !/\brevised\b/i.test(label) ? 9 : 4;
  }
  if (
    /\b(?:grand total|invoice total|total|total amount|invoice amount|invoice value)$/i.test(
      label,
    )
  )
    return 6;
  if (/\b(?:variation|change order)(?: value| amount)?$/i.test(label))
    return type === "Variation" ? 6 : 3;
  if (/\b(?:amount|value|claimed|gross|claim|certified|net)$/i.test(label))
    return 4;
  if (
    /\b(?:subtotal|vat|tax|retention|discount|rate|previously paid)$/i.test(
      label,
    )
  )
    return 1;
  return 0;
}

type Candidate<T> = { value: T; rank: number; line: SourceLine; index: number };

// Equally plausible but conflicting values are shown for manual selection.
// In particular, never infer an invoice total by taking the largest number.
function choose<T>(candidates: Candidate<T>[], field: string, notes: string[]) {
  const sorted = candidates.sort((a, b) => b.rank - a.rank);
  const best = sorted[0];
  if (!best) return;
  if (
    sorted.some((item) => item.rank === best.rank && item.value !== best.value)
  ) {
    notes.push(
      `Multiple ${field} found. Check the original before choosing one.`,
    );
    return;
  }
  return best;
}

function snippet(hit: Candidate<unknown>) {
  const start = Math.max(0, hit.index - 35);
  const text = hit.line.text;
  return (
    (start ? "…" : "") +
    text.slice(start, start + 90) +
    (text.length > start + 90 ? "…" : "")
  );
}

function suggest(file: File, { lines, note, ocr }: EvidenceText): Extraction {
  const notes = note ? [note] : [];
  const fileLine = { text: file.name, source: "File name" };
  const title = lines.slice(0, 12).find((line) => classify(line.text));
  const type =
    classify((title ?? fileLine).text) ?? (isImage(file) ? "Photo" : undefined);
  const amounts: Candidate<number>[] = [];
  const references: Candidate<string>[] = [];
  const expiries: Candidate<string>[] = [];

  for (const line of lines) {
    line.text = line.text.replace(/\s+/g, " ");
    const text = line.text;
    const project = projectReference.exec(text);
    const ref = project ?? shortReference.exec(text);
    if (ref)
      references.push({
        value: ref[1],
        rank: project ? 2 : 1,
        line,
        index: ref.index,
      });
    const date = expiry.exec(text);
    if (date) {
      const value = isoDate(date[1]);
      if (value) expiries.push({ value, rank: 1, line, index: date.index });
    }

    const numbers =
      /(?<![\d,./])(?:\(\s*)?(?:[-−]\s*)?(?:£\s*|\bGBP\s*)?(?:[-−]\s*)?\d(?:[\d,]*\d)?(?:\.\d+)?(?:\s*GBP\b)?\)?(?![\w/]|[,.]\d|\s*(?:%|USD\b|EUR\b))/gi;
    for (const match of text.matchAll(numbers)) {
      const index = match.index;
      const rank = amountRank(text.slice(Math.max(index - 70, 0), index), type);
      if (!rank && !/£|GBP/i.test(match[0])) continue;
      const value = poundsToPence(match[0]);
      if (value !== undefined)
        amounts.push({ value, rank: rank || 2, line, index });
    }
  }

  const best = choose(amounts, "amounts", notes);
  const amount = best && best.rank > 1 ? best : undefined;
  const reference = choose(references, "references", notes);
  const expiryDate = choose(expiries, "expiry dates", notes);
  const hits: Candidate<unknown>[] = [
    ...(amount ? [amount] : []),
    ...(reference ? [reference] : []),
    ...(expiryDate ? [expiryDate] : []),
  ];
  const matched = hits.length > 0;
  if (title || type || !lines.length) {
    hits.push({ value: type, rank: 0, index: 0, line: title ?? fileLine });
  }
  if (!hits.length) hits.push({ value: "", rank: 0, index: 0, line: lines[0] });
  const distinct = [...new Set(amounts.map((hit) => hit.value))];
  if (distinct.length > 12) notes.push("Showing up to 12 distinct amounts.");
  if (!matched && !note)
    notes.push("Review the original and enter the details yourself.");
  const confidence =
    !matched || ocr || notes.length
      ? "low"
      : title && (!amount || amount.rank >= 4)
        ? "high"
        : "medium";
  return {
    type,
    amount: amount?.value,
    amounts: distinct.slice(0, 12),
    reference: reference?.value,
    expiry: expiryDate?.value,
    source: [...new Set(hits.map((hit) => hit.line.source))].join(" · "),
    excerpt: [...new Set(hits.map(snippet))].join(" · "),
    confidence,
    note: notes.join(" ") || undefined,
  };
}

/** Suggestions only. This never approves, signs or authenticates evidence. */
export async function extractEvidence(file: File): Promise<Extraction> {
  try {
    return suggest(file, await readEvidence(file));
  } catch {
    return suggest(file, {
      lines: [],
      note: "Could not read this file. Check the original and enter the details yourself.",
    });
  }
}
