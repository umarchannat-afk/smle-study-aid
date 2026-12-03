> **Permanent $0 host prepared:** see [`deploy/oracle/README.md`](deploy/oracle/README.md) for the Oracle Cloud Always Free VM, reserved HTTPS hostname, backups and systemd restart setup. This page remains the temporary Mac + Cloudflare Tunnel fallback.

# Hosting the free colleague promotion

## Live now

**https://would-sounds-careful-million.trycloudflare.com** (temporary; run the script for the current link)

This is a stopgap, not the permanent deployment. The app runs in production mode on this Mac (`next start`, port 3100) and Cloudflare Tunnel publishes it over HTTPS. Quick-tunnel URLs are not guaranteed and change whenever the tunnel restarts; the Mac must stay awake. Nothing is uploaded to a cloud host: accounts, lectures, progress and AI keys stay in `.data/` and `.env.local` on the Mac.

Every account created while the promotion is active receives **Advanced** features (flashcards, QBank, clinical cases, mock exams, SMLE hub) until **16 December 2026**. No card and no payment are involved. After that date the promotion switches itself off and accounts fall back to their normal plan.

## Keep it online

The Mac must stay awake and online. The link changes whenever the tunnel restarts.

```bash
# start (or restart) the app + tunnel, prints the current public link
bash scripts/host-promo.sh

# stop both
bash scripts/host-promo.sh --stop
```

Logs: `.data/host.log` (app) and `.data/tunnel.log` (tunnel).

## Promotion settings

`.env.production.local` (never committed):

```
PROMO_PLAN=advanced        # basic | advanced | lifetime
PROMO_UNTIL=2026-12-16T23:59:00Z
```

Remove or change those values and restart to end or extend the promotion. The entitlement is computed on the server, so no subscriptions or plan rows are written.

## Limits worth knowing

- **AI quota is shared.** All colleagues use the same free Gemini key. Heavy parallel use hits the daily free limit; the Mac's local Ollama model is the fallback and is slower. A free Groq key in `.env.local` (`GROQ_API_KEY`) and ticking *free plan* in Settings adds capacity.
- **Anyone with the link can create an account** while the promotion runs. Share it only with the intended group.
- **Cloudflare quick tunnels** are for temporary sharing. For an address that survives reboots and sleep, deploy to a host with a persistent disk (Fly.io, Railway) as described in the project README, or use a named Cloudflare Tunnel on your own domain.
- If this Mac itself cannot open the `trycloudflare.com` link, its DNS resolver is lagging. Other devices/networks normally resolve it; switching the Mac to `1.1.1.1` or waiting a few minutes fixes it.