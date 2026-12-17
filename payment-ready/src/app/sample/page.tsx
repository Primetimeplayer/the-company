import { Workspace } from "@/workspace/workspace";
import "../app/workspace.css";

export const metadata = {
  title: "Westfield House · Live demo | Payment Ready",
  robots: { index: false, follow: false },
};
export default function SamplePage() {
  return <Workspace demo />;
}
