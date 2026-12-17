import { cn } from "@/lib/utils";

export function Brand({ className }: { className?: string }) {
  return (
    <a
      href="/"
      className={cn("pr-brand", className)}
      aria-label="Payment Ready home"
    >
      <img src="/mark.svg" alt="" width="40" height="40" />
      <span>Payment Ready</span>
    </a>
  );
}
