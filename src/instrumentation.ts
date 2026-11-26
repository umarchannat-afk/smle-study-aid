/** Runs once when the Next.js server starts: resume any lecture generation interrupted by a restart. */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { resumeInterrupted } = await import("./lib/ai/jobs");
    resumeInterrupted();
  }
}
