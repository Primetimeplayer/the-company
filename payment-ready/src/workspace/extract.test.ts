import { PDFDocument } from "pdf-lib";
import { describe, expect, it, vi } from "vitest";
import { extractEvidence } from "./extract";

function read(text: string, name = "evidence.txt") {
  return extractEvidence(new File([text], name));
}

describe("browser evidence suggestions", () => {
  it("uses the net amount due, keeps pence exact and cites the matching lines", async () => {
    const result = await read(
      [
        "VAT invoice INV-003",
        "Invoice Ref: IR-88",
        "Project ref: RSA-B-01",
        "Subtotal £3,995.50",
        "Less retention £305.40",
        "Net due GBP 3,690.10",
      ].join("\r\n"),
    );
    expect(result).toMatchObject({
      type: "Invoice",
      reference: "RSA-B-01",
      amount: 369010,
      confidence: "high",
    });
    expect(result.amounts).toEqual(
      expect.arrayContaining([399550, 30540, 369010]),
    );
    expect(result.source).toContain("Line 6");
    expect(result.excerpt).toContain("3,690.10");
    expect(result.excerpt).toContain("RSA-B-01");
  });

  it("distinguishes a valuation's gross from its net due", async () => {
    const result = await read(
      "Payment application\nCumulative gross £42,001.21\nAmount due £2,530.40",
    );
    expect(result).toMatchObject({ type: "Valuation", amount: 4200121 });
  });

  it("uses the original contract sum, preserving negative variations", async () => {
    const result = await read(
      "Subcontract\nOriginal contract sum £9,999\nVariation (£50.40)\nRevised contract sum £9,948.60",
    );
    expect(result).toMatchObject({ type: "Contract", amount: 999900 });
    expect(result.amounts).toEqual(expect.arrayContaining([-5040, 994860]));
  });

  it("extracts a quoted CSV field without mistaking another column for the amount", async () => {
    const result = await read(
      '\uFEFFType,Project Reference,Description,Amount (GBP)\r\nVariation,EV-6,"Fixings, ""south""","1,250.9"',
      "items.csv",
    );
    expect(result).toMatchObject({
      type: "Variation",
      reference: "EV-6",
      amount: 125090,
      source: "Row 2",
    });
    expect(result.excerpt).toContain('Fixings, "south"');
  });

  it("leaves conflicting figures and project references open for review", async () => {
    const result = await read(
      "Project Ref,Amount\nAB-1,12.50\nCD-3,11.50",
      "claims.csv",
    );
    expect(result).toMatchObject({ amounts: [1250, 1150], confidence: "low" });
    expect(result.amount).toBeUndefined();
    expect(result.reference).toBeUndefined();
    expect(result.note).toContain("Multiple amounts");
  });

  it("uses a stated CSV total without summing or double-counting detail rows", async () => {
    const result = await read(
      "Description,Amount GBP\nLabour,10.00\nAdjustment,-2.80\nTotal,7.20",
      "valuation.csv",
    );
    expect(result).toMatchObject({ type: "Valuation", amount: 720 });
    expect(result.amounts).toEqual(expect.arrayContaining([1000, -280, 720]));
  });

  it.each([
    ["Expires on 08/09/2027", "2027-09-08"],
    ["Expiry date: 29th February 2028", "2028-02-29"],
    ["Valid until 2027-12-01", "2027-12-01"],
    ["Valid to 31.12.2028", "2028-12-31"],
    ["Date of expiry 31/02/2027", undefined],
    ["Invoice due date: 31/03/2027", undefined],
  ])(
    "reads only valid, identified expiry dates from %s",
    async (label, expiry) => {
      const result = await read("Insurance certificate\n" + label);
      expect(result.type).toBe("Certificate");
      expect(result.expiry).toBe(expiry);
      expect(result.amounts).toEqual([]);
    },
  );

  it.each([
    "$450",
    "€500",
    "500 USD",
    "£1,23.00",
    "£1.005",
    "£9007199254740991",
    "5%",
    "25/10/2028",
  ])("does not infer an amount from %s", async (value) => {
    const result = await read("Total " + value);
    expect(result.amounts).toEqual([]);
  });

  it("does not mistake an invoice number or field title for a project code", async () => {
    const result = await read(
      "INVOICE 2026\nInvoice ref: IV-33\nProject reference\nRetention: 5%",
    );
    expect(result.reference).toBeUndefined();
    expect(result.amounts).toEqual([]);
  });

  it("provides an editable filename hint for unreadable files", async () => {
    const result = await read("corrupt", "delivery-note-9.xlsx");
    expect(result).toMatchObject({
      type: "Delivery note",
      source: "File name",
      confidence: "low",
    });
    expect(result.note).toContain("original");
    expect(result.amount).toBeUndefined();
  });

  it("reads a real PDF with page attribution and no upload", async () => {
    const doc = await PDFDocument.create();
    doc.addPage().drawText("Invoice");
    const page = doc.addPage();
    page.drawText("Amount due: £2,510.05", { x: 30, y: 200 });
    page.drawText("Project reference: EW/447", { x: 30, y: 150 });
    const data = Uint8Array.from(await doc.save());
    const fetch = vi
      .spyOn(globalThis, "fetch")
      .mockRejectedValue(new Error("No network"));
    try {
      const result = await extractEvidence(
        new File([data], "test.pdf", { type: "application/pdf" }),
      );
      expect(result).toMatchObject({
        type: "Invoice",
        reference: "EW/447",
        amount: 251005,
      });
      expect(result.source).toContain("Page 2");
      expect(fetch).not.toHaveBeenCalled();
    } finally {
      fetch.mockRestore();
    }
  });
});
