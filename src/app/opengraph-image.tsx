import { ImageResponse } from "next/og";

// WhatsApp / social preview card (1200×630, PNG, generated at build time; no external assets).
export const alt = "Med Nexus — Your medical lectures. Reimagined.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  const chips = ["Slide-by-slide explanations", "Animated atlas", "MCQs with 2 hints", "Clinical cases", "English + Arabic"];
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "64px 72px", background: "#0a1120", color: "#eef1fa", fontFamily: "sans-serif", position: "relative" }}>
        <div style={{ position: "absolute", top: -260, left: 250, width: 700, height: 520, borderRadius: 9999, background: "rgba(112,70,224,0.35)", filter: "blur(120px)" }} />
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <div style={{ width: 56, height: 56, borderRadius: 16, background: "#7046e0", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 30, fontWeight: 800 }}>M</div>
          <div style={{ fontSize: 34, fontWeight: 700 }}>Med Nexus</div>
          <div style={{ marginLeft: 16, padding: "6px 14px", borderRadius: 999, border: "1px solid #2a3a5a", color: "#a58bff", fontSize: 20 }}>SMLE · Medical school</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
          <div style={{ fontSize: 84, fontWeight: 800, letterSpacing: -3, lineHeight: 1.02 }}>Your medical lectures.</div>
          <div style={{ fontSize: 84, fontWeight: 800, letterSpacing: -3, lineHeight: 1.02, color: "#a58bff" }}>Reimagined.</div>
          <div style={{ fontSize: 28, color: "#95a1bc", maxWidth: 920, lineHeight: 1.4 }}>Clear explanations, interactive visuals, active recall and exam-focused revision — from your own slides.</div>
        </div>
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
          {chips.map((c) => <div key={c} style={{ padding: "10px 18px", borderRadius: 999, background: "#111b2e", border: "1px solid #1f2c45", fontSize: 22 }}>{c}</div>)}
        </div>
      </div>
    ),
    size,
  );
}
