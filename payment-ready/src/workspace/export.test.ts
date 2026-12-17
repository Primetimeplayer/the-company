import { unzipSync } from "fflate";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { describe, expect, it } from "vitest";
import { sampleProject } from "@/fixtures/sample-project";
import { checkPack } from "./checks";
import { buildPdf, buildZip } from "./export";
import type { Pack } from "./types";

const approved: Pack = {
  id: "p1",
  revision: 3,
  name: "Riverside Apartments",
  reference: "RSA-04",
  company: "Brightline Electrical Ltd",
  client: "Northgate Build Ltd",
  number: 4,
  periodEnd: "2026-01-21",
  submissionDate: "2026-01-25",
  terms: sampleProject.subcontract.paymentTerms,
  contractPence: 10_000_000,
  workPence: 8_500_000,
  retentionPercent: 5,
  previousPence: 6_000_000,
  variations: [
    {
      id: "v1",
      label: "Additional lighting",
      amountPence: 1_000_000,
      approved: true,
      signed: true,
    },
  ],
  requirements: [
    { id: "r1", type: "Photo", label: "Site photos", needsExpiry: false },
  ],
  documents: ["../../site photo.jpg", "C:\\private\\site photo.jpg"].map(
    (name, i) => ({
      id: String(i),
      name,
      type: "Photo",
      verified: true,
      size: 3,
      mime: "image/jpeg",
      requirementId: "r1",
    }),
  ),
  feedback: [],
  history: [],
  approvedBy: "Jo Smith",
  approvedAt: "2026-01-24T11:24:09Z",
};

async function readPages(data: Uint8Array) {
  const pdf = await getDocument({ data, useSystemFonts: true }).promise;
  const pages = [];
  try {
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      pages.push(
        content.items
          .map((item) => ("str" in item ? item.str : ""))
          .join(" ")
          .replace(/\s+/g, " "),
      );
    }
    return pages;
  } finally {
    await pdf.destroy();
  }
}

describe("payment pack exports", () => {
  it("indexes duplicate file names safely and bundles originals byte for byte with the approved application", async () => {
    const bytes = await buildZip(
      approved,
      checkPack(approved),
      async (id) => new Blob([new Uint8Array([0, +id, 255])]),
    );
    const files = unzipSync(bytes);
    expect(Object.keys(files)).toEqual([
      "payment-application.pdf",
      "evidence/01-site-photo.jpg",
      "evidence/02-site-photo.jpg",
    ]);
    expect(files["evidence/01-site-photo.jpg"]).toEqual(
      new Uint8Array([0, 0, 255]),
    );
    expect(files["evidence/02-site-photo.jpg"]).toEqual(
      new Uint8Array([0, 1, 255]),
    );
    const pages = await readPages(files["payment-application.pdf"]);
    for (const value of [
      approved.name,
      approved.reference,
      approved.company,
      approved.client,
      "£110,000.00",
      "£95,000.00",
      "-£4,750.00",
      "-£60,000.00",
      "£30,250.00",
      "01/02/2026",
      "01/03/2026",
      "Jo Smith",
      "24 Jan 2026",
      "does not guarantee payment or legal compliance",
    ])
      expect(pages[0]).toContain(value);
    expect(
      pages.every((page) => page.includes("APPROVED FOR SUBMISSION")),
    ).toBe(true);
    for (const value of [
      "Supporting document index",
      "01-site-photo.jpg",
      "02-site-photo.jpg",
      "Submission checklist",
    ]) {
      expect(pages.slice(1).join(" ")).toContain(value);
    }
  });

  it("marks every page as draft and lists unresolved checks when approval is outstanding", async () => {
    const pack = {
      ...approved,
      documents: [],
      claimedPence: 2_500_000,
      approvedAt: undefined,
      approvedBy: undefined,
    };
    const pages = await readPages(await buildPdf(pack, checkPack(pack)));
    expect(pages.every((page) => page.includes("DRAFT"))).toBe(true);
    expect(pages[0]).toContain("£25,000.00");
    expect(pages[0]).toContain("£30,250.00");
    expect(pages.join(" ")).toContain("Site photos");
    expect(pages.join(" ")).toContain("Missing");
    expect(pages.join(" ")).toContain("Failed");
  });

  it("refuses an unapproved, blocked or incomplete archive", async () => {
    const ready = checkPack(approved);
    const absent = async () => undefined;
    await expect(
      buildZip({ ...approved, approvedBy: undefined }, ready, absent),
    ).rejects.toThrow(/approve/);
    await expect(
      buildZip(approved, { ...ready, ready: false }, absent),
    ).rejects.toThrow(/approve/);
    await expect(buildZip(approved, ready, absent)).rejects.toThrow(/reattach/);
    await expect(
      buildZip(approved, ready, async () => new Blob(["short"])),
    ).rejects.toThrow(/reattach/);
  });

  it("continues long document lists across sheets without dropping the final file or checklist", async () => {
    const documents = Array.from({ length: 44 }, (_, i) => ({
      ...approved.documents[0],
      id: String(i),
      name: `façade 📷 ${i + 1}.jpg`,
    }));
    const pack = { ...approved, documents };
    const pages = await readPages(await buildPdf(pack, checkPack(pack)));
    expect(pages.length).toBeGreaterThan(3);
    expect(
      pages.filter((page) => page.includes("Supporting document index")).length,
    ).toBeGreaterThan(1);
    expect(pages.join(" ")).toContain("44-facade-44.jpg");
    expect(pages.at(-1)).toContain("Before sending");
  });

  it("can print an invalid expiry and an exceptionally long reference for correction", async () => {
    const pack = {
      ...approved,
      documents: [
        {
          ...approved.documents[0],
          reference: "A".repeat(2200) + " END-REF",
          expiry: "2026-02-31",
        },
      ],
    };
    const pages = await readPages(await buildPdf(pack, checkPack(pack)));
    expect(pages.every((page) => page.includes("DRAFT"))).toBe(true);
    expect(pages.join(" ")).toContain("END-REF");
    expect(pages.join(" ")).toContain("Check date");
    expect(pages.at(-1)).toContain("Before sending");
  });
});
