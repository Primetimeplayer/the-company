import { useState } from "react";
import {
  FilePlus2,
  FileText,
  FolderOpen,
  Laptop,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { formatGBP } from "@/domain/money";
import { formatDate } from "@/lib/dates";
import { checkPack } from "./checks";
import type { Pack, Review } from "./types";

type Props = {
  packs: Pack[];
  busy: boolean;
  onExample: () => void;
  onDelete: (pack: Pack) => Promise<void>;
};

export function PackStatus({ pack, review }: { pack: Pack; review: Review }) {
  return (
    <span
      className={
        "ws-pill " +
        (pack.approvedAt ? "approved" : review.ready ? "ready" : "pending")
      }
    >
      {pack.approvedAt
        ? "Approved"
        : review.ready
          ? "Ready for review"
          : "Needs attention"}
    </span>
  );
}

export function Overview({ packs, busy, onExample, onDelete }: Props) {
  const [query, setQuery] = useState("");
  const [removeId, setRemoveId] = useState<string>();
  const visible = packs.filter((pack) =>
    [pack.name, pack.reference, pack.client, pack.company]
      .join(" ")
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  return (
    <>
      <div className="ws-row ws-overview">
        <div>
          <h1 className="ws-title">Payment packs</h1>
          <p className="ws-muted">
            Manage your projects and applications for payment.
          </p>
        </div>
        {packs.length > 0 && (
          <a className="ws-btn" href="#new">
            <Plus />
            New project
          </a>
        )}
      </div>
      {!packs.length ? (
        <section className="ws-card ws-empty">
          <div className="ws-empty-icon">
            <FilePlus2 size={37} strokeWidth={1.7} />
          </div>
          <h2>Prepare your first application</h2>
          <p>
            Start with your contract figures and the evidence your client needs.
            Or try a fictional project with two files ready to review.
          </p>
          <div className="ws-controls">
            <a className="ws-btn" href="#new">
              <Plus />
              New project
            </a>
            <button
              type="button"
              className="ws-btn secondary"
              onClick={onExample}
              disabled={busy}
            >
              <FileText />
              Load example pack
            </button>
          </div>
        </section>
      ) : (
        <>
          <div className="ws-row ws-overview">
            <label className="ws-filter">
              <Search size={18} />
              <input
                aria-label="Search projects"
                className="ws-search"
                placeholder="Search projects or clients"
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </label>
            <p className="ws-muted">
              {visible.length}{" "}
              {visible.length === 1 ? "application" : "applications"}
            </p>
          </div>
          <div className="ws-card ws-list">
            {!visible.length && (
              <p className="ws-muted p-6">
                No matches. Try a different name or reference.
              </p>
            )}
            {visible.map((pack) => {
              const review = checkPack(pack);
              return (
                <article key={pack.id}>
                  <div className="ws-list-row">
                    <a className="ws-item" href={"#" + pack.id + "/review"}>
                      <div className="ws-file-icon">
                        <FolderOpen size={23} />
                      </div>
                      <div className="ws-list-title">
                        <h2>{pack.name}</h2>
                        <p>
                          {pack.client} · {pack.reference}
                        </p>
                      </div>
                      <div>
                        <strong>Application {pack.number}</strong>
                        <p>To {formatDate(pack.periodEnd)}</p>
                      </div>
                      <div>
                        <strong>{formatGBP(review.duePence)}</strong>
                        <p>
                          {review.passed} of {review.checks.length} passed
                        </p>
                      </div>
                      <PackStatus pack={pack} review={review} />
                    </a>
                    <button
                      type="button"
                      className="ws-trash"
                      aria-label={
                        "Delete " + pack.name + " application " + pack.number
                      }
                      onClick={() => setRemoveId(pack.id)}
                      disabled={busy}
                    >
                      <Trash2 size={18} />
                    </button>
                  </div>
                  {removeId === pack.id && (
                    <div className="ws-row ws-delete">
                      <p>
                        Permanently delete this application and all its evidence
                        from this browser?
                      </p>
                      <div className="ws-controls">
                        <button
                          className="ws-btn secondary"
                          onClick={() => setRemoveId(undefined)}
                        >
                          Cancel
                        </button>
                        <button
                          className="ws-btn danger"
                          onClick={() => onDelete(pack)}
                          disabled={busy}
                        >
                          Delete pack
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
          <div className="ws-row mt-5">
            <a className="ws-link" href="/sample/">
              View sample report
            </a>
            <button className="ws-link" onClick={onExample} disabled={busy}>
              Load example pack
            </button>
          </div>
        </>
      )}
      <aside className="ws-note mt-6">
        <Laptop />
        Data stays in this browser profile. Use a private device and keep your
        originals. Clearing site data removes your packs.
      </aside>
    </>
  );
}
