import type { Metadata } from "next";
import { Workspace } from "@/workspace/workspace";
import "./workspace.css";

export const metadata: Metadata = {
  title: "Payment packs — Payment Ready",
  description:
    "Prepare applications for payment, verify supporting evidence and download your pack.",
  robots: { index: false, follow: false },
};

export default function WorkspacePage() {
  return <Workspace />;
}
