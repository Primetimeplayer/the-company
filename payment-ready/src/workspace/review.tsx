import { useState } from "react";
import {
  CalendarDays,
  Calculator,
  CircleAlert,
  CircleCheck,
  Download,
  FileText,
  ListChecks,
  ShieldCheck,
} from "lucide-react";
import { formatGBP } from "@/domain/money";
import { formatDate } from "@/lib/dates";
import { timeLabel } from "./feedback";
import { getFile, listPacks } from "./storage";
import type { Pack, Review } from "./types";

export function Report({
  pack,
  review,
  busy,
  save,
  demoFile,
}: {
  demoFile?: (id: string) => Promise<Blob | undefined>;
  pack: Pack;
  review: Review;
  busy: boolean;
  save: (pack: Pack, action: string) => Promise<boolean>;
}) {
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState(
    Boolean(demoFile && review.passed === review.checks.length),
  );
  const [reviewer, setReviewer] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const outstanding = review.checks.filter((row) => row.status !== "pass");
  const approved = pack.approvedAt && review.ready;
  async function download(zip: boolean) {
    setExporting(true);
    setError("");
    try {
      const { buildPdf, buildZip } = await import("./export");
      const bytes = zip
        ? await buildZip(
            pack,
            review,
            demoFile ?? ((id) => getFile(pack.id, id)),
          )
        : await buildPdf(pack, review);
      if (
        !demoFile &&
        !(await listPacks()).some(
          (row) => row.id === pack.id && row.revision === pack.revision,
        )
      ) {
        throw new Error(
          "This pack changed in another tab. Reload before downloading.",
        );
      }
      const blob = new Blob([new Uint8Array(bytes)], {
        type: zip ? "application/zip" : "application/pdf",
      });
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download =
        pack.reference.replace(/[^a-zA-Z0-9_-]+/g, "-") +
        "-" +
        pack.number +
        (zip ? ".zip" : approved ? ".pdf" : "-draft.pdf");
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(link.href), 60000);
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "The download failed. Please try again.",
      );
    } finally {
      setExporting(false);
    }
  }
  return (
    <div className="ws-columns">
      <div className="ws-stack">
        <section className="ws-card ws-pad">
          <div className="ws-row">
            <h2 className="ws-card-title">
              <ListChecks />
              Readiness report
            </h2>
            <strong>
              {review.passed} of {review.checks.length} passed
            </strong>
          </div>
          {demoFile && (
            <p className="mt-2 text-sm min-[901px]:hidden">
              Net claim <strong>{formatGBP(review.duePence)}</strong>
            </p>
          )}
          <div className="ws-meter">
            <div
              style={{
                width: (100 * review.passed) / review.checks.length + "%",
              }}
            />
          </div>
          {(outstanding.length > 0 || demoFile) && (
            <label className="ws-choice">
              <input
                type="checkbox"
                checked={outstanding.length ? filter : !filter}
                onChange={(event) =>
                  setFilter(
                    outstanding.length
                      ? event.target.checked
                      : !event.target.checked,
                  )
                }
              />
              {outstanding.length
                ? `Show only items to review (${outstanding.length})`
                : "Show all passed checks"}
            </label>
          )}
          {[
            ...outstanding,
            ...(filter ? [] : review.checks.filter((r) => r.status === "pass")),
          ].map((row) => (
            <div className="ws-check" key={row.id}>
              {row.status === "pass" ? (
                <CircleCheck color="#0c8b69" />
              ) : (
                <CircleAlert
                  color={row.status === "fail" ? "#bb3047" : "#be6c14"}
                />
              )}
              <div>
                <h3>{row.title}</h3>
                <p>
                  {demoFile &&
                  row.id === "requirement:delivery" &&
                  !row.documentId
                    ? "Northgate needs a signed receipt for 12 emergency light fittings on level 3. Attach delivery note DN-2841 before approval."
                    : row.message}
                </p>
                {row.status !== "pass" && (
                  <a
                    className="ws-link"
                    href={
                      "#" +
                      pack.id +
                      (row.target === "project"
                        ? "/edit"
                        : "/evidence/" + (row.documentId || ""))
                    }
                  >
                    {row.target === "project"
                      ? "Edit project"
                      : demoFile &&
                          row.id === "requirement:delivery" &&
                          !row.documentId
                        ? "Add delivery note"
                        : "Review evidence"}
                  </a>
                )}
              </div>
            </div>
          ))}
        </section>
        <section className="ws-card ws-pad ws-stack">
          <h2 className="ws-card-title">
            <ShieldCheck />
            Approval and download
          </h2>
          {!review.ready && (
            <p className="ws-warning">
              Resolve the failed checks and confirm required evidence to unlock
              approval. You can download a draft now.
            </p>
          )}
          {approved && (
            <p className="ws-info">
              Approved by {pack.approvedBy} on {timeLabel(pack.approvedAt!)}.{" "}
              {demoFile
                ? "Download the fictional pack to see what the client would receive."
                : "Download and submit through your client’s usual channel."}
            </p>
          )}
          {review.ready && !approved && (
            <form
              className="ws-stack"
              onSubmit={(event) => {
                event.preventDefault();
                if (confirmed && reviewer.trim())
                  void save(
                    {
                      ...pack,
                      approvedAt: new Date().toISOString(),
                      approvedBy: reviewer.trim(),
                    },
                    "Approved by " + reviewer.trim(),
                  );
              }}
            >
              <label className="ws-field">
                Reviewer name
                <input
                  required
                  value={reviewer}
                  maxLength={100}
                  onChange={(e) => setReviewer(e.target.value)}
                />
              </label>
              <label className="ws-choice">
                <input
                  type="checkbox"
                  required
                  checked={confirmed}
                  onChange={(e) => setConfirmed(e.target.checked)}
                />
                I have checked the figures, evidence, client requirements and
                any warnings. I approve this application for submission.
              </label>
              <div>
                <button
                  disabled={busy || exporting || !confirmed || !reviewer.trim()}
                  className="ws-btn"
                >
                  Approve pack
                </button>
              </div>
            </form>
          )}
          <div className="ws-controls">
            {approved && (
              <button
                className="ws-btn"
                disabled={busy || exporting}
                onClick={() => download(true)}
              >
                <Download />
                Download pack (ZIP)
              </button>
            )}
            <button
              className="ws-btn secondary"
              disabled={busy || exporting}
              onClick={() => download(false)}
            >
              <FileText />
              {approved ? "Download PDF" : "Download draft PDF"}
            </button>
          </div>
          {exporting && <p role="status">Preparing download…</p>}
          {error && (
            <p className="ws-error" role="alert">
              {error}
            </p>
          )}
        </section>
      </div>
      <div className="ws-stack">
        <section className="ws-card ws-pad">
          <h2 className="ws-card-title">
            <Calculator />
            Valuation
          </h2>
          <dl className="ws-dl">
            {[
              ["Original contract", pack.contractPence],
              ["With approved variations", review.revisedPence],
              ["Work completed", pack.workPence],
              ["Variations claimed", review.variationsPence],
              ["Gross valuation", review.grossPence],
              [
                "Less retention (" + pack.retentionPercent + "%)",
                review.retentionPence,
              ],
              ["Less previously certified", pack.previousPence],
            ].map(([label, amount]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{formatGBP(Number(amount))}</dd>
              </div>
            ))}
          </dl>
          <p className="ws-due">
            Calculated net claim<strong>{formatGBP(review.duePence)}</strong>
          </p>
        </section>
        <section className="ws-card ws-pad">
          <h2 className="ws-card-title">
            <CalendarDays />
            Payment timetable
          </h2>
          <dl className="ws-dl">
            {[
              ["Application date", review.applicationDate],
              ["Due date", review.dueDate],
              ["Payment notice", review.noticeDate],
              ["Pay less notice", review.payLessDate],
              ["Final payment date", review.finalDate],
            ].map(([label, date]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{formatDate(date)}</dd>
              </div>
            ))}
          </dl>
          <p className="ws-muted mt-4">
            Calculated in calendar days from your payment terms. Confirm
            deadlines against your contract.
          </p>
        </section>
        {demoFile ? (
          <a className="ws-btn secondary" href="/app/#new">
            Start your own pack
          </a>
        ) : (
          <a className="ws-btn secondary" href={"#" + pack.id + "/next"}>
            Start next application
          </a>
        )}
      </div>
    </div>
  );
}
