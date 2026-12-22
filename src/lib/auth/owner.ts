import "server-only";
import type { User } from "../db/store";
import { emailConfigured } from "../email";

/** The owner identity is configured by the server operator, never by a client claim. */
export function isOwnerUser(user: User) {
  // Local development always honours OWNER_EMAIL. A production host must opt in explicitly
  // with OWNER_GRANT=true, so deploying the app never silently creates an owner account.
  if (process.env.NODE_ENV !== "development" && process.env.OWNER_GRANT !== "true") return false;
  const ownerEmail = process.env.OWNER_EMAIL?.trim().toLowerCase();
  if (!ownerEmail || user.demo || user.email.toLowerCase() !== ownerEmail) return false;
  // Anyone can type an address at sign-up. Where email works, the owner must have proved this one is theirs.
  return !emailConfigured() || !!user.emailVerifiedAt;
}
