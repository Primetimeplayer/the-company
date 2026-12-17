"use client";
import { useEffect, useState, useRef } from "react";
import {
  Files,
  ListChecks,
  MessageSquare,
  Pencil,
  Upload,
  RotateCcw,
} from "lucide-react";
import { Brand } from "@/components/brand";
import { formatDate } from "@/lib/dates";
import { ProjectForm } from "./project-form";
import { checkPack } from "./checks";
import {
  deletePack,
  getFile,
  listPacks,
  savePack,
  demoSnapshot,
} from "./storage";
import { EvidencePanel } from "./evidence";
import { exampleProject, nextApplication, reopen } from "./application";
import { Overview, PackStatus } from "./overview";
import { Report } from "./review";
import { Feedback } from "./feedback";
import type { Pack } from "./types";

export function Workspace({ demo = false }: { demo?: boolean }) {
  const originals = useRef<Record<string, Blob>>({});
  const fileFor = async (id: string) => originals.current[id];
  const [packs, setPacks] = useState<Pack[]>();
  const [hash, setHash] = useState("");
  const [busy, setBusy] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    function navigate() {
      setError("");
      const route = location.hash.slice(1);
      setHash(
        demo && !/^demo\/(review|edit|feedback|evidence)(\/|$)/.test(route)
          ? "demo/review"
          : route,
      );
      window.scrollTo({ top: 0, behavior: "instant" });
    }
    navigate();
    window.addEventListener("hashchange", navigate);
    if (demo) {
      let active = true;
      demoSnapshot(exampleProject)
        .then(({ pack, files }) => {
          if (active) {
            originals.current = files;
            setPacks([pack]);
          }
        })
        .catch((e) => {
          if (active) setError(e.message);
        });
      return () => {
        active = false;
        window.removeEventListener("hashchange", navigate);
      };
    }
    listPacks()
      .then(setPacks)
      .catch((e) => setError(e.message));
    return () => window.removeEventListener("hashchange", navigate);
  }, [demo]);
  const [id, tab, doc] = hash.split("/");
  const pack = packs?.find((item) => item.id === id);
  const review = pack && checkPack(pack);
  const locked = busy || processing;
  const root = "#" + id;
  async function run(action: () => Promise<void>) {
    if (busy) return false;
    setBusy(true);
    setError("");
    try {
      await action();
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please try again.");
      window.scrollTo(0, 0);
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function store(
    data: Pack,
    action: string,
    files?: Record<string, Blob>,
  ) {
    if (demo) {
      const updated = { ...originals.current, ...files };
      originals.current = Object.fromEntries(
        data.documents.map((d) => [d.id, updated[d.id]]),
      );
      setPacks([
        {
          ...data,
          revision: data.revision + 1,
          history: [
            { date: new Date().toISOString(), action },
            ...data.history,
          ],
        },
      ]);
      return;
    }
    const saved = await savePack(data, action, files);
    setPacks((current) => [
      saved,
      ...(current || []).filter((p) => p.id !== saved.id),
    ]);
  }
  function save(data: Pack, action: string) {
    return run(() => store(data, action));
  }
  function submit(data: Pack) {
    void run(async () => {
      await store(
        data,
        data.revision ? "Updated project and valuation" : "Created application",
      );
      location.hash =
        data.id +
        (!data.revision && data.requirements.length ? "/evidence" : "/review");
    });
  }
  return (
    <div className="workspace">
      <header className="ws-top">
        <div className="ws-wrap">
          <Brand />
          <nav className="ws-nav" aria-label="Workspace">
            <a
              href={demo ? "/app/" : "#packs"}
              aria-current={!pack && id !== "new" ? "page" : undefined}
            >
              My packs
            </a>
            {demo ? (
              <a href="/about/">How it works</a>
            ) : (
              <a href="/">Live demo</a>
            )}
          </nav>
        </div>
      </header>
      <main className="ws-wrap ws-main">
        {demo && (
          <div className="demo-strip">
            <div className="demo-caption">
              <strong>Live demo</strong>
              <span>Brightline Electrical Ltd · Birmingham</span>
            </div>
            <div className="demo-actions">
              <a
                className="demo-reset"
                href="/"
                onClick={(e) => {
                  e.preventDefault();
                  history.replaceState(null, "", "/");
                  window.location.reload();
                }}
              >
                <RotateCcw aria-hidden size={16} /> Reset demo
              </a>
              <a
                className="ws-btn"
                href="#demo/evidence/upload"
                aria-disabled={locked}
                onClick={(event) => {
                  if (doc === "upload") {
                    event.preventDefault();
                    document.getElementById("browse-evidence")?.click();
                  }
                }}
              >
                <Upload aria-hidden />
                Try uploading my own files
              </a>
            </div>
          </div>
        )}
        {error && (
          <div role="alert" className="ws-error">
            {error}
          </div>
        )}
        {!packs ? (
          !error && <p role="status">Opening workspace…</p>
        ) : id === "new" || (pack && (tab === "edit" || tab === "next")) ? (
          <ProjectForm
            key={hash}
            initial={pack && tab === "next" ? nextApplication(pack) : pack}
            busy={busy}
            onSave={submit}
            onCancel={() => {
              location.hash = pack ? pack.id + "/review" : "packs";
            }}
          />
        ) : pack && review ? (
          <>
            <div className="ws-row">
              <div className="min-w-0">
                <h1 className="ws-title">{pack.name}</h1>
                <div className="ws-meta">
                  <span>{pack.client}</span>·<span>{pack.reference}</span>·
                  <span>Application {pack.number}</span>·
                  <span>To {formatDate(pack.periodEnd)}</span>
                </div>
              </div>
              <div className="ws-controls">
                <PackStatus pack={pack} review={review} />
                <a
                  className="ws-btn secondary"
                  href={root + "/edit"}
                  aria-disabled={locked}
                >
                  <Pencil />
                  Edit project
                </a>
              </div>
            </div>
            <nav className="ws-tabs" aria-label="Application">
              {(
                [
                  ["evidence", "Evidence", Files],
                  ["review", "Readiness report", ListChecks],
                  ["feedback", "Feedback & activity", MessageSquare],
                ] as const
              ).map(([key, title, Icon]) => (
                <a
                  key={key}
                  href={root + "/" + key}
                  aria-current={tab === key ? "page" : undefined}
                  aria-disabled={locked}
                >
                  <Icon />
                  {title}
                </a>
              ))}
            </nav>
            {tab === "evidence" ? (
              <>
                {pack.approvedAt && (
                  <p className="ws-warning mb-5">
                    Changing evidence will reopen this pack for approval.
                  </p>
                )}
                <EvidencePanel
                  key={hash}
                  {...{ pack, busy }}
                  initialDocumentId={doc}
                  onProcessing={setProcessing}
                  getFile={demo ? fileFor : (file) => getFile(pack.id, file)}
                  onSave={async (data, action, files) => {
                    setBusy(true);
                    try {
                      await store(reopen(data), action, files);
                    } finally {
                      setBusy(false);
                    }
                  }}
                />
                <div className="ws-row mt-6">
                  <p className="ws-muted">
                    {pack.documents.filter((d) => d.verified).length} of{" "}
                    {pack.documents.length} files reviewed
                  </p>
                  <a
                    className="ws-btn"
                    href={root + "/review"}
                    aria-disabled={locked}
                  >
                    <ListChecks />
                    Review checks
                  </a>
                </div>
              </>
            ) : tab === "feedback" ? (
              <Feedback key={id} {...{ pack, busy, save }} />
            ) : (
              <Report
                key={id}
                {...{ pack, review, busy, save }}
                demoFile={demo ? fileFor : undefined}
              />
            )}
          </>
        ) : (
          <Overview
            packs={packs}
            busy={busy}
            onDelete={async (row) => {
              await run(async () => {
                await deletePack(row);
                setPacks((current) => current?.filter((p) => p.id !== row.id));
              });
            }}
          />
        )}
      </main>
      <footer className="ws-wrap ws-footer">
        <p>
          {demo
            ? "Fictional project. Refresh to reset. Your files stay in this browser."
            : "Saved in this browser only. Keep copies of your files."}
        </p>
        <p>Checks do not guarantee payment or provide legal advice.</p>
      </footer>
    </div>
  );
}
