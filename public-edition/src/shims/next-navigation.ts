/** next/navigation on top of ../location. */
import { useMemo, useSyncExternalStore } from "react";
import { getPlace, go, refresh, subscribe } from "../location";

export class NotFound extends Error {}
export class Redirect extends Error { constructor(public to: string) { super(`redirect to ${to}`); } }
export const notFound = (): never => { throw new NotFound("not found"); };
export const redirect = (to: string): never => { throw new Redirect(to); };

const router = {
  push: (to: string, o?: { scroll?: boolean }) => go(to, o),
  replace: (to: string, o?: { scroll?: boolean }) => go(to, { ...o, replace: true }),
  refresh, back: () => history.back(), forward: () => history.forward(), prefetch: () => undefined,
};
export const useRouter = () => router;
const usePlace = () => useSyncExternalStore(subscribe, getPlace, getPlace);
export const usePathname = () => usePlace().path;
export const useSearchParams = () => { const { query } = usePlace(); return useMemo(() => new URLSearchParams(query), [query]); };
