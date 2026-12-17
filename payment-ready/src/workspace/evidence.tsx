"use client";

import { useEffect, useId, useRef, useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  CloudUpload,
  Download,
  ExternalLink,
  FileImage,
  FileSpreadsheet,
  FileText,
  LoaderCircle,
  Trash2,
} from "lucide-react";
import { readDemoFile, deliveryFile } from "./application";
import { formatGBP } from "@/domain/money";
import { formatDate } from "@/lib/dates";
import { extractEvidence } from "./extract";
import {
  documentTypes,
  type DocumentType,
  type Evidence,
  type Pack,
  type Requirement,
} from "./types";
import styles from "./evidence.module.css";

interface Props {
  pack: Pack;
  busy: boolean;
  initialDocumentId?: string;
  onSave: (
    pack: Pack,
    action: string,
    files?: Record<string, Blob>,
  ) => Promise<void>;
  onProcessing?: (processing: boolean) => void;
  getFile: (documentId: string) => Promise<Blob | undefined>;
}

const MB = 1024 * 1024;
const fileLimit = 12 * MB;
const packLimit = 50 * MB;
const amountLabels: Partial<Record<DocumentType, string>> = {
  Contract: "Contract value",
  Valuation: "Cumulative gross",
  Invoice: "Net due",
};

// Serve only inert formats to a preview tab. Office originals are download-only.
const previews: Record<string, string> = {
  pdf: "application/pdf",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  txt: "text/plain",
  csv: "text/plain",
};
const extensions = [...Object.keys(previews), "docx", "xlsx"];
const extension = (name: string) =>
  /\.([a-z0-9]+)$/i.exec(name)?.[1].toLowerCase() ?? "";

function fileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < MB) return `${Math.ceil(bytes / 1024)} KB`;
  return `${(bytes / MB).toFixed(1)} MB`;
}

function uniqueRequirement(rules: Requirement[], type: DocumentType) {
  const matches = rules.filter((rule) => rule.type === type);
  return matches.length === 1 ? matches[0].id : "";
}

async function prepareFile(
  file: File,
  rules: Requirement[],
): Promise<Evidence> {
  const extraction = await extractEvidence(file).catch(() => undefined);
  const type = extraction?.type ?? "Other";
  return {
    id: crypto.randomUUID(),
    name: file.name,
    size: file.size,
    mime: file.type,
    verified: false,
    type,
    requirementId: uniqueRequirement(rules, type) || undefined,
    amountPence: extraction?.amount,
    expiry: extraction?.expiry,
    reference: extraction?.reference,
    extraction,
  };
}

function message(error: unknown) {
  return error instanceof Error
    ? error.message
    : "Could not save your changes. Please try again.";
}

function withDocuments(pack: Pack, documents: Evidence[]): Pack {
  return { ...pack, documents, approvedAt: undefined, approvedBy: undefined };
}

export function EvidencePanel({
  pack,
  busy,
  initialDocumentId,
  onSave,
  onProcessing,
  getFile,
}: Props) {
  const input = useRef<HTMLInputElement>(null);
  const ownFiles = pack.id === "demo" && initialDocumentId === "upload";
  const [dragging, setDragging] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [loadingNote, setLoadingNote] = useState(false);
  const [status, setStatus] = useState("");
  const [errors, setErrors] = useState<string[]>([]);
  const [openId, setOpenId] = useState<string | undefined>(
    () =>
      pack.documents.find((doc) => doc.id === initialDocumentId)?.id ??
      pack.documents.find((doc) => !doc.verified)?.id ??
      pack.documents[0]?.id,
  );
  const used = pack.documents.reduce((total, doc) => total + doc.size, 0);
  const locked = busy || processing || loadingNote;
  const hint = useId();

  async function attach(files: File[]) {
    if (locked || !files.length) return;
    let size = used;
    const issues: string[] = [];
    const accepted = files.filter((file) => {
      if (!extensions.includes(extension(file.name)))
        issues.push(`${file.name} has an unsupported file type.`);
      else if (!file.size)
        issues.push(`${file.name} is empty. Choose a file with content.`);
      else if (file.size > fileLimit)
        issues.push(`${file.name} exceeds the 12 MB file limit.`);
      else if (size + file.size > packLimit)
        issues.push(`${file.name} would exceed the 50 MB project limit.`);
      else {
        size += file.size;
        return true;
      }
      return false;
    });
    setStatus("");
    setErrors(issues);
    if (!accepted.length) return;

    setProcessing(true);
    onProcessing?.(true);
    try {
      const additions: Evidence[] = [];
      const originals: Record<string, Blob> = {};
      // Process one at a time to keep OCR memory bounded, then save the batch atomically.
      for (const file of accepted) {
        setStatus(
          `Reading ${additions.length + 1} of ${accepted.length} · ${file.name}`,
        );
        const doc = await prepareFile(file, pack.requirements);
        additions.push(doc);
        originals[doc.id] = file;
      }
      setStatus("Saving files…");
      const action = `Attached ${additions.map((doc) => doc.name).join(", ")}`;
      await onSave(
        withDocuments(pack, [...additions, ...pack.documents]),
        action,
        originals,
      );
      setOpenId(additions[0].id);
      setStatus(
        `${additions.length} ${additions.length === 1 ? "file" : "files"} attached. Check the details below.`,
      );
    } catch (error) {
      setStatus("");
      setErrors([...issues, message(error)]);
    } finally {
      setProcessing(false);
      onProcessing?.(false);
    }
  }

  return (
    <div className={styles.panel}>
      {pack.id === "demo" &&
        !ownFiles &&
        !pack.documents.some((d) => d.type === "Delivery note") && (
          <section className="demo-help">
            <div>
              <h2>Signed delivery note missing</h2>
              <p>
                Use the sample receipt for 12 emergency lights. Check the file,
                tick the confirmation and save its details.
              </p>
            </div>
            <button
              type="button"
              className="ws-btn"
              disabled={locked}
              onClick={async () => {
                try {
                  setLoadingNote(true);
                  const blob = await readDemoFile(deliveryFile);
                  await attach([
                    new File([blob], deliveryFile, { type: "application/pdf" }),
                  ]);
                } catch (e) {
                  setErrors([message(e)]);
                } finally {
                  setLoadingNote(false);
                }
              }}
            >
              Add sample delivery note
            </button>
          </section>
        )}

      <section
        className={`${styles.drop} ${dragging ? styles.dragging : ""}`}
        aria-label="Attach evidence"
        onDragOver={(event) => {
          event.preventDefault();
          if (!locked) setDragging(true);
        }}
        onDragLeave={(event) => {
          if (!(
            event.relatedTarget instanceof Node &&
            event.currentTarget.contains(event.relatedTarget)
          ))
            setDragging(false);
        }}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          void attach(Array.from(event.dataTransfer.files));
        }}
      >
        <span className={styles.uploadIcon}>
          {processing ? (
            <LoaderCircle aria-hidden className="motion-safe:animate-spin" />
          ) : (
            <CloudUpload aria-hidden />
          )}
        </span>
        <div>
          <h2>{ownFiles ? "Try your own files" : "Drop files here"}</h2>
          {ownFiles && (
            <p>
              Drop files here to test them with this demo. Only your browser
              reads them.{" "}
              <a className="underline" href="/app/#new">
                Start a blank project
              </a>{" "}
              to keep your work.
            </p>
          )}
          <p id={hint}>
            PDF, DOCX, XLSX, CSV, TXT, JPG, PNG or WebP
            <br />
            Up to 12 MB each · 50 MB per project
          </p>
        </div>
        <input
          ref={input}
          hidden
          type="file"
          aria-label="Evidence files"
          multiple
          accept={extensions.map((ext) => `.${ext}`).join(",")}
          disabled={locked}
          onChange={(event) => {
            const files = Array.from(event.currentTarget.files ?? []);
            event.currentTarget.value = "";
            void attach(files);
          }}
        />
        <button
          type="button"
          className="ws-btn"
          disabled={locked}
          id="browse-evidence"
          aria-describedby={hint}
          autoFocus={ownFiles}
          onClick={() => input.current?.click()}
        >
          Browse files
        </button>
      </section>
      <p className={styles.note}>
        {pack.id === "demo"
          ? "Demo changes last until you reset, refresh or leave this page."
          : "Files stay in this browser. Check suggested details against the originals, including signatures and approvals."}
        {pack.approvedAt && " Changing the evidence will clear approval."}
      </p>
      <div role="status" className={styles.status}>
        {status}
      </div>
      {errors.length > 0 && (
        <ul role="alert" className={styles.error}>
          {errors.map((error, index) => (
            <li key={index}>{error}</li>
          ))}
        </ul>
      )}
      {pack.documents.length > 0 && (
        <div className={styles.heading}>
          <h2>Attached files</h2>
          <span>
            {pack.documents.filter((doc) => doc.verified).length} of{" "}
            {pack.documents.length} verified · {fileSize(used)}
          </span>
        </div>
      )}
      {pack.documents.map((doc) => (
        <DocumentCard
          key={doc.id}
          doc={doc}
          pack={pack}
          initialDocumentId={
            pack.id === "demo" && !doc.verified ? openId : initialDocumentId
          }
          open={openId === doc.id}
          busy={locked}
          getFile={getFile}
          toggle={() => setOpenId(openId === doc.id ? undefined : doc.id)}
          onSave={async (nextPack, action) => {
            await onSave(nextPack, action);
            setStatus(action);
          }}
        />
      ))}
    </div>
  );
}

function FileLinks({
  doc,
  getFile,
}: {
  doc: Evidence;
  getFile: Props["getFile"];
}) {
  const format = previews[extension(doc.name)];
  const [url, setUrl] = useState<string | null>();
  useEffect(() => {
    let active = true;
    let objectURL: string | undefined;
    getFile(doc.id)
      .then((original) => {
        if (!active) return;
        if (!original) return setUrl(null);
        objectURL = URL.createObjectURL(
          original.slice(
            0,
            original.size,
            format || "application/octet-stream",
          ),
        );
        setUrl(objectURL);
      })
      .catch(() => {
        if (active) setUrl(null);
      });
    return () => {
      active = false;
      if (objectURL) URL.revokeObjectURL(objectURL);
    };
  }, [doc.id, format, getFile]);

  if (url === null)
    return (
      <span role="alert">Original unavailable. Attach the file again.</span>
    );
  if (!url) return <span>Opening file…</span>;
  return (
    <>
      {format && (
        <a href={url} target="_blank" rel="noopener noreferrer">
          <ExternalLink aria-hidden size={16} /> View file
        </a>
      )}
      <a href={url} download={doc.name}>
        <Download aria-hidden size={16} /> Download
      </a>
      {!format && <span>Download to view the original.</span>}
    </>
  );
}

// Preserve the typed amount until save. Convert the decimal digits directly to pence.
function parseAmount(value: string) {
  if (!value.trim()) return undefined;
  const amount = value.trim().replace(/^£\s*/, "");
  if (!/^-?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(amount)) return null;
  const [pounds, fraction = ""] = amount.replaceAll(",", "").split(".");
  const pence = Number(pounds + fraction.padEnd(2, "0"));
  return Number.isSafeInteger(pence) ? pence : null;
}

function draftFor(doc: Evidence, rules: Requirement[]) {
  const digits = Math.abs(doc.amountPence ?? 0)
    .toString()
    .padStart(3, "0");
  return {
    type: doc.type,
    verified: doc.verified,
    requirementId: doc.requirementId ?? uniqueRequirement(rules, doc.type),
    expiry: doc.expiry ?? "",
    reference: doc.reference ?? "",
    amount:
      doc.amountPence === undefined
        ? ""
        : `${doc.amountPence < 0 ? "-" : ""}${digits.slice(0, -2)}.${digits.slice(-2)}`,
  };
}

type CardProps = Props & { doc: Evidence; open: boolean; toggle: () => void };

function DocumentCard({
  doc,
  pack,
  busy,
  open,
  initialDocumentId,
  toggle,
  onSave,
  getFile,
}: CardProps) {
  const panelId = useId();
  const [draft, setDraft] = useState(() => draftFor(doc, pack.requirements));
  const [error, setError] = useState("");
  const [removing, setRemoving] = useState(false);
  const dirty =
    JSON.stringify(draft) !== JSON.stringify(draftFor(doc, pack.requirements));
  const rule = pack.requirements.find(
    (item) => item.id === draft.requirementId,
  );
  const amountPence = parseAmount(draft.amount);
  const amountLabel = amountLabels[draft.type] ?? "Amount";
  const ext = extension(doc.name);
  const Icon = previews[ext]?.startsWith("image/")
    ? FileImage
    : ["xlsx", "csv"].includes(ext)
      ? FileSpreadsheet
      : FileText;
  const extraction = doc.extraction;

  function edit(changes: Partial<typeof draft>) {
    setError("");
    setDraft({ ...draft, verified: false, ...changes });
  }

  async function save() {
    if (amountPence === null)
      return setError(
        "Enter a valid amount with up to two decimal places, such as 1250.50.",
      );
    if (draft.verified && rule?.needsExpiry && !draft.expiry)
      return setError("Enter the expiry date before verifying this document.");
    const updated: Evidence = {
      ...doc,
      type: draft.type,
      verified: draft.verified,
      amountPence,
      reference: draft.reference.trim() || undefined,
      expiry: draft.expiry || undefined,
      requirementId: draft.requirementId || undefined,
    };
    try {
      const documents = pack.documents.map((item) =>
        item.id === doc.id ? updated : item,
      );
      await onSave(
        withDocuments(pack, documents),
        `${updated.verified ? "Verified" : "Updated"} ${doc.name}`,
      );
      setDraft(draftFor(updated, pack.requirements));
      setError("");
    } catch (error) {
      setError(message(error));
    }
  }

  async function remove() {
    try {
      const documents = pack.documents.filter((item) => item.id !== doc.id);
      await onSave(withDocuments(pack, documents), `Removed ${doc.name}`);
    } catch (error) {
      setError(message(error));
    }
  }

  return (
    <article className={`ws-card ${styles.card}`}>
      <h3>
        <button
          className={styles.summary}
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          autoFocus={initialDocumentId === doc.id}
          onClick={toggle}
        >
          <span className={styles.icon}>
            <Icon aria-hidden size={21} />
          </span>
          <span className={styles.filename}>
            <strong title={doc.name}>{doc.name}</strong>
            <span>
              {doc.type} · {fileSize(doc.size)}
            </span>
          </span>
          <span
            className={`${styles.badge} ${doc.verified && !dirty ? styles.verified : ""}`}
          >
            {dirty ? (
              "Unsaved"
            ) : doc.verified ? (
              <>
                <CheckCircle2 size={14} aria-hidden /> Verified
              </>
            ) : (
              "To review"
            )}
          </span>
          <ChevronDown aria-hidden size={18} />
        </button>
      </h3>
      <div id={panelId} hidden={!open}>
        {open && (
          <form
            className={styles.body}
            onSubmit={(event) => {
              event.preventDefault();
              if (dirty && !busy) void save();
            }}
          >
            <div className={styles.actions}>
              <FileLinks doc={doc} getFile={getFile} />
              <button
                type="button"
                onClick={() => setRemoving(!removing)}
                disabled={busy}
              >
                <Trash2 aria-hidden size={16} /> Remove
              </button>
            </div>
            {removing && (
              <div className={styles.confirm}>
                <span>Remove this file and its details from the project?</span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setRemoving(false)}
                >
                  Keep file
                </button>
                <button type="button" disabled={busy} onClick={remove}>
                  Remove file
                </button>
              </div>
            )}
            {extraction ? (
              <div className={styles.source}>
                <p>
                  <strong>Suggestions</strong> · {extraction.source} ·{" "}
                  {extraction.confidence} confidence
                </p>
                {extraction.note && <p>{extraction.note}</p>}
                {(extraction.excerpt || extraction.amounts.length > 0) && (
                  <details>
                    <summary>View source text</summary>
                    {extraction.amounts.length > 0 && (
                      <p>
                        Amounts found ·{" "}
                        {extraction.amounts.map(formatGBP).join(", ")}
                      </p>
                    )}
                    {extraction.excerpt && (
                      <blockquote>{extraction.excerpt}</blockquote>
                    )}
                  </details>
                )}
              </div>
            ) : (
              <p className={styles.source}>
                {pack.id === "demo" &&
                ["hours", "variation", "contract"].includes(doc.id)
                  ? "This fictional PDF was reviewed before the demo. Open the file to check the details."
                  : "No text could be read. Enter the details from the original."}
              </p>
            )}
            <fieldset disabled={busy} className={styles.fields}>
              <legend className="sr-only">Details for {doc.name}</legend>
              <label className="ws-field">
                Document type
                <select
                  value={draft.type}
                  onChange={(event) => {
                    const type = event.target.value as DocumentType;
                    edit({
                      type,
                      requirementId: uniqueRequirement(pack.requirements, type),
                    });
                  }}
                >
                  {documentTypes.map((type) => (
                    <option key={type}>{type}</option>
                  ))}
                </select>
              </label>
              <label className="ws-field">
                Client requirement
                <select
                  value={draft.requirementId}
                  onChange={(event) => {
                    const requirementId = event.target.value;
                    const type =
                      pack.requirements.find(
                        (item) => item.id === requirementId,
                      )?.type ?? draft.type;
                    edit({ requirementId, type });
                  }}
                >
                  {!uniqueRequirement(pack.requirements, draft.type) && (
                    <option value="">Unlinked</option>
                  )}
                  {pack.requirements.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="ws-field">
                Project reference
                <input
                  value={draft.reference}
                  placeholder="If shown"
                  onChange={(event) => edit({ reference: event.target.value })}
                />
              </label>
              <label className="ws-field">
                {amountLabel} (£)
                <input
                  inputMode="decimal"
                  value={draft.amount}
                  placeholder="If shown"
                  onChange={(event) => edit({ amount: event.target.value })}
                />
              </label>
              <label className="ws-field">
                Expiry date{rule?.needsExpiry ? " (required)" : ""}
                <input
                  type="date"
                  max="9999-12-31"
                  value={draft.expiry}
                  onChange={(event) => edit({ expiry: event.target.value })}
                />
              </label>
            </fieldset>
            {!draft.requirementId &&
              pack.requirements.some((item) => item.type === draft.type) && (
                <p className={styles.note}>
                  Choose which client requirement this file supports to count it
                  towards the checklist.
                </p>
              )}
            {draft.expiry && draft.expiry < pack.submissionDate && (
              <p className={styles.error}>
                Expires before submission on {formatDate(pack.submissionDate)}.
              </p>
            )}
            {draft.reference.trim() &&
              draft.reference.trim().toLowerCase() !==
                pack.reference.trim().toLowerCase() && (
                <p className={styles.error}>
                  The reference differs from {pack.reference}. Check the
                  original document.
                </p>
              )}
            {error && (
              <p role="alert" className={styles.error}>
                {error}
              </p>
            )}
            <div className={styles.footer}>
              <label>
                <input
                  type="checkbox"
                  checked={draft.verified}
                  disabled={busy}
                  onChange={(event) => edit({ verified: event.target.checked })}
                />
                I’ve checked this file and its details.
              </label>
              {pack.id === "demo" &&
              doc.type === "Delivery note" &&
              doc.verified &&
              !dirty ? (
                <a className="ws-btn" href="#demo/review">
                  Return to report
                </a>
              ) : (
                <button
                  type="submit"
                  className="ws-btn"
                  disabled={busy || !dirty}
                >
                  Save details
                </button>
              )}
            </div>
          </form>
        )}
      </div>
    </article>
  );
}
