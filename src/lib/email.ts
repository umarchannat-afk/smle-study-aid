/**
 * Transactional email (verification + password reset). No dependencies.
 *   EMAIL_PROVIDER=resend  RESEND_API_KEY, EMAIL_FROM            (HTTPS API)
 *   EMAIL_PROVIDER=smtp    SMTP_HOST, SMTP_PORT (465 TLS | 587 STARTTLS), SMTP_USER, SMTP_PASS, EMAIL_FROM
 *   EMAIL_PROVIDER=log     development only: prints the message (with its link) to the server log
 *   EMAIL_PROVIDER=memory  tests only: keeps messages in an in-process outbox
 *   EMAIL_PROVIDER=file    browser tests only: appends messages to <SMLE_DATA_DIR>/dev-outbox.jsonl
 * Unset: "log" in development, disabled in production (nothing is sent; a warning is logged).
 */
import { logEvent } from "./log";

export type EmailMessage = { to: string; subject: string; text: string; html?: string };
type Provider = "resend" | "smtp" | "log" | "memory" | "file" | "none";
const G = globalThis as unknown as { __smleOutbox?: EmailMessage[]; __smleEmailWarned?: boolean };

export function emailProvider(): Provider {
  const p = (process.env.EMAIL_PROVIDER ?? "").trim().toLowerCase();
  const prod = process.env.NODE_ENV === "production";
  if (p === "resend") return process.env.RESEND_API_KEY && process.env.EMAIL_FROM ? "resend" : "none";
  if (p === "smtp") return process.env.SMTP_HOST && process.env.EMAIL_FROM ? "smtp" : "none";
  if (p === "memory" || p === "log" || p === "file") return prod ? "none" : (p as Provider); // never expose tokens in production
  return prod ? "none" : "log";
}
/** a real delivery channel is configured (resend or smtp) */
export const emailConfigured = () => ["resend", "smtp"].includes(emailProvider());

/** test outbox (EMAIL_PROVIDER=memory) */
export const outbox = () => (G.__smleOutbox ??= []);

/** Base URL for links in emails. Production uses only the configured site URL (a request Host header could be forged). */
export function siteOrigin(req: Request): string | null {
  const configured = (process.env.NEXT_PUBLIC_SITE_URL || process.env.APP_URL || "").replace(/\/+$/, "");
  if (configured) return configured;
  if (process.env.NODE_ENV === "production") return null;
  return new URL(req.url).origin;
}

/** Sends one message. Returns false (never throws) when delivery is disabled or fails; details go to the log without the body. */
export async function sendEmail(msg: EmailMessage): Promise<boolean> {
  const to = msg.to.replace(/[\r\n<>]/g, "").trim();
  const p = emailProvider();
  try {
    if (p === "memory") { outbox().push({ ...msg, to }); return true; }
    if (p === "file") {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const { DATA_DIR } = await import("./paths");
      fs.mkdirSync(DATA_DIR, { recursive: true });
      fs.appendFileSync(path.join(DATA_DIR, "dev-outbox.jsonl"), JSON.stringify({ ...msg, to, at: new Date().toISOString() }) + "\n");
      return true;
    }
    if (p === "log") { logEvent("info", "email.dev", { to, subject: msg.subject, body: msg.text.slice(0, 280) }); return true; }
    if (p === "none") {
      if (!G.__smleEmailWarned) { G.__smleEmailWarned = true; logEvent("warn", "email.disabled", { note: "EMAIL_PROVIDER not configured; verification and reset emails are not sent" }); }
      return false;
    }
    if (p === "resend") {
      const r = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, "content-type": "application/json" },
        body: JSON.stringify({ from: process.env.EMAIL_FROM, to: [to], subject: msg.subject, text: msg.text, ...(msg.html ? { html: msg.html } : {}) }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!r.ok) throw new Error(`resend status ${r.status}`);
      return true;
    }
    await smtpSend({ ...msg, to });
    return true;
  } catch (e) {
    logEvent("error", "email.failed", { provider: p, error: e instanceof Error ? e.message : String(e) });
    return false;
  }
}

/* ---------------------------------------------------------------- minimal SMTP client (AUTH PLAIN over TLS) */
type Sock = import("node:net").Socket;
class Conn {
  buf = ""; err: Error | null = null; wake: (() => void) | null = null;
  constructor(public sock: Sock) { this.attach(sock); }
  attach(sock: Sock) {
    this.sock = sock;
    sock.on("data", (d: Buffer) => { this.buf += d.toString("utf8"); this.wake?.(); });
    sock.on("error", (e) => { this.err = e; this.wake?.(); });
  }
  async read(): Promise<number> {
    for (;;) {
      if (this.err) throw this.err;
      const m = /(?:^|\r\n)(\d{3}) [^\r\n]*\r\n/.exec(this.buf);
      if (m) { this.buf = this.buf.slice(m.index + m[0].length); return Number(m[1]); }
      await new Promise<void>((res, rej) => { const t = setTimeout(() => rej(new Error("SMTP timeout")), 15_000); this.wake = () => { clearTimeout(t); res(); }; });
    }
  }
  async cmd(line: string | null, ok: number[]) {
    if (line !== null) this.sock.write(line + "\r\n");
    const code = await this.read();
    if (!ok.includes(code)) throw new Error(`SMTP ${line ? line.split(" ")[0] : "greeting"} -> ${code}`);
  }
}
const addr = (s: string) => (/<([^>]+)>/.exec(s)?.[1] ?? s).replace(/[\r\n<>]/g, "").trim();
const b64 = (s: string) => Buffer.from(s, "utf8").toString("base64");

async function smtpSend(msg: EmailMessage) {
  const net = await import("node:net");
  const tls = await import("node:tls");
  const host = process.env.SMTP_HOST!;
  const port = Number(process.env.SMTP_PORT || 587);
  const from = process.env.EMAIL_FROM!;
  const connected = (s: Sock, ev: string) => new Promise<void>((res, rej) => { s.once(ev, () => res()); s.once("error", rej); });
  let sock: Sock = port === 465 ? tls.connect({ host, port, servername: host }) : net.connect({ host, port });
  await connected(sock, port === 465 ? "secureConnect" : "connect");
  const c = new Conn(sock);
  try {
    await c.cmd(null, [220]);
    await c.cmd("EHLO med-nexus", [250]);
    if (port !== 465) {
      await c.cmd("STARTTLS", [220]);
      sock.removeAllListeners("data");
      sock = tls.connect({ socket: sock, servername: host });
      await connected(sock, "secureConnect");
      c.attach(sock);
      await c.cmd("EHLO med-nexus", [250]);
    }
    if (process.env.SMTP_USER) await c.cmd(`AUTH PLAIN ${b64(`\0${process.env.SMTP_USER}\0${process.env.SMTP_PASS ?? ""}`)}`, [235]);
    await c.cmd(`MAIL FROM:<${addr(from)}>`, [250]);
    await c.cmd(`RCPT TO:<${addr(msg.to)}>`, [250, 251]);
    await c.cmd("DATA", [354]);
    const body = b64(msg.text).replace(/.{76}/g, "$&\r\n");
    const data = [
      `From: ${from.replace(/[\r\n]/g, "")}`, `To: <${addr(msg.to)}>`, `Subject: =?UTF-8?B?${b64(msg.subject)}?=`,
      `Date: ${new Date().toUTCString()}`, "MIME-Version: 1.0", "Content-Type: text/plain; charset=utf-8", "Content-Transfer-Encoding: base64", "", body,
    ].join("\r\n");
    await c.cmd(`${data}\r\n.`, [250]);
    c.sock.write("QUIT\r\n");
  } finally {
    c.sock.end();
  }
}
