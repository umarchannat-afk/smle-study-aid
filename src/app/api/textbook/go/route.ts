import { NextResponse } from "next/server";
import { getViewer } from "@/lib/auth/session";

/**
 * "Open the article": finds the first matching article on a free medical reference site and
 * redirects straight to it. No AI. If nothing is found (or the site is slow), it falls back to
 * that site's search page, so the link always lands somewhere useful.
 */
const e = encodeURIComponent;
const UA = { "user-agent": "MedNexusStudyAid/1.0 (educational; links students to references)", accept: "text/html,application/json" };
const cache = new Map<string, { url: string; until: number }>();

async function text(url: string): Promise<string> {
  const r = await fetch(url, { headers: UA, redirect: "follow", signal: AbortSignal.timeout(6000) });
  if (!r.ok) throw new Error(String(r.status));
  return r.text();
}

/**
 * NCBI Bookshelf / StatPearls through NCBI's official E-utilities API (search pages block automated requests).
 * PubMed indexes every Bookshelf chapter; its summary carries the chapter's NBK accession -> direct chapter URL.
 */
const EUTILS = "https://eutils.ncbi.nlm.nih.gov/entrez/eutils";
async function chapter(q: string, statpearls: boolean): Promise<string | null> {
  const scope = statpearls ? "statpearls[book]" : '"books and documents"[filter]';
  for (const term of [`${q}[Title] AND ${scope}`, `${q} AND ${scope}`]) {
    const s = JSON.parse(await text(`${EUTILS}/esearch.fcgi?db=pubmed&retmode=json&retmax=1&sort=relevance&tool=mednexus&term=${e(term)}`)) as { esearchresult?: { idlist?: string[] } };
    const id = s.esearchresult?.idlist?.[0];
    if (!id) continue;
    const sum = JSON.parse(await text(`${EUTILS}/esummary.fcgi?db=pubmed&retmode=json&tool=mednexus&id=${id}`)) as { result?: Record<string, { articleids?: { idtype: string; value: string }[] }> };
    const nbk = sum.result?.[id]?.articleids?.find((a) => a.idtype === "bookaccession")?.value;
    return nbk ? `https://www.ncbi.nlm.nih.gov/books/${nbk}/` : `https://pubmed.ncbi.nlm.nih.gov/${id}/`;
  }
  return null;
}

const RESOLVERS: Record<string, { find: (q: string) => Promise<string | null>; search: (q: string) => string }> = {
  statpearls: { find: (q) => chapter(q, true), search: (q) => `https://www.ncbi.nlm.nih.gov/books/?term=${e(`${q} StatPearls`)}` },
  bookshelf: { find: (q) => chapter(q, false), search: (q) => `https://www.ncbi.nlm.nih.gov/books/?term=${e(q)}` },
  wikipedia: {
    find: async (q) => {
      const j = JSON.parse(await text(`https://en.wikipedia.org/w/api.php?action=opensearch&search=${e(q)}&limit=1&namespace=0&format=json`)) as [string, string[], string[], string[]];
      return j[3]?.[0] ?? null;
    },
    search: (q) => `https://en.wikipedia.org/w/index.php?search=${e(q)}`,
  },
  radiopaedia: {
    find: async (q) => { const m = (await text(`https://radiopaedia.org/search?q=${e(q)}&scope=articles`)).match(/href="(\/articles\/[a-z0-9-]+)(?:\?[^"]*)?"/); return m ? `https://radiopaedia.org${m[1]}` : null; },
    search: (q) => `https://radiopaedia.org/search?q=${e(q)}&scope=articles`,
  },
};

/** Try the full phrase, then shorter versions (the disease alone usually has its own article). */
function variants(q: string): string[] {
  const words = q.split(/\s+/).filter(Boolean);
  const out = [q];
  if (words.length > 4) out.push(words.slice(0, 4).join(" "));
  if (words.length > 2) out.push(words.slice(0, 2).join(" "));
  return [...new Set(out)];
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const site = url.searchParams.get("site") ?? "";
  const q = (url.searchParams.get("q") ?? "").replace(/\s+/g, " ").trim().slice(0, 120);
  const r = RESOLVERS[site];
  if (!r || !q) return NextResponse.redirect("https://www.ncbi.nlm.nih.gov/books/", 302);
  if (!(await getViewer())) return NextResponse.redirect(r.search(q), 302); // signed-out visitors just get the search page
  const key = `${site}|${q.toLowerCase()}`;
  const hit = cache.get(key);
  if (hit && hit.until > Date.now()) return NextResponse.redirect(hit.url, 302);
  let found: string | null = null;
  for (const v of variants(q)) {
    try { found = await r.find(v); } catch { found = null; }
    if (found) break;
  }
  const dest = found ?? r.search(q);
  if (cache.size > 500) cache.delete(cache.keys().next().value!);
  cache.set(key, { url: dest, until: Date.now() + (found ? 7 * 86400000 : 3600000) });
  return NextResponse.redirect(dest, 302);
}
