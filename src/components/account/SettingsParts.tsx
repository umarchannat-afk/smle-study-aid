"use client";
/** Building blocks of a settings page, and the "look and feel" section. */
import { useEffect, useId, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { getPrefs, setPrefs } from "@/lib/prefs";

export function Section({ id, kicker, title, children, aside }: { id: string; kicker: string; title: string; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="card scroll-mt-20 p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="card-tab">{kicker}</p>
          <h2 id={`${id}-h`} className="mt-1 text-2xl font-bold">{title}</h2>
        </div>
        {aside}
      </div>
      <div className="mt-5">{children}</div>
    </section>
  );
}

export function Switch({ checked, onChange, label, hint, testid }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string; testid?: string }) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-4 py-3">
      <div>
        <p id={`${id}-l`} className="font-semibold">{label}</p>
        {hint && <p id={`${id}-h`} className="text-[13.5px] text-muted">{hint}</p>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={`${id}-l`}
        aria-describedby={hint ? `${id}-h` : undefined}
        onClick={() => onChange(!checked)}
        data-testid={testid}
        className="relative inline-flex h-11 w-[60px] shrink-0 items-center rounded-full"
      >
        <span className={`absolute inset-x-0 top-1/2 h-7 -translate-y-1/2 rounded-full border-[1.5px] transition-colors ${checked ? "border-teal bg-teal" : "border-line bg-sunken"}`} />
        <span className={`relative ml-1 size-5 rounded-full bg-surface shadow transition-transform ${checked ? "translate-x-[30px]" : ""}`} />
      </button>
    </div>
  );
}

/** Theme, motion and sound: saved in this browser. */
export function Appearance({ kicker }: { kicker: string }) {
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [reduceMotion, setReduceMotion] = useState(false);
  const [sound, setSound] = useState(false);
  useEffect(() => {
    const pr = getPrefs();
    setTheme(document.documentElement.dataset.theme === "dark" ? "dark" : "light");
    setReduceMotion(!!pr.reduceMotion);
    setSound(!!pr.sound);
  }, []);
  return (
    <Section id="appearance" kicker={kicker} title="Look and feel">
      <div role="radiogroup" aria-label="Theme" className="grid max-w-sm grid-cols-2 gap-2">
        {(["light", "dark"] as const).map((t) => (
          <button
            key={t}
            type="button"
            role="radio"
            aria-checked={theme === t}
            onClick={() => {
              setTheme(t);
              setPrefs({ theme: t });
            }}
            className="option !items-center"
            data-state={theme === t ? "selected" : undefined}
            data-testid={`theme-${t}`}
          >
            {t === "light" ? <Sun size={17} aria-hidden /> : <Moon size={17} aria-hidden />}
            <span className="font-semibold capitalize">{t}</span>
          </button>
        ))}
      </div>
      <div className="mt-3 divide-y divide-line">
        <Switch
          label="Reduce motion"
          hint="Stops looping animations and transitions. Your device's reduce-motion setting is always respected too."
          checked={reduceMotion}
          onChange={(v) => {
            setReduceMotion(v);
            setPrefs({ reduceMotion: v });
          }}
          testid="pref-reduce-motion"
        />
        <Switch
          label="Sound effects"
          hint="Off by default. Saved on this device for future use; the current activities are silent."
          checked={sound}
          onChange={(v) => {
            setSound(v);
            setPrefs({ sound: v });
          }}
          testid="pref-sound"
        />
      </div>
      <p className="mt-2 text-xs text-muted">Appearance settings are saved in this browser.</p>
    </Section>
  );
}
