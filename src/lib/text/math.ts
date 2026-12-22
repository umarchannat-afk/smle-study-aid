/** Readable symbols for LaTeX that models sometimes emit ("$\alpha$-1,6" → "α-1,6"). Plain text is left unchanged. */
const CMD: Record<string, string> = {
  alpha: "α", beta: "β", gamma: "γ", delta: "δ", Delta: "Δ", epsilon: "ε", kappa: "κ", lambda: "λ", mu: "μ", pi: "π", sigma: "σ", tau: "τ", omega: "ω", Omega: "Ω", theta: "θ", phi: "φ", chi: "χ", psi: "ψ", rho: "ρ", eta: "η", zeta: "ζ", nu: "ν", xi: "ξ",
  rightarrow: "→", to: "→", longrightarrow: "→", leftarrow: "←", leftrightarrow: "↔", rightleftharpoons: "⇌", uparrow: "↑", downarrow: "↓", Rightarrow: "⇒",
  times: "×", cdot: "·", pm: "±", leq: "≤", le: "≤", geq: "≥", ge: "≥", neq: "≠", approx: "≈", infty: "∞", circ: "°", degree: "°", sim: "~", propto: "∝",
};
const SUP: Record<string, string> = { "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹", "+": "⁺", "-": "⁻", n: "ⁿ" };
const SUB: Record<string, string> = { "0": "₀", "1": "₁", "2": "₂", "3": "₃", "4": "₄", "5": "₅", "6": "₆", "7": "₇", "8": "₈", "9": "₉", "+": "₊", "-": "₋" };
const map = (s: string, t: Record<string, string>) => ([...s].every((c) => t[c]) ? [...s].map((c) => t[c]).join("") : null);
function inner(m: string) {
  return m
    .replace(/\\(?:text|mathrm|mathbf|textbf|mathit|operatorname)\{([^{}]*)\}/g, "$1")
    .replace(/\\frac\{([^{}]*)\}\{([^{}]*)\}/g, "$1/$2")
    .replace(/\\([A-Za-z]+)/g, (all, c: string) => CMD[c] ?? all)
    .replace(/\^\{([^{}]*)\}|\^([0-9+\-n])/g, (all, a?: string, b?: string) => map(a ?? b ?? "", SUP) ?? `^${a ?? b}`)
    .replace(/_\{([^{}]*)\}|_([0-9+\-])/g, (all, a?: string, b?: string) => map(a ?? b ?? "", SUB) ?? (a ?? b ?? ""))
    .replace(/\\[,;:! ]/g, " ")
    .replace(/[{}]/g, "");
}
export function cleanMath(s: string): string {
  if (!s) return s;
  // A model sometimes separates bullets with HTML breaks; the tutor renders Markdown, so make them newlines.
  const br = s.replace(/\s*<br\s*\/?>\s*(<br\s*\/?>\s*)?/gi, "\n");
  if (!br.includes("$") && !br.includes("\\")) return br;
  return br
    .replace(/\$\$([^$]{1,200})\$\$|\$([^$\n]{1,80})\$|\\\(([^)]{1,80})\\\)/g, (all, a?: string, b?: string, c?: string) => {
      const m = a ?? b ?? c ?? "";
      return /[\\^_{}]/.test(m) || /^[A-Za-z]$/.test(m.trim()) ? inner(m) : all; // "$5" stays money, "$\alpha$" becomes α
    })
    .replace(/\\(alpha|beta|gamma|delta|Delta|mu|pi|sigma|rightarrow|leftarrow|rightleftharpoons|times|pm|leq|geq|approx)\b/g, (_, c: string) => CMD[c]);
}
