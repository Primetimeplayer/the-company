"use client";

import { useEffect, useRef, useState } from "react";
import { Menu, X } from "lucide-react";
import { WALKTHROUGH_URL } from "@/lib/config";

export function MobileMenu() {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    function close(e: MouseEvent) {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    }
    function key(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
        root.current?.querySelector("button")?.focus();
      }
    }
    document.addEventListener("click", close);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("click", close);
      document.removeEventListener("keydown", key);
    };
  }, [open]);
  return (
    <div ref={root} className="mobile-nav">
      <button
        type="button"
        aria-expanded={open}
        aria-controls="mobile-nav"
        aria-label={open ? "Close menu" : "Open menu"}
        onClick={() => setOpen(!open)}
      >
        {open ? <X /> : <Menu />}
      </button>
      {open && (
        <nav id="mobile-nav" aria-label="Mobile" onClick={() => setOpen(false)}>
          <a href="#product">Product</a>
          <a href="#how-it-works">How it works</a>
          <a href="#pricing">Pricing</a>
          <a href="#faq">FAQs</a>
          <a href="/sample/">View sample report</a>
          <a href={WALKTHROUGH_URL} target="_blank" rel="noopener noreferrer">
            Book a walkthrough
          </a>
          <a href="/app/">Open workspace</a>
        </nav>
      )}
    </div>
  );
}
