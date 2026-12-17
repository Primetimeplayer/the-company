import { IDBFactory } from "fake-indexeddb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sampleProject } from "@/fixtures/sample-project";
import {
  demoSnapshot,
  deletePack,
  getFile,
  listPacks,
  savePack,
} from "./storage";
import type { Evidence, Pack } from "./types";

const draft: Pack = {
  id: "p1",
  revision: 0,
  name: "Electrical fit-out",
  reference: "EF-1",
  client: "Northgate",
  company: "Brightline",
  number: 1,
  periodEnd: "2026-01-20",
  submissionDate: "2026-01-25",
  terms: sampleProject.subcontract.paymentTerms,
  contractPence: 100_000,
  workPence: 50_000,
  retentionPercent: 5,
  previousPence: 0,
  variations: [],
  requirements: [],
  documents: [],
  feedback: [],
  history: [],
};
const file = new Blob(["One"], { type: "text/plain" });
const evidence: Evidence = {
  id: "doc",
  name: "contract.txt",
  type: "Contract",
  verified: false,
  size: file.size,
  mime: file.type,
};
const withEvidence = { ...draft, documents: [evidence] };

describe("browser workspace", () => {
  beforeEach(() => {
    vi.stubGlobal("indexedDB", new IDBFactory());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("restores only the pristine demo, independently of personal packs", async () => {
    const create = vi.fn(async () => ({
      pack: { ...draft, id: "demo" },
      files: { doc: file },
    }));
    const first = await demoSnapshot(create);
    first.pack.name = "Temporary edit";
    const original = await demoSnapshot(create);
    expect(original.pack.name).toBe(draft.name);
    expect(await original.files.doc.text()).toBe("One");
    expect(create).toHaveBeenCalledTimes(1);
    expect(await listPacks()).toEqual([]);
  });

  it("still opens the demo without browser storage", async () => {
    vi.stubGlobal("indexedDB", undefined);
    const starter = { pack: draft, files: {} };
    expect(await demoSnapshot(async () => starter)).toEqual(starter);
  });

  it("persists packs in last-edited order with dated history from committed changes", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const first = "2026-01-01T10:00:00.000Z";
    const last = "2026-01-02T10:00:00.000Z";
    vi.setSystemTime(new Date(first));
    const created = await savePack(draft, "Created");
    const other = await savePack({ ...draft, id: "p2" }, "Created");
    vi.setSystemTime(new Date(last));
    const edited = await savePack(
      { ...created, name: "Updated", history: [] },
      "Renamed",
    );
    expect(edited.revision).toBe(2);
    expect(edited.history).toEqual([
      { date: last, action: "Renamed" },
      { date: first, action: "Created" },
    ]);
    expect(await listPacks()).toEqual([edited, other]);
    expect(draft.revision).toBe(0);
  });

  it("preserves files across edits and isolates matching document IDs between packs", async () => {
    const a = await savePack(withEvidence, "Uploaded", { doc: file });
    const b = await savePack({ ...withEvidence, id: "p2" }, "Uploaded", {
      doc: new Blob(["Two"]),
    });
    const changed = await savePack({ ...a, name: "Updated" }, "Renamed");
    expect(await (await getFile(a.id, evidence.id))?.text()).toBe("One");
    await savePack({ ...changed, documents: [] }, "Removed document");
    expect(await getFile(a.id, evidence.id)).toBeUndefined();
    expect(await (await getFile(b.id, evidence.id))?.text()).toBe("Two");

    // The stored version is authoritative, even if the caller has unsaved edits.
    await deletePack({ ...b, documents: [] });
    expect(await getFile(b.id, evidence.id)).toBeUndefined();
    expect((await listPacks()).map((p) => p.id)).toEqual([a.id]);
  });

  it("rolls back queued file writes if a subsequent attachment is missing", async () => {
    const saved = await savePack(draft, "Created");
    const documents = [evidence, { ...evidence, id: "missing" }];
    await expect(
      savePack({ ...saved, documents }, "Attached", { doc: file }),
    ).rejects.toThrow(/attach/);
    expect(await listPacks()).toEqual([saved]);
    expect(await getFile(saved.id, evidence.id)).toBeUndefined();
  });

  it("rejects orphan files, duplicate documents and mismatched byte counts", async () => {
    const documents = [evidence, evidence];
    await expect(savePack(draft, "Upload", { doc: file })).rejects.toThrow(
      /belong/,
    );
    await expect(
      savePack({ ...draft, documents }, "Upload", { doc: file }),
    ).rejects.toThrow(/unique/);
    await expect(
      savePack(withEvidence, "Upload", { doc: new Blob() }),
    ).rejects.toThrow(/attach/);
    expect(await listPacks()).toEqual([]);
    expect(await getFile(draft.id, evidence.id)).toBeUndefined();
  });

  it("commits just one of two simultaneous saves from the same revision", async () => {
    const current = await savePack(draft, "Created");
    const writes = await Promise.allSettled([
      savePack({ ...current, name: "Tab 1" }, "Renamed"),
      savePack({ ...current, name: "Tab 2" }, "Renamed"),
    ]);
    expect(writes.filter((write) => write.status === "fulfilled")).toHaveLength(
      1,
    );
    expect((await listPacks())[0].revision).toBe(2);
    await expect(deletePack(current)).rejects.toThrow(/another tab/);
    await expect(savePack(draft, "Duplicate")).rejects.toThrow(/another tab/);
  });

  it("never resurrects a pack that another tab deleted", async () => {
    const saved = await savePack(withEvidence, "Uploaded", { doc: file });
    await deletePack(saved);
    await expect(savePack(saved, "Stale edit", { doc: file })).rejects.toThrow(
      /another tab/,
    );
    await expect(deletePack(saved)).rejects.toThrow(/another tab/);
    expect(await listPacks()).toEqual([]);
    expect(await getFile(saved.id, evidence.id)).toBeUndefined();
  });

  it("reports when browser storage is unavailable", async () => {
    vi.stubGlobal("indexedDB", undefined);
    await expect(listPacks()).rejects.toThrow(/site storage/);
  });
});
