# Med Nexus, open edition

The same app without a server: plain files that any free website host can serve. Every student uses their own free Google AI allowance, so there is no shared limit that one busy day could use up, and running the site costs nothing.

- `npm run build:public` writes the website into `public-edition/site` (about 4 MB).
- `npm run build:public -- --serve` does the same and opens it for a try on <http://localhost:4173>.

## Put it online

1. On GitHub, create a new **public** repository, for example `med-nexus`.
2. Put everything from `public-edition/site` into it (`git push`; the GitHub website takes only 100 files at a time).
3. Repository → Settings → Pages → Branch `main`, folder `/ (root)` → Save.
4. After about a minute it is at `https://<your GitHub name>.github.io/med-nexus/`. All addresses in the site are relative, so any other name or host works too; only the link preview needs to know the address: `SITE_URL=https://…/ npm run build:public`.

To update it, build again and push the new files. Students get the new version the next time they open the page.

## What is different from the server edition

| | Server edition (`npm run dev`) | Open edition |
|---|---|---|
| Lectures, guides, answers | `.data/` on the computer that runs it | the student's own browser (IndexedDB) |
| AI | your key in `.env.local`, plus Groq, OpenRouter and Ollama | each student's own free Google key, kept in their browser and sent only to Google |
| Accounts, admin, prices, e-mail | yes | none |
| Prepared course lectures | on your computer | never included |
| Mac voices, sign-in, iPad over Wi-Fi | yes | not needed: it is a website |

Both editions read and write the same `.mednexus` guide files ("Share with classmates").

## How it works

The build takes the pages, components and AI code from `src/` as they are. Only what needs a server is swapped (the lists are at the top of `build.mjs`):

- `src/api.ts` answers the app's own `/api/…` requests inside the page by calling the same route code.
- `src/storage.ts` is the file system: files are in memory and saved to IndexedDB.
- `src/shims/` stands in for Next.js, Node and the sign-in (there is one user, the student).
- `src/tab.ts` lets only one tab work at a time, so two tabs cannot overwrite each other.
- `src/key.ts` checks, saves and removes the student's key. `src/backup.ts` makes and opens backups.
- `sw.js` keeps the site working offline.

`src/lib/edition.ts` gives `OPEN_EDITION` for the few places in shared code that must know.

## Rules

- **Nothing private in the site.** The build stops if a file from `content/`, `.data/`, `.env*`, `public/lecture-assets` or the demo lectures would be included. Do not weaken that check.
- Never put an API key into the build, and never offer several keys or accounts of one provider to get round its limits: that breaks the provider's terms.
- A new outside address must be added to the security policy in `index.html` **and** to `src/pages/Privacy.tsx`.
- `npm run typecheck` checks both editions. `tests/unit/open-edition.test.ts` checks the file system, paths and hashes against Node's own.

## Limits to know

- "Free for everyone" rests on [Google's free plan](https://ai.google.dev/gemini-api/docs/rate-limits). Google can change it at any time. The free models are listed in `src/lib/ai/registry.ts`.
- Google's [terms](https://ai.google.dev/gemini-api/terms): 18 or older, the free plan is not for users in the EEA, the UK or Switzerland, and Google may use what is sent to improve its products.
- Safari can delete what a website saved after 7 days without a visit. The app asks iPhone and iPad users to add it to the Home Screen, and Settings has a backup button.
- [GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) allows about 100 GB a month, which is about 25,000 first visits, and is not for selling things.
- Tested in Chrome with pretend AI answers. Not yet tested with a real key, in Safari or Firefox, or on a real phone.
