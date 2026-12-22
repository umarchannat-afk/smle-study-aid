# Free Hosting Guide — SMLE Study Aid

> **Start here (December 2026): the open edition.** It is the same app as a plain website, so it needs no server, no disk and no card, and each student uses their own free AI allowance. Steps: [`public-edition/README.md`](public-edition/README.md).
>
> The rest of this page is about the full version with accounts, which needs a server that keeps its disk. Those offers have changed since it was written: [Fly.io](https://fly.io/pricing.md) now needs a card, and Railway's free plan is worth about $1 a month. Students can use [Azure for Students](https://azure.microsoft.com/en-us/pricing/offers/students/) ($100 for 12 months, no card). On a shared server all users share the one AI key in its settings, so its daily limit is shared too.

## The Constraint

This app uses **filesystem JSON storage** (`.data/` folder: accounts, lectures, progress,
generation checkpoints). It is *not* a cloud-database app. So you need a host with a
**persistent disk**, not a serverless platform like Vercel/Netlify (their filesystem resets
on every request).

---

## Recommended: Fly.io (Free Tier) — Best balance of free + reliable

**What you get free:** 3 shared VMs (256MB RAM each), 3GB persistent volume, custom domain,
automatic HTTPS, `fly.io` URL your friends can open anywhere.

### Steps

1. Install Fly CLI:
```bash
curl -L https://fly.io/install.sh | sh
```

2. Log in and launch (run from this folder):
```bash
fly auth signup        # or fly auth login
fly launch             # detects Next.js, answers: app name, region, no to Postgres, no to Redis
```

3. Create a persistent volume for `.data/`:
```bash
fly volumes create smle_data --size 3 --region <your-region>
```

4. Set secrets (your keys — never commit them):
```bash
fly secrets set SESSION_SECRET=$(openssl rand -hex 32)
fly secrets set OWNER_EMAIL=you@example.com
fly secrets set AI_PROVIDER=gemini
fly secrets set AI_API_KEY=your-gemini-key
fly secrets set DEMO_MODE=false
```

5. Add the volume mount in `fly.toml` (see `fly.toml.example` in this folder), then deploy:
```bash
fly deploy
```

6. Share the URL with friends:
```
https://<your-app-name>.fly.io
```

**Cold start:** ~2–3 seconds when no one has used it for a while. Fine for study sessions.

---

## Alternative 1: Railway ($5/mo free credit, easiest)

1. Go to https://railway.app → sign up with GitHub
2. "New Project" → "Deploy from GitHub repo" → select this repo
3. Railway auto-detects Next.js. Add a **Volume** (name: `data`, mount path: `/app/.data`)
4. Set environment variables (same as above)
5. Deploy → get a `*.up.railway.app` URL

---

## Alternative 2: Oracle Cloud Always Free (most resources, most setup)

1. Sign up at https://cloud.oracle.com (Always Free tier — no credit card charge)
2. Create an **ARM Ampere A1** VM (4 OCPUs, 24GB RAM — always free)
3. Install Node.js 20, clone this repo, `npm install && npm run build && npm start`
4. Use `pm2` to keep it running: `pm2 start npm --name smle -- start`
5. Open port 3100 in the security list
6. Share `http://<your-vm-ip>:3100` (or set up a free domain + Caddy for HTTPS)

---

## What You Must Configure

| Env var | Where to get it | Required? |
|---|---|---|
| `SESSION_SECRET` | `openssl rand -hex 32` | Yes |
| `OWNER_EMAIL` | Your email (gets free Advanced) | Yes |
| `AI_API_KEY` | https://aistudio.google.com/apikey (free) | Yes for AI features |
| `GROQ_API_KEY` | https://console.groq.com/keys (free) | Optional backup |
| `NEXT_PUBLIC_GOOGLE_IMAGE_ENGINE_ID` | https://programmablesearchengine.google.com | Optional (image search) |

**Your existing `.data/` folder** (34MB of lectures/accounts) can be copied onto the host
to preserve everything your friends already use.

---

## Important Notes

- **Never commit `.env.local`** — it has API keys. Use `fly secrets` or platform env vars.
- **AI usage costs:** Gemini free tier = 20 requests/day for the quality model. If your
  friends use it heavily, add a free Groq key as backup (see `.env.example`).
- **Ollama local fallback** won't work on cloud hosts (no local GPU). Set `AI_FALLBACK=none`
  so failures show a clear message instead of hanging on a missing Ollama.