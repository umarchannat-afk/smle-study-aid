/** Runs once when the Next.js server starts: resume interrupted generation, log request errors, shut down cleanly. */
export async function register() {
  // the import must sit inside this exact check so the edge bundle never includes Node-only modules
  if (process.env.NEXT_RUNTIME === "nodejs") await startNode();
}

async function startNode() {
  const { resumeInterrupted, releaseWorker } = process.env.NEXT_RUNTIME === "nodejs" ? await import("./lib/ai/jobs") : ({} as never);
  const { logEvent } = await import("./lib/log");
  logEvent("info", "server.start", { node: process.version, env: process.env.NODE_ENV, dataDirSet: !!process.env.SMLE_DATA_DIR });
  resumeInterrupted();
  const G = globalThis as unknown as { __smleShutdown?: boolean };
  if (G.__smleShutdown) return;
  G.__smleShutdown = true;
  for (const sig of ["SIGTERM", "SIGINT"] as const) {
    process.once(sig, () => {
      // state is written atomically after every step; running jobs stay "running" on disk and are re-queued on next start
      logEvent("info", "server.shutdown", { signal: sig });
      releaseWorker();
      setTimeout(() => process.exit(0), 1500).unref();
    });
  }
}

/** Structured error log for failed requests: path, method and error type only (no bodies, cookies or lecture text). */
export async function onRequestError(error: unknown, request: { path: string; method: string }, context: { routeType: string }) {
  const { logEvent } = await import("./lib/log");
  const e = error as Error & { digest?: string };
  logEvent("error", "request.error", { path: request.path.split("?")[0], method: request.method, routeType: context.routeType, error: e?.name ?? "Error", message: e?.message, digest: e?.digest });
}
