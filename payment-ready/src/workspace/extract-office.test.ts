// @vitest-environment jsdom
import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { extractEvidence } from "./extract";

function office(name: string, xml: Record<string, string>) {
  const zip = zipSync(
    Object.fromEntries(
      Object.entries(xml).map(([path, text]) => [path, strToU8(text)]),
    ),
  );
  const file = new File([zip], name);
  // jsdom's File lacks Blob.arrayBuffer().
  return extractEvidence(
    Object.assign(file, { arrayBuffer: async () => zip.buffer }),
  );
}

describe("Office document reading", () => {
  it.each([false, true])(
    "reads date-formatted expiry cells with the 1904 calendar set to %s",
    async (use1904) => {
      const origin = use1904 ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, 30);
      const serial = (Date.UTC(2027, 8, 24) - origin) / 86_400_000;
      const result = await office("certificate.xlsx", {
        "xl/workbook.xml": `<workbook><workbookPr date1904="${use1904}"/></workbook>`,
        "xl/styles.xml":
          '<styleSheet><cellXfs><xf numFmtId="0"/><xf numFmtId="14"/></cellXfs></styleSheet>',
        "xl/worksheets/sheet1.xml": `<worksheet><sheetData>
        <row><c t="inlineStr"><is><t>Expiry date</t></is></c><c t="inlineStr"><is><t>Amount</t></is></c></row>
        <row><c s="1"><v>${serial}</v></c><c><v>46000</v></c></row>
      </sheetData></worksheet>`,
      });
      expect(result).toMatchObject({ expiry: "2027-09-24", amount: 4600000 });
    },
  );

  it("resolves shared strings, inline text and sparse columns without running formulas", async () => {
    const result = await office("example.xlsx", {
      "xl/sharedStrings.xml":
        "<sst><si><t>Project ref</t></si><si><t>EV-4</t></si></sst>",
      "xl/worksheets/sheet2.xml": `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
        <sheetData>
          <row r="2">
            <c r="A2" t="s"><v>0</v></c>
            <c r="C2" t="inlineStr"><is><t>Amount</t></is></c>
            <c r="D2" t="inlineStr"><is><t>Type</t></is></c>
          </row>
          <row r="3">
            <c r="A3" t="s"><v>1</v></c>
            <c r="B3"><v>5000</v></c>
            <c r="C3"><f>SUM(100,300)</f><v>400</v></c>
            <c r="D3" t="inlineStr"><is><t>Timesheet</t></is></c>
          </row>
        </sheetData>
      </worksheet>`,
    });
    expect(result).toMatchObject({
      type: "Timesheet",
      amount: 40000,
      reference: "EV-4",
      source: "Sheet 2, row 3",
    });
    expect(result.amounts).toEqual([40000]);
    expect(result.note).toContain("saved spreadsheet values");
  });

  it("reads runs in Word paragraph order", async () => {
    const result = await office("subcontract.docx", {
      "word/document.xml": `<w:document xmlns:w="urn:test"><w:body>
        <w:p><w:r><w:t>Subcontract</w:t></w:r></w:p>
        <w:p><w:r><w:t>Contract sum £</w:t></w:r><w:r><w:t>19,800.55</w:t></w:r></w:p>
      </w:body></w:document>`,
      "word/comments.xml": "<p>Amount due £54</p>",
    });
    expect(result).toMatchObject({
      type: "Contract",
      amount: 1980055,
      amounts: [1980055],
    });
    expect(result.source).toContain("Paragraph 2");
  });

  it("falls back to manual entry for a DTD or oversized XML part", async () => {
    for (const unsafe of ["<!DOCTYPE root><root/>", "x".repeat(5_000_001)]) {
      const result = await office("file.docx", { "word/document.xml": unsafe });
      expect(result.confidence).toBe("low");
      expect(result.note).toContain("Could not read");
    }
  });
});
