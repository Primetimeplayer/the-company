import { useState, type FormEvent } from "react";
import { ClipboardList, History, MessageSquarePlus } from "lucide-react";
import { recordFeedback } from "./application";
import {
  documentTypes,
  type DocumentType,
  type Pack,
  type Requirement,
} from "./types";

export const timeLabel = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
  });

export function Feedback({
  pack,
  busy,
  save,
}: {
  pack: Pack;
  busy: boolean;
  save: (pack: Pack, action: string) => Promise<boolean>;
}) {
  const [rule, setRule] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const text = String(values.get("text")).trim();
    if (!text || busy) return;
    const documentId = String(values.get("file") || "") || undefined;
    const requirement: Requirement | undefined = !rule
      ? undefined
      : {
          id: crypto.randomUUID(),
          label: String(values.get("label")).trim(),
          type: values.get("type") as DocumentType,
          needsExpiry: values.has("expiry"),
        };
    const saved = await save(
      recordFeedback(pack, text, documentId, requirement),
      requirement
        ? "Logged feedback and added " + requirement.label
        : "Logged client feedback",
    );
    if (saved) {
      form.reset();
      setRule(false);
    }
  }
  return (
    <div className="ws-columns">
      <div className="ws-stack">
        <form className="ws-card ws-stack ws-pad" onSubmit={submit}>
          <h2 className="ws-card-title">
            <MessageSquarePlus />
            Record a correction
          </h2>
          <p className="ws-muted">
            Save a request from {pack.client}. Adding a requirement updates this
            checklist and carries it into the next application for this project.
          </p>
          <label className="ws-field">
            Client feedback
            <textarea
              name="text"
              required
              maxLength={1500}
              placeholder="What did the client ask you to change?"
              onChange={(e) =>
                e.currentTarget.setCustomValidity(
                  e.currentTarget.value.trim()
                    ? ""
                    : "Enter the client’s request.",
                )
              }
            />
          </label>
          <label className="ws-field">
            Related document
            <select name="file">
              <option value="">Entire application</option>
              {pack.documents.map((doc) => (
                <option key={doc.id} value={doc.id}>
                  {doc.name}
                </option>
              ))}
            </select>
          </label>
          <label className="ws-choice">
            <input
              type="checkbox"
              checked={rule}
              onChange={(e) => setRule(e.target.checked)}
            />
            Add an evidence requirement
          </label>
          {rule && (
            <>
              <label className="ws-field">
                Requirement
                <input
                  name="label"
                  placeholder="e.g. Delivery note signed by the site manager"
                  required
                  maxLength={120}
                  pattern=".*\S.*"
                />
              </label>
              <label className="ws-field">
                Document type
                <select name="type" defaultValue="Other">
                  {documentTypes.map((type) => (
                    <option key={type}>{type}</option>
                  ))}
                </select>
              </label>
              <label className="ws-choice">
                <input type="checkbox" name="expiry" />
                Require an expiry date
              </label>
            </>
          )}
          {pack.approvedAt && (
            <p className="ws-warning">
              Saving a correction will reopen this pack for approval.
            </p>
          )}
          <div>
            <button className="ws-btn" disabled={busy}>
              Save feedback
            </button>
          </div>
        </form>
        <section className="ws-card ws-pad ws-stack">
          <h2 className="ws-card-title">
            <ClipboardList />
            Client requests
          </h2>
          {!pack.feedback.length && (
            <p className="ws-muted">No corrections recorded.</p>
          )}
          {pack.feedback.map((entry) => (
            <div key={entry.id} className="ws-record">
              <p>{entry.text}</p>
              <small>
                {timeLabel(entry.date)}
                {entry.documentId &&
                  " · " +
                    (pack.documents.find((doc) => doc.id === entry.documentId)
                      ?.name ?? "Document removed")}
                {entry.requirementId &&
                  " · " +
                    (pack.requirements.find((r) => r.id === entry.requirementId)
                      ?.label ?? "Requirement removed")}
              </small>
            </div>
          ))}
        </section>
      </div>
      <section className="ws-card ws-pad ws-stack">
        <h2 className="ws-card-title">
          <History />
          Activity
        </h2>
        <ol className="ws-log">
          {pack.history.map((entry, i) => (
            <li key={i} className="ws-record">
              <p>{entry.action}</p>
              <small>{timeLabel(entry.date)}</small>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
