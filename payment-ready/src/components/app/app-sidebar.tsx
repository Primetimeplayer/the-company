"use client";

import { useEffect, useState } from "react";
import {
  CalendarClock,
  Files,
  FolderOpen,
  LayoutDashboard,
  ListChecks,
  Plus,
} from "lucide-react";
import { Brand } from "@/components/brand";
import { StatusDot } from "@/components/status-chip";
import { cn } from "@/lib/utils";

const sections = [
  {
    href: "#overview",
    label: "Overview",
    mobile: "Overview",
    Icon: LayoutDashboard,
  },
  { href: "#report", label: "Checks", mobile: "Checks", Icon: ListChecks },
  {
    href: "#key-dates",
    label: "Payment dates",
    mobile: "Dates",
    Icon: CalendarClock,
  },
  { href: "#evidence", label: "Evidence index", mobile: "Files", Icon: Files },
];

const statuses = [
  { status: "pass", label: "Passed checks" },
  { status: "fail", label: "Failed checks" },
  { status: "missing", label: "Missing evidence" },
  { status: "warning", label: "Warnings" },
] as const;

export interface Counts {
  pass: number;
  warning: number;
  fail: number;
  missing: number;
}

function SectionLinks({ mobile = false }: { mobile?: boolean }) {
  const [selected, setSelected] = useState("#overview");
  useEffect(() => {
    const readHash = () => setSelected(window.location.hash || "#overview");
    readHash();
    window.addEventListener("hashchange", readHash);
    return () => window.removeEventListener("hashchange", readHash);
  }, []);

  return sections.map(({ label, mobile: shortLabel, href, Icon }) => (
    <a
      key={href}
      href={href}
      aria-current={selected === href ? "location" : undefined}
      className={cn(
        "flex items-center rounded-lg font-medium transition-colors",
        mobile
          ? "min-h-10 justify-center px-1 text-xs sm:px-3 sm:text-sm"
          : "gap-3 px-3 py-3 text-sm",
        selected === href
          ? "bg-[#edf2ff] text-[#284be8]"
          : "text-slate-600 hover:bg-slate-50 hover:text-[#101d35]",
      )}
    >
      {!mobile && <Icon size={18} aria-hidden />}
      {mobile ? shortLabel : label}
    </a>
  ));
}

function NewProjectLink() {
  return (
    <a
      href="/app/#new"
      className="flex min-h-10 items-center justify-center gap-1 whitespace-nowrap rounded-lg bg-[#284be8] px-2 text-xs font-semibold text-white transition-colors hover:bg-[#203fc5] sm:gap-2 sm:px-4 sm:text-sm lg:min-h-11"
    >
      <Plus size={16} aria-hidden />
      New project
    </a>
  );
}

export function AppSidebar({ counts }: { counts: Counts | null }) {
  return (
    <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col overflow-y-auto border-r border-[#dfe5ef] bg-white px-5 py-7 text-[#101d35] lg:flex">
      <Brand />
      <div className="mt-8 space-y-1.5">
        <NewProjectLink />
        <a
          href="/app/"
          className="flex items-center justify-center gap-2 rounded-lg py-3 text-sm font-medium hover:bg-slate-50 hover:text-[#284be8]"
        >
          <FolderOpen size={17} aria-hidden />
          My workspace
        </a>
      </div>

      {counts && (
        <nav
          aria-label="Sample sections"
          className="mt-5 space-y-1 border-t border-[#e7ebf3] pt-6"
        >
          <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">
            Sample application
          </p>
          <SectionLinks />
        </nav>
      )}

      <div className="my-6 border-t border-[#e7ebf3] px-3 pt-6">
        <h2 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">
          Scored checks
        </h2>
        <dl className="mt-4 space-y-3">
          {statuses.map(({ status, label }) => (
            <div
              key={status}
              className="flex items-center justify-between gap-2 text-[13px]"
            >
              <dt className="flex items-center gap-2.5 text-slate-600">
                <StatusDot status={status} />
                {label}
              </dt>
              <dd className="font-semibold tabular-nums">
                {counts?.[status] ?? "—"}
              </dd>
            </div>
          ))}
        </dl>
      </div>

      <p className="mt-auto rounded-xl bg-[#f2f6ff] p-4 text-xs leading-relaxed text-slate-600">
        This sample uses fictional figures and files. Create a project to check
        your own application.
      </p>
    </aside>
  );
}

export function MobileNav({ counts }: { counts: Counts | null }) {
  return (
    <>
      <div className="flex items-center justify-between gap-2 border-b border-[#e7ebf3] bg-white px-4 py-4 sm:px-6 lg:hidden">
        <Brand />
        <a
          href="/app/"
          className="flex min-h-10 items-center gap-1.5 text-[13px] font-semibold text-[#284be8]"
        >
          <FolderOpen size={17} aria-hidden />
          Workspace
        </a>
      </div>
      <nav
        aria-label="Sample sections"
        className="sticky top-0 z-10 flex items-center justify-between gap-1 border-b border-[#dfe5ef] bg-white px-2 py-2 sm:px-5 lg:hidden"
      >
        {counts && <SectionLinks mobile />}
        <NewProjectLink />
      </nav>
    </>
  );
}
