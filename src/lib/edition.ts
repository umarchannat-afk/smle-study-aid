/**
 * Two editions are built from the same code:
 * - the server app (npm run dev / start), and
 * - the "open" edition (public-edition/): a free static website without a server or accounts, where every
 *   student uses their own free AI key and everything is kept in their own browser.
 */
export const OPEN_EDITION = process.env.NEXT_PUBLIC_EDITION === "open";
/** Address of a file from /public. The open edition can live in a sub-folder of a website. */
export const asset = (file: string) => (OPEN_EDITION && typeof document !== "undefined" ? new URL(`.${file}`, document.baseURI).href : file);
