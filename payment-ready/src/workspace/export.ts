import { isValid, parseISO } from "date-fns";
import { zipSync } from "fflate";
import {
  PDFDocument,
  PageSizes,
  StandardFonts,
  rgb,
  type PDFFont,
} from "pdf-lib";
import { formatGBP, formatPercent } from "@/domain/money";
import { formatDate as formatCalendarDate } from "@/lib/dates";
import type { Pack, Review } from "./types";

// Use the very same names on paper and in the archive. The sequence number
// disambiguates duplicates and prevents reserved device names on Windows.
function evidenceName(name: string, index: number) {
  const basename = name.split(/[\\/]/).pop() ?? "";
  const extension = basename.match(/\.[a-z0-9]{1,12}$/i)?.[0] ?? "";
  const stem = basename
    .slice(0, basename.length - extension.length)
    .normalize("NFKD")
    .replace(/\p{Mark}/gu, "")
    .replace(/[^a-z0-9_-]+/gi, "-")
    .slice(0, 96)
    .replace(/^[-_]+|[-_]+$/g, "");
  return `${String(index + 1).padStart(2, "0")}-${stem || "document"}${extension}`;
}

function isApproved(
  pack: Pack,
  review: Review,
): pack is Pack & { approvedBy: string; approvedAt: string } {
  return Boolean(
    review.ready &&
    pack.approvedBy?.trim() &&
    pack.approvedAt &&
    Number.isFinite(Date.parse(pack.approvedAt)),
  );
}

// A draft may contain the very date that failed a validation check.
function formatDate(value: string) {
  return isValid(parseISO(value)) ? formatCalendarDate(value) : "Check date";
}

export async function buildZip(
  pack: Pack,
  review: Review,
  getFile: (id: string) => Promise<Blob | undefined>,
): Promise<Uint8Array> {
  if (!isApproved(pack, review)) {
    throw new Error(
      "Complete the checks and approve the application before exporting the pack.",
    );
  }
  const files: Record<string, Uint8Array> = {
    "payment-application.pdf": await buildPdf(pack, review),
  };
  for (const [index, document] of pack.documents.entries()) {
    const blob = await getFile(document.id);
    if (!blob || blob.size !== document.size) {
      throw new Error(
        `Please reattach the original file for ${document.name} before exporting.`,
      );
    }
    files[`evidence/${evidenceName(document.name, index)}`] = new Uint8Array(
      await blob.arrayBuffer(),
    );
  }
  // Most uploads are compressed PDFs and images. Store them verbatim.
  return zipSync(files, { level: 0 });
}

const ink = rgb(0.06, 0.11, 0.21);
const muted = rgb(0.32, 0.38, 0.47);
const blue = rgb(40 / 255, 75 / 255, 232 / 255);
const pale = rgb(0.94, 0.96, 1);
const rule = rgb(0.84, 0.87, 0.92);
const green = rgb(0.03, 0.4, 0.29);
const amber = rgb(0.62, 0.29, 0.03);
const white = rgb(1, 1, 1);
const [width, height] = PageSizes.A4;
const left = 42;
const right = width - left;
const span = right - left;

export async function buildPdf(
  pack: Pack,
  review: Review,
): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const approved = isApproved(pack, review);
  const status =
    pack.id === "demo"
      ? approved
        ? "DEMO   /   APPROVED EXAMPLE"
        : "DEMO   /   DRAFT"
      : approved
        ? "APPROVED FOR SUBMISSION"
        : "DRAFT   /   FOR REVIEW";
  const number = `No. ${String(pack.number).padStart(2, "0")}`;
  pdf.setTitle(`Payment application ${number} - ${pack.name}`);
  pdf.setAuthor(pack.company);
  pdf.setSubject(status);
  pdf.setLanguage("en-GB");

  // The standard PDF fonts use WinAnsi. Normalise pasted input before both
  // measuring and drawing so unsupported characters cannot abort an export.
  const charset = new Set(regular.getCharacterSet());
  function printable(value: string) {
    return Array.from(
      value
        .normalize()
        .replace(/\s+/gu, " ")
        .replace(/[\u2010-\u2015]/g, "-"),
      (c) => {
        if (charset.has(c.codePointAt(0)!)) return c;
        const base = c.normalize("NFKD")[0];
        return charset.has(base.codePointAt(0)!) ? base : "?";
      },
    )
      .join("")
      .trim();
  }

  let page = pdf.addPage(PageSizes.A4);
  // All positions below use points measured down from the top of an A4 sheet.
  function text(
    value: string,
    x: number,
    y: number,
    size = 10,
    font = regular,
    color = ink,
    end = false,
  ) {
    const line = printable(value);
    const offset = end ? font.widthOfTextAtSize(line, size) : 0;
    page.drawText(line, { x: x - offset, y: height - y, size, font, color });
  }
  function line(y: number) {
    page.drawLine({
      start: { x: left, y: height - y },
      end: { x: right, y: height - y },
      thickness: 0.65,
      color: rule,
    });
  }
  function wrap(value: string, maxWidth: number, size: number, font: PDFFont) {
    const result: string[] = [];
    let row = "";
    for (const word of printable(value).split(" ")) {
      const next = row ? `${row} ${word}` : word;
      if (font.widthOfTextAtSize(next, size) <= maxWidth) {
        row = next;
        continue;
      }
      if (row) result.push(row);
      row = "";
      for (const c of word) {
        if (font.widthOfTextAtSize(row + c, size) > maxWidth) {
          result.push(row);
          row = "";
        }
        row += c;
      }
    }
    return [...result, row];
  }
  function field(
    value: string,
    x: number,
    y: number,
    maxWidth: number,
    size = 11,
  ) {
    let rows = wrap(value || "-", maxWidth, size, bold);
    while (rows.length > 2 && size > 8)
      rows = wrap(value, maxWidth, --size, bold);
    if (rows.length > 4) rows[3] = rows[3].slice(0, -3) + "...";
    rows
      .slice(0, 4)
      .forEach((row, i) => text(row, x, y + i * (size + 1), size, bold));
  }
  function header() {
    page.drawRectangle({
      x: left,
      y: height - 52,
      width: 21,
      height: 21,
      color: blue,
    });
    const check = [
      [5, 41],
      [9, 45],
      [16, 37],
    ];
    for (let i = 1; i < check.length; i++) {
      page.drawLine({
        start: { x: left + check[i - 1][0], y: height - check[i - 1][1] },
        end: { x: left + check[i][0], y: height - check[i][1] },
        thickness: 2.2,
        color: white,
      });
    }
    text("Payment Ready", left + 30, 46, 14, bold);
    text(status, right, 45, 9, bold, approved ? green : amber, true);
    line(69);
  }

  header();
  text("Payment application", left, 106, 28, bold);
  text(number, right, 105, 17, bold, blue, true);
  field(pack.name, left, 134, span, 14);
  [
    ["SUBCONTRACTOR", pack.company],
    ["MAIN CONTRACTOR", pack.client],
    ["PROJECT REFERENCE", pack.reference],
    ["PERIOD ENDING", formatDate(pack.periodEnd)],
  ].forEach(([label, value], i) => {
    const x = left + (i % 2) * 265;
    const y = 179 + Math.floor(i / 2) * 55;
    text(label, x, y, 8, bold, muted);
    field(value, x, y + 17, 246);
  });

  text("Valuation", left, 300, 15, bold);
  text("AMOUNTS IN GBP", right, 299, 8, bold, muted, true);
  line(311);
  const amounts = [
    ["Original contract value", pack.contractPence],
    ["Revised contract including approved variations", review.revisedPence],
    ["Work completed to date, excluding variations", pack.workPence],
    [
      pack.variations.some((v) => !v.approved)
        ? "Variations claimed, including pending approval"
        : "Variations claimed to date",
      review.variationsPence,
    ],
    ["Cumulative gross valuation", review.grossPence],
    [
      `Less retention at ${formatPercent(pack.retentionPercent)}`,
      -review.retentionPence,
    ],
    ["Less previously certified amount, net of retention", -pack.previousPence],
  ] as const;
  amounts.forEach(([label, amount], i) => {
    const y = 331 + i * 23 + (i >= 2 ? 10 : 0);
    const font = i === 4 ? bold : regular;
    text(label, left, y, 10.5, font);
    text(formatGBP(amount === 0 ? 0 : amount), right, y, 10.5, font, ink, true);
  });
  line(367);
  page.drawRectangle({
    x: left,
    y: height - 544,
    width: span,
    height: 49,
    color: pale,
  });
  text("Calculated amount due", left + 14, 524, 13, bold);
  text(formatGBP(review.duePence), right - 14, 527, 21, bold, blue, true);
  if (
    pack.claimedPence !== undefined &&
    pack.claimedPence !== review.duePence
  ) {
    text(
      "Check the difference against the stated claim",
      left,
      562,
      10,
      bold,
      amber,
    );
    text(formatGBP(pack.claimedPence), right, 562, 10, bold, amber, true);
  }

  text("Key dates", left, 594, 15, bold);
  text(
    `Submission date   ${formatDate(pack.submissionDate)}`,
    right,
    593,
    10,
    regular,
    muted,
    true,
  );
  line(605);
  [
    ["Application", review.applicationDate],
    ["Due date", review.dueDate],
    ["Payment notice", review.noticeDate],
    ["Pay-less notice", review.payLessDate],
    ["Final payment", review.finalDate],
  ].forEach(([label, date], i) => {
    const x = left + i * 108;
    text(label, x, 627, 9, regular, muted);
    text(formatDate(date), x, 644, 10.5, bold);
  });
  text(
    "These dates follow the entered contract terms. Check any changes caused by late submission.",
    left,
    666,
    9,
    regular,
    muted,
  );
  line(696);
  text(
    approved
      ? pack.id === "demo"
        ? "Fictional approval"
        : "Approved for submission"
      : "Human approval required",
    left,
    721,
    12,
    bold,
    approved ? green : amber,
  );
  if (approved) {
    field(pack.approvedBy, left, 742, 325);
    text(
      new Date(pack.approvedAt).toUTCString(),
      right,
      742,
      9,
      regular,
      muted,
      true,
    );
  } else {
    text(
      "Review the figures and supporting documents before approving this application.",
      left,
      742,
    );
  }

  let y = 0;
  function appendix() {
    page = pdf.addPage(PageSizes.A4);
    header();
    text("Supporting information", left, 104, 23, bold);
    text(number, right, 103, 13, bold, blue, true);
    field(pack.reference, left, 126, span, 10);
    y = 170;
  }

  // Repeat column headings at each page break, keeping wrapped entries together.
  type Row = [string, string, string, typeof ink?];
  function table(
    title: string,
    labels: string[],
    rows: Row[],
    { split = 260, keepAfter = 0 } = {},
  ) {
    function heading() {
      text(title, left, y, 14, bold);
      y += 14;
      page.drawRectangle({
        x: left,
        y: height - y - 22,
        width: span,
        height: 22,
        color: pale,
      });
      labels.forEach((value, i) =>
        text(
          value,
          [left + 7, left + split, right - 7][i],
          y + 14,
          8,
          bold,
          muted,
          i === 2,
        ),
      );
      y += 22;
    }
    let needsHeading = true;
    for (const [index, [first, second, last, color]] of rows.entries()) {
      const a = wrap(first, split - 17, 9.5, regular);
      const b = wrap(second, span - split - 100, 9, regular);
      const count = Math.max(a.length, b.length);
      // One very long reference can span more than a sheet. Continue the
      // details while keeping the result and identifying label on each sheet.
      for (let start = 0; start < count; start += 44) {
        const rowHeight = 12 * Math.min(count - start, 44) + 12;
        const after = index === rows.length - 1 ? keepAfter : 0;
        if (y + rowHeight + (needsHeading ? 36 : 0) + after > 765) {
          appendix();
          needsHeading = true;
        }
        if (needsHeading) heading();
        needsHeading = false;
        const firstLines =
          start < a.length ? a.slice(start, start + 44) : [a[0]];
        firstLines.forEach((value, i) =>
          text(value, left + 7, y + 16 + i * 12, 9.5),
        );
        b.slice(start, start + 44).forEach((value, i) =>
          text(value, left + split, y + 16 + i * 12, 9, regular, muted),
        );
        text(last, right - 7, y + 16, 9, bold, color, true);
        y += rowHeight;
        line(y);
      }
    }
    y += 30;
  }

  appendix();
  if (pack.variations.length) {
    table(
      "Variations claimed",
      ["DESCRIPTION", "AUTHORISATION", "AMOUNT"],
      pack.variations.map((v) => [
        v.label,
        `${v.approved ? "Approved" : "Pending"} / ${v.signed ? "signed" : "unsigned"}`,
        formatGBP(v.amountPence),
      ]),
    );
  }
  const requirements = new Map(pack.requirements.map((r) => [r.id, r.label]));
  table(
    "Supporting document index",
    ["FILE IN EVIDENCE FOLDER", "REQUIREMENT / TYPE", "REVIEW"],
    pack.documents.length
      ? pack.documents.map((doc, index) => [
          evidenceName(doc.name, index),
          [
            requirements.get(doc.requirementId ?? "") || doc.type,
            doc.reference,
            doc.expiry && `Expires ${formatDate(doc.expiry)}`,
          ]
            .filter(Boolean)
            .join(" / "),
          doc.verified ? "Verified" : "To review",
          doc.verified ? green : amber,
        ])
      : [["No evidence attached", "-", "-", muted]],
  );

  const outcomes = {
    pass: "Passed",
    warning: "Review",
    fail: "Failed",
    missing: "Missing",
  };
  const sources = new Map(
    pack.documents.map((doc, i) => [
      doc.id,
      `File ${String(i + 1).padStart(2, "0")} / ${doc.type}`,
    ]),
  );
  table(
    "Submission checklist",
    ["CHECK", "SOURCE OR ACTION", "RESULT"],
    review.checks.map((check) => {
      const source = check.documentId
        ? sources.get(check.documentId)
        : "Project details";
      return [
        check.title,
        check.status === "pass" ? source || "Evidence" : check.message,
        outcomes[check.status],
        check.status === "pass" ? green : amber,
      ];
    }),
    { split: 174, keepAfter: 104 },
  );
  if (y + 74 > 765) appendix();
  text("Before sending", left, y, 14, bold);
  [
    "Confirm the figures, supporting files and signatures against the original records.",
    "Check the client's submission channel, required file format and deadline.",
    "Send the approved pack and keep a copy of the receipt with the project records.",
  ].forEach((task, i) => {
    const baseline = y + 26 + i * 21;
    page.drawRectangle({
      x: left,
      y: height - baseline - 1,
      width: 10,
      height: 10,
      borderColor: muted,
      borderWidth: 0.8,
    });
    text(task, left + 19, baseline);
  });

  const pages = pdf.getPages();
  pages.forEach((sheet, i) => {
    page = sheet;
    line(784);
    text(
      "Payment Ready does not guarantee payment or legal compliance. This is not legal advice.",
      left,
      804,
      8.5,
      regular,
      muted,
    );
    text(`${i + 1}   /   ${pages.length}`, right, 804, 9, bold, ink, true);
  });
  return pdf.save();
}
