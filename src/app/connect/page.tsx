/** Open the app on an iPad (or another device on the same Wi-Fi): addresses, QR code, troubleshooting. */
import type { Metadata } from "next";
import QRCode from "qrcode";
import { headers } from "next/headers";
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { lanAddresses, bonjourName } = require("@/lib/network.cjs") as { lanAddresses: () => string[]; bonjourName: () => string | null };

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Open on iPad" };

export default async function ConnectPage() {
  const host = (await headers()).get("host") ?? "localhost:3100";
  const port = host.split(":")[1] ?? "3100";
  const ips = lanAddresses();
  const name = bonjourName();
  const urls = ips.map((ip) => `http://${ip}:${port}`);
  const main = urls[0];
  const qr = main ? await QRCode.toString(main, { type: "svg", margin: 1, width: 260 }) : null;
  return (
    <main className="mx-auto max-w-2xl space-y-5 px-4 py-8" data-testid="connect-page">
      <h1 className="text-3xl font-bold">Open Med Nexus SMLE Aid on your iPad</h1>
      <p className="text-muted">Your iPad and this Mac must be on the same Wi-Fi. The app keeps running on the Mac; the iPad uses the same account, lectures and progress.</p>
      {main ? (
        <section className="card flex flex-wrap items-center gap-6 p-5">
          {qr && <div className="rounded-xl bg-white p-2" aria-label="QR code for the iPad address" dangerouslySetInnerHTML={{ __html: qr }} />}
          <div className="space-y-2">
            <p className="text-sm text-muted">Scan with the iPad Camera, or type in Safari:</p>
            <p className="font-mono text-xl font-bold" data-testid="ipad-url">{main}</p>
            {urls.slice(1).map((u) => <p key={u} className="font-mono text-sm">{u}</p>)}
            {name && <p className="text-sm">Name that survives address changes (try it if the number changes): <span className="font-mono">http://{name}:{port}</span></p>}
          </div>
        </section>
      ) : (
        <p className="card p-5 text-bad">This Mac has no local-network address right now. Connect it to Wi-Fi, then reload this page.</p>
      )}
      <section className="card space-y-2 p-5 text-sm">
        <h2 className="text-lg font-bold">Add it to the Home Screen</h2>
        <p>In Safari on the iPad: open the address above → tap Share → <strong>Add to Home Screen</strong> → Add. It opens full-screen like an app.</p>
        <h2 className="pt-2 text-lg font-bold">If the iPad cannot connect</h2>
        <ul className="list-disc space-y-1 ps-5">
          <li>Both devices on the same Wi-Fi (not a guest network — guest networks often block devices from seeing each other).</li>
          <li>Mac firewall: System Settings → Network → Firewall → Options → allow incoming connections for “node” (do not turn the firewall off).</li>
          <li>The Mac address can change after a restart: open this page again (or look at the launcher window) for the current address.</li>
          <li>Keep the launcher window open on the Mac and the Mac awake while studying.</li>
        </ul>
        <p className="text-muted">Only devices on your Wi-Fi can reach the app; it is not on the internet. Ollama and AI keys stay on the Mac — the iPad talks only to the app.</p>
      </section>
    </main>
  );
}
