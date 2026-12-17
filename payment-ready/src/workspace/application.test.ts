import "fake-indexeddb/auto";
import { readFile } from "node:fs/promises";
import { deliveryFile } from "./application";
import { extractEvidence } from "./extract";
import { describe, expect, it } from "vitest";
import { unzipSync } from "fflate";
import { PDFDocument } from "pdf-lib";
import { exampleProject, nextApplication, recordFeedback } from "./application";
import { checkPack } from "./checks";
import { savePack, getFile, listPacks, deletePack } from "./storage";
import { buildZip } from "./export";

describe("Payment pack lifecycle", () => {
  it("flags only the delivery note, checks the receipt and exports all four PDFs", async () => {
    const read = async (name: string) =>
      new Blob([new Uint8Array(await readFile("public/demo/" + name))], {
        type: "application/pdf",
      });
    const { pack, files } = await exampleProject(read);
    const before = checkPack(pack);
    expect(before.passed).toBe(7);
    expect(
      before.checks.filter((row) => row.status !== "pass").map((row) => row.id),
    ).toEqual(["requirement:delivery"]);
    expect(before.grossPence).toBe(8000000);
    expect(before.retentionPence).toBe(400000);
    const note = new File([await read(deliveryFile)], deliveryFile, {
      type: "application/pdf",
    });
    const fields = await extractEvidence(note);
    expect(fields.type).toBe("Delivery note");
    expect(fields.reference).toBe(pack.reference);
    const created = await savePack({ ...pack, revision: 0 }, "Created", files);
    const original = (id: string) => getFile(created.id, id);
    expect(checkPack(created).ready).toBe(false);
    const verified = await savePack(
      {
        ...created,
        documents: [
          ...created.documents,
          {
            id: "note",
            name: note.name,
            type: "Delivery note",
            mime: note.type,
            size: note.size,
            reference: fields.reference,
            verified: true,
            requirementId: "delivery",
          },
        ],
      },
      "Confirmed files",
      { note },
    );
    const report = checkPack(verified);
    expect(report.ready).toBe(true);
    expect(report.duePence).toBe(2100000);
    await expect(buildZip(verified, report, original)).rejects.toThrow();
    await savePack(
      {
        ...verified,
        approvedBy: "Example reviewer",
        approvedAt: new Date().toISOString(),
      },
      "Approved",
    );
    const [approved] = await listPacks();
    const zip = unzipSync(
      await buildZip(approved, checkPack(approved), original),
    );
    expect(
      (await PDFDocument.load(zip["payment-application.pdf"])).getPageCount(),
    ).toBeGreaterThanOrEqual(2);
    expect(Object.keys(zip)).toHaveLength(5);
    const corrected = recordFeedback(approved, "Missing photo", undefined, {
      id: "new",
      label: "Photo of first fix",
      type: "Photo",
      needsExpiry: false,
    });
    expect(corrected.approvedAt).toBeUndefined();
    expect(checkPack(corrected).ready).toBe(false);
    const next = nextApplication(corrected);
    expect(next.number).toBe(5);
    expect(next.requirements[4].label).toBe("Photo of first fix");
    expect(next.documents).toHaveLength(0);
    expect(next.previousPence).toBe(0);
    await deletePack(approved);
    expect(await original(approved.documents[0].id)).toBeUndefined();
  });
});
