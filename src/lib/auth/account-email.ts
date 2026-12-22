import "server-only";
import type { User } from "../db/store";
import { sendEmail, siteOrigin } from "../email";
import { issueEmailToken } from "./email-tokens";
import { logEvent } from "../log";

/** Sends the verification email. Returns false if email is disabled or no trusted site URL is configured. */
export async function sendVerificationEmail(user: Pick<User, "id" | "email" | "name">, req: Request) {
  const origin = siteOrigin(req);
  if (!origin) { logEvent("warn", "email.no_site_url", { note: "set NEXT_PUBLIC_SITE_URL to send account emails" }); return false; }
  const link = `${origin}/api/auth/verify?token=${issueEmailToken(user.id, "verify")}`;
  return sendEmail({
    to: user.email,
    subject: "Confirm your Med Nexus email",
    text: `Hello ${user.name.split(" ")[0]},\n\nConfirm your email address for Med Nexus by opening this link (valid for 24 hours):\n\n${link}\n\nIf you did not create an account, ignore this email.`,
  });
}

export async function sendResetEmail(user: Pick<User, "id" | "email" | "name">, req: Request) {
  const origin = siteOrigin(req);
  if (!origin) { logEvent("warn", "email.no_site_url", { note: "set NEXT_PUBLIC_SITE_URL to send account emails" }); return false; }
  const link = `${origin}/reset-password?token=${issueEmailToken(user.id, "reset")}`;
  return sendEmail({
    to: user.email,
    subject: "Reset your Med Nexus password",
    text: `Hello ${user.name.split(" ")[0]},\n\nSomeone asked to reset the password for this email on Med Nexus. Open this link within 1 hour to choose a new password:\n\n${link}\n\nIf it was not you, ignore this email; your password stays the same.`,
  });
}
