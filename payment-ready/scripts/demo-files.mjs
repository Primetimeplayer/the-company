// Run with node scripts/demo-files.mjs to regenerate the fictional originals.
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { mkdir, writeFile } from "node:fs/promises";
const docs = [
  [
    "WH-04-subcontract.pdf",
    "Electrical subcontract",
    "SC-0418",
    "12 December 2025",
    "Northgate Build Ltd",
    "Commercial terms",
    [
      ["Subcontractor", "Brightline Electrical Ltd"],
      ["Scope", "Electrical fit-out, floors 1 to 4"],
      ["Original contract value", "£100,000.00"],
      ["Retention", "5% of cumulative gross valuation"],
      ["Application cut-off", "25th day of each calendar month"],
      ["Payment due", "7 calendar days after cut-off"],
      ["Final payment", "28 days after the due date"],
      [
        "Notices",
        "Payment within 5 days of due date. Pay less 7 days before final date.",
      ],
    ],
    "Applications must include approved variations and weekly timesheets. Supply a signed delivery note for each delivery of light fittings to site.",
    "S. Morgan · Commercial manager",
    "J. Patel · Contracts manager",
  ],
  [
    "VO-017-lighting.pdf",
    "Variation order",
    "VO-017",
    "13 March 2026",
    "Northgate Build Ltd",
    "Additional emergency lighting",
    [
      [
        "Instruction",
        "Install 12 additional emergency LED fittings on level 3",
      ],
      ["Drawing", "WH-E-303 rev C"],
      ["Materials", "12 fittings × £40.00 = £480.00"],
      ["Labour", "48 electrician hours × £40.00 = £1,920.00"],
      ["Variation value", "£2,400.00"],
      ["Status", "Approved for application 04"],
    ],
    "The price includes installation, termination and functional checks. Support the claim with a signed supplier delivery note and the site timesheet.",
    "S. Morgan · Commercial manager",
    "J. Patel · Contracts manager",
  ],
  [
    "TS-0320-timesheet.pdf",
    "Weekly timesheet",
    "TS-0320",
    "20 March 2026",
    "Brightline Electrical Ltd",
    "Week ending 20 March 2026",
    [
      ["Work order", "VO-017  /  Level 3 emergency lighting"],
      [
        "Mon 16 Mar",
        "A. Shah 8 h    /    M. Jones 8 h    /    Set out and cabling",
      ],
      [
        "Tue 17 Mar",
        "A. Shah 8 h    /    M. Jones 8 h    /    Fit and terminate",
      ],
      [
        "Wed 18 Mar",
        "A. Shah 8 h    /    M. Jones 8 h    /    Test and commission",
      ],
      ["Total hours", "48 hours"],
      ["Labour total", "£1,920.00"],
    ],
    "Two electricians completed 24 hours each at £40.00 per hour. This labour is included in VO-017 and must not be added to the valuation twice.",
    "M. Jones · Lead electrician",
    "R. Evans · Site manager",
  ],
  [
    "DN-2841-delivery-note.pdf",
    "Signed delivery note",
    "DN-2841",
    "16 March 2026",
    "Southbank Electrical Supplies Ltd",
    "Goods received on site",
    [
      ["Customer", "Brightline Electrical Ltd"],
      ["Order", "PO-721  /  VO-017"],
      ["Delivery time", "16 March 2026 at 08:15"],
      ["Item", "EL-3H  /  LED emergency light, three-hour maintained"],
      ["Ordered", "12 units"],
      ["Delivered", "12 units, no shortages"],
      ["Condition", "Received in good order"],
    ],
    "Received at the Westfield House loading bay for installation on level 3. This receipt covers all twelve fittings under variation VO-017.",
    "C. Wells · Driver",
    "R. Evans · Site manager",
  ],
];
const ink = rgb(0.07, 0.12, 0.22),
  blue = rgb(0.15, 0.28, 0.84),
  muted = rgb(0.32, 0.39, 0.5),
  line = rgb(0.86, 0.89, 0.93);
await mkdir("public/demo", { recursive: true });
for (const [
  file,
  title,
  id,
  date,
  issuer,
  section,
  rows,
  note,
  by,
  accepted,
] of docs) {
  const pdf = await PDFDocument.create();
  pdf.setTitle(title + " · " + id + " · Fictional example");
  pdf.setCreationDate(new Date("2026-03-23T09:00:00Z"));
  pdf.setModificationDate(new Date("2026-03-23T09:00:00Z"));
  const normal = await pdf.embedFont(StandardFonts.Helvetica),
    bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const p = pdf.addPage([595, 842]);
  const txt = (value, x, y, size = 11, font = normal, color = ink) =>
    p.drawText(value, { x, y: 842 - y, size, font, color });
  const hr = (y) =>
    p.drawLine({
      start: { x: 44, y: 842 - y },
      end: { x: 551, y: 842 - y },
      thickness: 0.8,
      color: line,
    });
  txt(issuer, 44, 55, 14, bold, blue);
  txt("FICTIONAL DEMO", 458, 54, 10, bold, muted);
  hr(76);
  txt(title, 44, 129, 28, bold);
  txt(id + "   /   " + date, 44, 157, 12, normal, muted);
  p.drawRectangle({
    x: 44,
    y: 590,
    width: 507,
    height: 67,
    color: rgb(0.94, 0.96, 1),
  });
  txt("Westfield House · 18 Mill Wharf, Birmingham", 58, 213, 14, bold);
  txt("Project reference WH-04", 58, 235, 11, normal, muted);
  txt(section, 44, 292, 16, bold);
  rows.forEach(([label, value], i) => {
    const y = 328 + 36 * i;
    hr(y - 21);
    txt(label, 44, y, 11, normal, muted);
    txt(
      value,
      192,
      y,
      Math.min(11, 353 / bold.widthOfTextAtSize(value, 1)),
      bold,
    );
  });
  let y = 622,
    row = "";
  for (const word of note.split(" ")) {
    if (normal.widthOfTextAtSize(row + word, 11) > 500) {
      txt(row, 44, y);
      row = "";
      y += 16;
    }
    row += word + " ";
  }
  txt(row, 44, y);
  hr(685);
  txt("Issued by", 44, 710, 10, normal, muted);
  txt("Signed for acceptance", 310, 710, 10, normal, muted);
  txt(by, 44, 732, 11, bold);
  txt(accepted, 310, 732, 11, bold);
  hr(776);
  txt(
    "Payment Ready   /   Fictional documents and signatures for demonstration only.   /   1 of 1",
    44,
    799,
    10,
    normal,
    muted,
  );
  await writeFile("public/demo/" + file, await pdf.save());
}
