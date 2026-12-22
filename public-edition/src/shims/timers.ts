/**
 * Timers for the AI code. A browser slows a page's own timers down to one a minute while the student uses another
 * tab; timers inside a worker keep their pace, so a guide goes on at full speed in the background.
 */
const code = "const t=new Map();onmessage=({data:[id,ms]})=>{clearTimeout(t.get(id));t.delete(id);if(ms>=0)t.set(id,setTimeout(()=>{t.delete(id);postMessage(id)},ms))}";
const waiting = new Map<number, () => void>();
let last = 0;
let worker: Worker | null = null;
try {
  worker = new Worker(URL.createObjectURL(new Blob([code], { type: "text/javascript" })));
  worker.onmessage = (e: MessageEvent<number>) => { const f = waiting.get(e.data); waiting.delete(e.data); f?.(); };
  worker.onerror = () => { worker = null; };
} catch { /* the page's own timers are used */ }

function start(f: () => void, ms = 0): number {
  if (!worker) return globalThis.setTimeout(f, ms) as unknown as number;
  const id = -++last; // never the id of a normal timer
  waiting.set(id, f);
  worker.postMessage([id, ms]);
  return id;
}
function stop(id?: number) {
  if (id === undefined || id >= 0) return globalThis.clearTimeout(id);
  if (waiting.delete(id)) worker?.postMessage([id, -1]);
}
export { start as setTimeout, stop as clearTimeout };
