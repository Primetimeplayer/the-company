import { spawn } from "node:child_process";

// Managed hosts pass Vite-style flags. Next.js uses --hostname and respects
// an explicit port without automatically trying the next one.
const args = process.argv
  .slice(2)
  .filter((a) => a !== "--strictPort")
  .map((a) => (a === "--host" ? "--hostname" : a));
const child = spawn("next", ["dev", ...args], { stdio: "inherit" });
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => child.kill(signal));
child.on("exit", (code) => (process.exitCode = code ?? 0));
