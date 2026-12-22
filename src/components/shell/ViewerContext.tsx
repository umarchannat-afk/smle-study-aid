"use client";
import { createContext, useContext, useEffect } from "react";
import type { PublicUser } from "@/lib/auth/session";
import { initProgress } from "@/lib/progress/client";
import type { Feature } from "@/config/plans";

const Ctx = createContext<PublicUser | null>(null);
export function ViewerProvider({ user, children }: { user: PublicUser | null; children: React.ReactNode }) {
  useEffect(() => { void initProgress(user?.id ?? "anon"); }, [user?.id]);
  return <Ctx.Provider value={user}>{children}</Ctx.Provider>;
}
export const useViewer = () => useContext(Ctx);
/** UI hint only — the server enforces every entitlement independently. */
export function useCan(f: Feature) {
  const u = useContext(Ctx);
  return !!u && u.features.includes(f);
}
/** Whether this account may upload new lectures (UI hint; the server enforces it). */
export const useCanUpload = () => !!useContext(Ctx)?.canUpload;
/** Renders its children only for accounts that may upload. */
export function UploadOnly({ children }: { children: React.ReactNode }) {
  return useCanUpload() ? <>{children}</> : null;
}
