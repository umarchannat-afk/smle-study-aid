/**
 * Free local text-to-speech fallback using the Mac's own voices (`say`), for browsers without a usable voice.
 * Safe subprocess use: execFile (no shell), fixed arguments, voice chosen from the installed list, text passed via a
 * temporary file, 20 s timeout, length limit. Audio is cached per account and only served to that signed-in account.
 */
import { execFile } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { z } from "zod";
import { gate, err, json } from "@/lib/api";
import { DATA_DIR } from "@/lib/paths";

type Voices = { en?: string; ar?: string };
const G = globalThis as unknown as { __smleSay?: Promise<Voices> };
function run(cmd: string, args: string[], timeout = 20_000) {
  return new Promise<string>((resolve, reject) => execFile(cmd, args, { timeout, maxBuffer: 1 << 20 }, (e, out) => (e ? reject(e) : resolve(String(out)))));
}
/** Installed voices: best Arabic (ar_*) and English (Samantha / en_US / en_GB) voice names. */
function voices(): Promise<Voices> {
  G.__smleSay ??= (async () => {
    // public servers use browser voices only; the Mac's `say` voices are a local convenience (TTS_SYSTEM_VOICES=true to force)
    if (process.platform !== "darwin" || (process.env.NODE_ENV === "production" && process.env.TTS_SYSTEM_VOICES !== "true")) return {};
    try {
      const list = (await run("/usr/bin/say", ["-v", "?"], 5000)).split("\n").map((l) => /^(.+?)\s{2,}([a-z]{2}_[A-Z0-9]{2,3})\s/.exec(l)).filter((m): m is RegExpExecArray => !!m).map((m) => ({ name: m[1].trim(), locale: m[2] }));
      const novelty = /^(Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Good News|Jester|Organ|Superstar|Trinoids|Whisper|Wobble|Zarvox|Junior|Ralph|Fred|Kathy)$/;
      const en = list.find((v) => v.name === "Samantha") ?? list.find((v) => v.locale === "en_US" && !novelty.test(v.name)) ?? list.find((v) => v.locale === "en_GB");
      const ar = list.find((v) => v.locale.startsWith("ar_"));
      return { en: en?.name, ar: ar?.name };
    } catch {
      return {};
    }
  })();
  return G.__smleSay;
}

export async function GET() {
  const g = await gate();
  if ("res" in g) return g.res;
  const v = await voices();
  return json({ en: !!v.en, ar: !!v.ar, voices: v });
}

const Body = z.object({ text: z.string().min(1).max(1500), lang: z.enum(["en", "ar"]), rate: z.number().min(0.5).max(2.5).default(1) });
export async function POST(req: Request) {
  const g = await gate();
  if ("res" in g) return g.res;
  const b = Body.safeParse(await req.json().catch(() => null));
  if (!b.success) return err(400, "Invalid text-to-speech request");
  const v = await voices();
  const voice = v[b.data.lang];
  if (!voice) return err(503, b.data.lang === "ar" ? "No Arabic voice is installed on this Mac. Add one in System Settings → Accessibility → Spoken Content → System voice → Manage Voices (Arabic: Majed)." : "No English voice is installed on this Mac.");
  const wpm = String(Math.round(180 * b.data.rate));
  const key = crypto.createHash("sha1").update(`${voice}|${wpm}|${b.data.text}`).digest("hex");
  const dir = path.join(DATA_DIR, "tts", g.v.user.id.replace(/[^a-z0-9-]/gi, ""));
  const file = path.join(dir, `${key}.wav`);
  if (!fs.existsSync(file)) {
    fs.mkdirSync(dir, { recursive: true });
    const txt = path.join(os.tmpdir(), `smle-tts-${key}.txt`);
    fs.writeFileSync(txt, b.data.text, "utf8");
    try {
      await run("/usr/bin/say", ["-v", voice, "-r", wpm, "-f", txt, "--file-format=WAVE", "--data-format=LEI16@22050", "-o", file + ".tmp"]);
      if (fs.statSync(file + ".tmp").size < 8000) throw new Error("the Mac produced no audio");
      fs.renameSync(file + ".tmp", file);
    } catch (e) {
      try { fs.rmSync(file + ".tmp", { force: true }); } catch { /* cleanup */ }
      return err(500, `Mac text-to-speech failed: ${(e as Error).message.slice(0, 120)}`);
    } finally {
      fs.rmSync(txt, { force: true });
    }
  }
  return new Response(fs.readFileSync(file), { headers: { "content-type": "audio/wav", "cache-control": "private, max-age=86400" } });
}
