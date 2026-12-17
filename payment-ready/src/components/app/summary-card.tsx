import { ClipboardCheck } from "lucide-react";
import type { CheckSummary } from "@/domain/summary";

export function SummaryCard({ summary }: { summary: CheckSummary }) {
  return (
    <section
      aria-labelledby="summary-heading"
      className="flex items-start gap-4 rounded-2xl border border-[#d4dfff] bg-[#edf3ff] p-5 sm:p-6"
    >
      <span className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-[#284be8] sm:flex">
        <ClipboardCheck size={21} aria-hidden />
      </span>
      <div>
        <h2
          id="summary-heading"
          className="text-xs font-semibold uppercase tracking-[0.08em] text-[#2142c0]"
        >
          Recommended next steps
        </h2>
        <p className="mt-2 text-[17px] font-semibold leading-snug tracking-tight text-[#101d35] sm:text-lg">
          {summary.headline}
        </p>
        <p className="mt-1.5 text-sm leading-relaxed text-slate-700">
          {summary.detail}
        </p>
      </div>
    </section>
  );
}
