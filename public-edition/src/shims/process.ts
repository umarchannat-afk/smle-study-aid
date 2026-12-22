/** The shared code reads its settings from process.env. In the browser the only setting is the student's own AI key. */
type Env = Record<string, string | undefined>;
const env: Env = { AI_PROVIDER: "gemini", AI_REQUIRE_FREE: "true", AI_FALLBACK: "none" };
(globalThis as unknown as { process: unknown }).process = { env, pid: 1, cwd: () => "/med-nexus", kill: () => true, version: "browser", platform: "browser" };
export { env };
