/** The whole library is in the memory of one page. Two tabs would overwrite each other, so only one works at a time. */
import { handOver, stopSaving } from "./storage";

const NAME = "med-nexus";
const TAKE = "mn:take-over";
const line = new BroadcastChannel(NAME);
let mine = false;

/** Asks for the lock and keeps it until the page is closed. */
const take = (options: LockOptions) => new Promise<boolean>((answer) => {
  navigator.locks.request(NAME, options, (lock) => {
    mine = !!lock;
    answer(mine);
    return lock ? new Promise<never>(() => undefined) : undefined;
  }).catch(() => {
    answer(false);
    if (!mine) return;
    stopSaving(); // another tab stopped waiting for this one
    location.reload();
  });
});
line.onmessage = async (e: MessageEvent<string>) => {
  if (e.data !== "give" || !mine) return;
  await handOver();
  location.reload(); // ends everything that runs here and frees the lock
};

/** True when this tab may work with the library. */
export async function onlyTab(): Promise<boolean> {
  if (await take({ ifAvailable: true })) return true;
  if (!sessionStorage.getItem(TAKE)) return false;
  sessionStorage.removeItem(TAKE);
  line.postMessage("give");
  const patience = new AbortController();
  const late = setTimeout(() => patience.abort(), 5000); // a sleeping tab does not answer
  const given = await take({ signal: patience.signal });
  clearTimeout(late);
  return given || take({ steal: true });
}
export function useThisTab() {
  sessionStorage.setItem(TAKE, "1");
  location.reload();
}
