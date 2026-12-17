import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { unzipSync } from "fflate";
import { PDFDocument } from "pdf-lib";
import { exampleProject, nextApplication, recordFeedback } from "./application";
import { checkPack } from "./checks";
import { savePack, getFile, listPacks, deletePack } from "./storage";
import { buildZip } from "./export";

describe("Payment pack lifecycle", () => {
  it("extracts two originals, saves and reloads them, requires review, bundles the originals and learns from a correction", async () => {
    const { pack, files } = await exampleProject();
    expect(pack.documents.map((d) => d.amountPence)).toEqual([
      10000000, 8000000,
    ]);
    expect(pack.documents.map((d) => d.reference)).toEqual(["WH-04", "WH-04"]);
    const created = await savePack(pack, "Created", files);
    const original = (id: string) => getFile(created.id, id);
    expect(checkPack(created).ready).toBe(false);
    const verified = await savePack(
      {
        ...created,
        documents: created.documents.map((d) => ({ ...d, verified: true })),
      },
      "Confirmed files",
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
    expect(Object.keys(zip)).toHaveLength(3);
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
    expect(next.requirements[2].label).toBe("Photo of first fix");
    expect(next.documents).toHaveLength(0);
    expect(next.previousPence).toBe(0);
    await deletePack(approved);
    expect(await original(approved.documents[0].id)).toBeUndefined();
  });
});
