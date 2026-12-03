# SMLE Study Aid — Oracle Cloud Always Free deployment

This is the $0/month production host for the existing app. It runs the app unchanged on one
Oracle Ampere A1 VM, with a reserved public IPv4, Caddy automatic HTTPS, systemd restarts,
daily backups and local Ollama fallback. No Mac, tunnel, Vercel or Supabase is involved.

## Cost boundary

| Resource | Always Free allowance (current) | This deployment |
| --- | --- | --- |
| Ampere A1 compute | 2 OCPU / 12 GB total, 1,500 OCPU-hours + 9,000 GB-hours/month | 1 VM: 2 OCPU / 12 GB |
| Block volume | 200 GB total, 5 backups | 100 GB boot volume |
| Outbound transfer | 10 TB/month | normal study traffic |
| Public IPv4 | reserved IP free while attached | 1 reserved IP |
| HTTPS certificate | Let's Encrypt via Caddy | free |
| DNS | DuckDNS subdomain | free, no domain purchase |
| AI | Gemini free tier + local Ollama 3B fallback | $0; paid models refused |

**Do not upgrade the Oracle account.** Do not create paid shapes, additional block volumes
beyond 200 GB, load balancers, or a second Always Free account. The deployment uses only
Always Free-eligible resources.

## Already prepared on the Mac

- Original full backup (local only): `~/Desktop/SMLE-ORACLE-BACKUP-2026-12-03/smle-full-pre-oracle.tar.gz`
  (SHA-256 `750d705553a17ff4953a48069c52123954fa7342db4ee8bd1fe180cf1536ca3e`).
  **Do not share or upload this archive**: it contains `.env.local` and the private SSH key.
- Sanitized copy for the VM: `smle-full-pre-oracle-safe.tar.gz` in the same folder
  (SHA-256 `187ed2d568755655702a42ede4e7b588f8649564df4f2964bb9a8f4eb752505f`), with the
  private key and `.data/bin` removed. `deploy.sh` uses this copy automatically.
- Database copy: `db.json` + `jobs.json` in the same folder, verified as valid JSON.
- SSH key pair: `.data/deploy/oracle_ed25519` (private) and `.data/deploy/oracle_ed25519.pub`.
- `bootstrap.sh`, `deploy.sh`, `preflight.sh`, `verify.sh` in this directory.

### Public key to paste into Oracle

```
ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAICXjQAurLc4CbSsrKW5iqEkBlW1PzSUJ8ATd/iIIpxcv smle-oracle-2026
```

Never upload or send the private key.

## Step 1 — Create the Oracle Cloud account

1. Open <https://signup.oraclecloud.com> (or <https://www.oracle.com/cloud/free/> → Start for free).
2. Country: your country of residence. Enter your legal name and an email you control.
3. Open the verification email from Oracle and click the link (valid 30 minutes).
4. Set a password and a **cloud account name** (for example `smle-study-aid`).
   This name cannot be changed later.
5. **Home region: Saudi Arabia Central (Riyadh) — `me-riyadh-1`.**
   A newer region is more likely to have Ampere capacity. The home region cannot be changed.
   (Jeddah `me-jeddah-1` is the alternative if you prefer; capacity may be tighter.)
6. Account type: **Individual**. Enter your real address and mobile number; complete SMS.
7. Add a credit/debit card for identity verification. Oracle may place a temporary ~$1
   authorization hold, released by your bank. **You are not charged and you must not upgrade.**
   Prepaid/virtual cards are usually rejected.
8. Submit and wait for the “your account is ready” email (usually minutes, sometimes hours).
9. Sign in to <https://cloud.oracle.com>. Confirm the **Always Free** badge is visible.
   Do not click “Upgrade to Pay As You Go”.

## Step 2 — Create the VM

1. Menu → **Compute → Instances → Create instance**.
2. Name: `smle-prod`. Compartment: the default/root compartment.
3. Placement: the available availability domain (Riyadh has one).
4. Image: **Canonical Ubuntu 24.04** (aarch64/ARM).
5. Shape: **Ampere → VM.Standard.A1.Flex**.
   - OCPUs: **2**
   - Memory: **12 GB**
   These are the current maximum Always Free A1 values (Oracle halved the old 4/24 allowance in 2026).
6. Boot volume: **100 GB** (within the 200 GB free total; leaves headroom for backups).
7. Networking: accept the VCN wizard defaults; **public subnet**; **assign a public IPv4**.
8. SSH keys: choose **Paste public keys** and paste the key above.
9. Create. If you see **“Out of host capacity”**, wait and retry later. Do not upgrade.

## Step 3 — Make the IP permanent

1. Menu → **Networking → IP management → Reserved public IPs → Reserve public IP**.
   Name it `smle-ip`.
2. Open the instance → **Attached VNICs** → click the VNIC → **IPv4 Addresses**.
3. Edit the ephemeral public IP → Public IP type **No public IP** → Update.
4. **Assign public IPv4 address** → **Reserved** → select `smle-ip` → Assign.
5. Copy the reserved IP. This is the `HOST` for deployment and the DuckDNS target.

## Step 4 — Open the firewall

In **Networking → Virtual Cloud Networks → your VCN → Security Lists → Default Security List**:

| Direction | Source | Protocol | Destination port |
| --- | --- | --- | --- |
| Ingress | `0.0.0.0/0` | TCP | 80 |
| Ingress | `0.0.0.0/0` | TCP | 443 |
| Ingress | your current public IP `/32` | TCP | 22 |

Egress: allow all (default). Do not expose port 3100.

## Step 5 — Free stable hostname (DuckDNS)

1. Open <https://www.duckdns.org> and sign in with Google/GitHub/Reddit.
2. Create a subdomain, e.g. `smle-umar-2026` → `smle-umar-2026.duckdns.org`.
3. Set **current ip** to the reserved Oracle IP and click **update ip**.
4. Verify from your Mac:

```bash
dig +short smle-umar-2026.duckdns.org
# must print the reserved Oracle IP
```

No token is needed because the Oracle IP is reserved. Caddy obtains a free Let's Encrypt
certificate for this hostname on first start. If DuckDNS is unavailable, the fallback is
`<ip-with-dashes>.sslip.io` (no account, but Let's Encrypt rate limits are shared).

## Step 6 — Send me these three facts

- Reserved public IP: `________________`
- SSH username: `ubuntu` (Ubuntu images use `ubuntu`; use `opc` only if that is what Oracle shows)
- DuckDNS hostname: `________________.duckdns.org`

Do **not** send your Oracle password, card details, private key, or DuckDNS token.

## What I do next

1. SSH in with the prepared key and run `bootstrap.sh` (Node 22, Caddy, Ollama, swap,
   firewall, systemd units, daily backups, health timer).
2. Run `deploy.sh` to upload the current app and `.data` (accounts, subscriptions, 735 files,
   lecture progress, AI quota/checkpoints, jobs).
3. Verify counts and checksums against the Mac backup.
4. Test signup/login, owner admin, promo entitlement, AI generation, Arabic, and two
   simultaneous student generations.
5. Run the iPad WebKit suite against the public HTTPS URL.
6. Kill the app process and confirm systemd restarts it; reboot the VM and confirm app +
   Caddy return automatically.
7. Stop all Mac services/tunnel, then verify the public URL still serves and generation works.
8. Give you the final signup link.

## Commands (for reference)

```bash
cd '/Users/umar/Desktop/SMLE-Study-Aid-Final v2 copy'

HOST=203.0.113.10
PUBLIC_HOST=smle-umar-2026.duckdns.org
ACME_EMAIL=umarchannat@gmail.com

ssh -i .data/deploy/oracle_ed25519 ubuntu@"$HOST" \
  "sudo PUBLIC_HOST='$PUBLIC_HOST' ACME_EMAIL='$ACME_EMAIL' bash -s" \
  < deploy/oracle/bootstrap.sh

HOST="$HOST" PUBLIC_HOST="$PUBLIC_HOST" ./deploy/oracle/deploy.sh
HOST="$HOST" PUBLIC_HOST="$PUBLIC_HOST" ./deploy/oracle/preflight.sh
HOST="$HOST" PUBLIC_HOST="$PUBLIC_HOST" ./deploy/oracle/verify.sh
```

## Known gaps that this migration does not invent

- **Email verification and password reset do not exist in the current code.** There is no
  flow to preserve. Adding either needs an email provider and new code; I will not claim they
  are present. Signup, login, sessions and owner privileges are preserved.
- **Server-side Mac voice fallback is not available on Linux.** The app's primary voice path is
  the browser's Web Speech API, which works on iPad Safari. `/api/tts` will report no server
  voices on the VM; the “Mac voices” option is unavailable. All narration still works through
  the device's installed voices. Installing a Linux TTS engine would be a new feature.
- **Billing is demonstration-only.** There is no live Stripe/PayPal checkout and no paid
  provider configured, so no card can be charged. Subscription records, plan gates and promo
  entitlements are preserved. Commercial purchases are effectively disabled.
- **Oracle capacity is not guaranteed.** If A1 cannot be provisioned, do not upgrade; retry
  later or keep the current tunnel temporarily. The AMD micro free shapes (1 GB) cannot build
  and run this app plus a generation worker reliably.

## Rollback

The Mac app and data are untouched. To roll back, stop the VM services and restart the Mac
production server. The pre-migration archive is independent of the VM.