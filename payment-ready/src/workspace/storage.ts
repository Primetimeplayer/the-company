import type { Pack } from "./types";

// Keep originals separate so opening the project list never loads their contents.
function openDatabase(name = "payment-ready"): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(
        new Error("Enable site storage in your browser to use this workspace."),
      );
      return;
    }

    const request = indexedDB.open(name, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore("packs", { keyPath: "id" });
      request.result.createObjectStore("files"); // [pack ID, document ID]
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(
        new Error(
          "Could not open this workspace. Check your browser’s site storage settings.",
        ),
      );
  });
}

// Read the current revision and queue all changes in the same live transaction.
// Resolve on commit, since a successful request can still be rolled back.
async function transact<T, R>(
  mode: IDBTransactionMode,
  read: (packs: IDBObjectStore, files: IDBObjectStore) => IDBRequest<T>,
  apply: (value: T, packs: IDBObjectStore, files: IDBObjectStore) => R,
  database?: string,
): Promise<R> {
  const db = await openDatabase(database);
  try {
    return await new Promise<R>((resolve, reject) => {
      const tx = db.transaction(["packs", "files"], mode);
      const packs = tx.objectStore("packs");
      const files = tx.objectStore("files");
      tx.onabort = () => {
        const message =
          tx.error?.name === "QuotaExceededError"
            ? "This browser is out of space. Free up storage or choose smaller files."
            : "Could not access this workspace. No changes were saved.";
        reject(new Error(message));
      };
      const request = read(packs, files);
      request.onsuccess = () => {
        try {
          const result = apply(request.result, packs, files);
          tx.oncomplete = () => resolve(result);
        } catch (error) {
          tx.abort();
          reject(error);
        }
      };
    });
  } finally {
    db.close();
  }
}

export function listPacks(): Promise<Pack[]> {
  return transact(
    "readonly",
    (packs) => packs.getAll(),
    (rows: Pack[]) =>
      rows.sort((a, b) => b.history[0].date.localeCompare(a.history[0].date)),
  );
}

export function getFile(
  packId: string,
  documentId: string,
): Promise<Blob | undefined> {
  return transact(
    "readonly",
    (_, files) => files.get([packId, documentId]),
    (blob) => blob,
  );
}

function checkRevision(pack: Pack, current: Pack | undefined) {
  if ((current?.revision ?? 0) !== pack.revision) {
    throw new Error(
      "This pack changed or was deleted in another tab. Reload the workspace to see the latest version.",
    );
  }
}

export function savePack(
  pack: Pack,
  action: string,
  files: Record<string, Blob> = {},
): Promise<Pack> {
  return transact(
    "readwrite",
    (packs) => packs.get(pack.id),
    (current: Pack | undefined, packs, originals) => {
      checkRevision(pack, current);
      const previous = new Map(current?.documents.map((doc) => [doc.id, doc]));
      const uploads = new Map(Object.entries(files));
      const retained = new Set<string>();
      for (const doc of pack.documents) {
        if (!doc.id || retained.has(doc.id))
          throw new Error("Each document must have a unique ID.");
        retained.add(doc.id);
        const file = uploads.get(doc.id);
        if ((file ?? previous.get(doc.id))?.size !== doc.size) {
          throw new Error(`Please attach the original file for ${doc.name}.`);
        }
        if (file) {
          originals.put(file, [pack.id, doc.id]);
          uploads.delete(doc.id);
        }
      }
      if (uploads.size)
        throw new Error(
          "Each uploaded file must belong to a document in this pack.",
        );
      for (const id of previous.keys()) {
        if (!retained.has(id)) originals.delete([pack.id, id]);
      }

      const saved: Pack = {
        ...pack,
        revision: pack.revision + 1,
        history: [
          { date: new Date().toISOString(), action },
          ...(current?.history ?? []),
        ],
      };
      packs.put(saved);
      return saved;
    },
  );
}

export function deletePack(pack: Pack): Promise<void> {
  return transact(
    "readwrite",
    (packs) => packs.get(pack.id),
    (current: Pack | undefined, packs, files) => {
      checkRevision(pack, current);
      if (!current) throw new Error("This pack has not been saved.");
      for (const doc of current.documents) files.delete([pack.id, doc.id]);
      packs.delete(pack.id);
    },
  );
}

// Cache only the pristine fictional starter. Temporary edits and user uploads
// never enter this database. Changing the fixture version refreshes the cache.
type Demo = { pack: Pack; files: Record<string, Blob> };
export async function demoSnapshot(create: () => Promise<Demo>): Promise<Demo> {
  const name = "payment-ready-demo";
  const key = "westfield-v1";
  const cached = await transact(
    "readonly",
    (_, files) => files.get(key),
    (value: Demo | undefined) => value,
    name,
  ).catch(() => undefined);
  if (cached) return cached;
  const demo = await create();
  // Browsers with site storage disabled can still run the in-memory demo.
  await transact(
    "readwrite",
    (_, files) => files.put(demo, key),
    () => undefined,
    name,
  ).catch(() => undefined);
  return demo;
}
