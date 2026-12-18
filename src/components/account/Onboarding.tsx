"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, Info, Loader2, Plus, X } from "lucide-react";
import { setPrefs } from "@/lib/prefs";

export type OnboardingProfile = {
  country?: string;
  university?: string;
  program?: string;
  year?: number;
  semester?: number;
  subjects?: string[];
  goals?: string[];
  language?: "en" | "ar-en";
  onboarded?: boolean;
};

const COUNTRIES = ["Saudi Arabia", "United Arab Emirates", "Kuwait", "Qatar", "Bahrain", "Oman", "Egypt", "Jordan", "Sudan", "Yemen", "Pakistan", "India"];
const UNIVERSITIES = ["Batterjee Medical College", "King Abdulaziz University", "King Saud University", "Umm Al-Qura University", "Alfaisal University", "Ibn Sina National College"];
const PROGRAMS = ["MBBS", "Dentistry", "Pharmacy", "Nursing"];
const SUBJECTS = ["Anatomy", "Physiology", "Biochemistry", "Histology", "Microbiology", "Pathology", "Pharmacology", "Immunology", "Parasitology", "Community Medicine"];
const GOALS = [
  { id: "Block exams", note: "End-of-block written exams" },
  { id: "OSPE", note: "Objective structured practical exams" },
  { id: "SMLE", note: "Saudi Medical Licensing Exam" },
  { id: "USMLE", note: "United States Medical Licensing Exam" },
];
const OTHER = "__other";
const STEPS = ["Where you study", "Year & semester", "Current subjects", "Goals & language"] as const;

function pick(list: string[], value?: string) {
  if (!value) return { sel: "", other: "" };
  return list.includes(value) ? { sel: value, other: "" } : { sel: OTHER, other: value };
}

function Radio({ name, value, checked, onChange, children, testid, compact }: { name: string; value: string; checked: boolean; onChange: (v: string) => void; children: React.ReactNode; testid?: string; compact?: boolean }) {
  return (
    <label className={`option !items-center ${compact ? "!gap-2 !px-3" : ""}`} data-state={checked ? "selected" : undefined} data-testid={testid}>
      <input type="radio" name={name} value={value} checked={checked} onChange={() => onChange(value)} className="size-4 shrink-0 accent-[var(--teal)]" />
      <span className="min-w-0 flex-1">{children}</span>
    </label>
  );
}

function Toggle({ on, onClick, children, testid }: { on: boolean; onClick: () => void; children: React.ReactNode; testid?: string }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      data-testid={testid}
      className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-full border-[1.5px] px-4 text-[14.5px] font-semibold transition-colors ${on ? "border-teal bg-teal-soft text-ink" : "border-line bg-surface text-ink/80 hover:border-teal/60"}`}
    >
      {on ? <Check size={15} className="text-teal" aria-hidden /> : <Plus size={15} className="text-muted" aria-hidden />}
      {children}
    </button>
  );
}

export function Onboarding({ name, profile, next, plan }: { name: string; profile: OnboardingProfile; next: string | null; plan: string | null }) {
  const router = useRouter();
  const id = useId();
  const top = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState(0);
  const c0 = pick(COUNTRIES, profile.country ?? "Saudi Arabia");
  const u0 = pick(UNIVERSITIES, profile.university);
  const p0 = pick(PROGRAMS, profile.program);
  const [country, setCountry] = useState(c0.sel);
  const [countryOther, setCountryOther] = useState(c0.other);
  const [uni, setUni] = useState(u0.sel);
  const [uniOther, setUniOther] = useState(u0.other);
  const [program, setProgram] = useState(p0.sel);
  const [programOther, setProgramOther] = useState(p0.other);
  const [year, setYear] = useState<number | null>(profile.year ?? null);
  const [semester, setSemester] = useState<number | null>(profile.semester ?? null);
  const [subjects, setSubjects] = useState<string[]>(profile.subjects ?? []);
  const [custom, setCustom] = useState("");
  const [goals, setGoals] = useState<string[]>(profile.goals ?? []);
  const [language, setLanguage] = useState<"en" | "ar-en">(profile.language ?? "en");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const resolved = {
    country: country === OTHER ? countryOther.trim() : country,
    university: uni === OTHER ? uniOther.trim() : uni,
    program: program === OTHER ? programOther.trim() : program,
  };
  const customSubjects = subjects.filter((s) => !SUBJECTS.includes(s));

  function validate(s: number): string | null {
    if (s === 0) {
      if (!resolved.country) return "Choose your country, or type it in.";
      if (!resolved.university) return "Choose your university, or type it in.";
      if (!resolved.program) return "Choose your programme, or type it in.";
    }
    if (s === 1) {
      if (!year) return "Choose your academic year.";
      if (!semester) return "Choose your semester.";
    }
    return null;
  }

  function go(to: number) {
    if (to > step) {
      const e = validate(step);
      if (e) {
        setError(e);
        return;
      }
    }
    setError(null);
    setStep(to);
    top.current?.scrollIntoView({ block: "start", behavior: "smooth" });
    requestAnimationFrame(() => top.current?.focus({ preventScroll: true }));
  }

  const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  function addCustom() {
    const v = custom.trim().replace(/\s+/g, " ").slice(0, 60);
    if (!v) return;
    if (subjects.some((s) => s.toLowerCase() === v.toLowerCase())) {
      setCustom("");
      return;
    }
    if (subjects.length >= 30) {
      setError("That's the maximum of 30 subjects.");
      return;
    }
    setSubjects([...subjects, v]);
    setCustom("");
    setError(null);
  }

  async function save() {
    for (const s of [0, 1]) {
      const e = validate(s);
      if (e) {
        setError(e);
        setStep(s);
        return;
      }
    }
    setBusy(true);
    setError(null);
    try {
      const r = await fetch("/api/auth/me", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          country: resolved.country.slice(0, 60),
          university: resolved.university.slice(0, 120),
          program: resolved.program.slice(0, 60),
          year,
          semester,
          subjects,
          goals,
          language,
          onboarded: true,
        }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error ?? `Couldn't save your profile (error ${r.status}).`);
      setPrefs({ language });
      const dest = plan ? `/pricing?highlight=${plan}` : next ?? "/dashboard";
      router.replace(dest);
      router.refresh();
    } catch (x) {
      setError(x instanceof Error ? x.message : "Couldn't reach the server. Check your connection and try again.");
      setBusy(false);
    }
  }

  const first = name.split(" ")[0];

  return (
    <div className="mx-auto max-w-3xl" data-testid="onboarding">
      <header>
        <p className="card-tab">Set-up · about a minute</p>
        <h1 className="mt-1 text-3xl font-extrabold sm:text-4xl">Hi {first}, tell us what you study.</h1>
        <p className="mt-2 text-[15.5px] text-muted">You can change any of this later in Settings.</p>
      </header>

      {/* step tabs */}
      <ol className="mt-6 grid grid-cols-4 gap-1.5" aria-label="Steps">
        {STEPS.map((s, i) => (
          <li key={s}>
            <button
              type="button"
              onClick={() => (i < step ? go(i) : undefined)}
              disabled={i > step}
              aria-current={i === step ? "step" : undefined}
              className={`flex min-h-[52px] w-full flex-col items-start justify-center rounded-t-xl border-x border-t px-2.5 py-1.5 text-left transition-colors sm:px-3 ${
                i === step ? "border-line bg-surface" : i < step ? "border-transparent bg-teal-soft/60 hover:bg-teal-soft" : "border-transparent bg-sunken/70"
              }`}
            >
              <span className={`font-mono text-[12.5px] font-bold ${i <= step ? "text-teal" : "text-muted"}`}>{i < step ? "✓" : String(i + 1).padStart(2, "0")}</span>
              <span className={`hidden text-[13px] font-semibold leading-tight sm:block ${i === step ? "text-ink" : "text-muted"}`}>{s}</span>
            </button>
          </li>
        ))}
      </ol>

      <div ref={top} tabIndex={-1} className="card -mt-px rounded-t-none p-5 outline-none sm:p-7">
        <p className="card-tab sm:hidden">Step {step + 1} of 4 · {STEPS[step]}</p>

        {step === 0 && (
          <fieldset className="space-y-6">
            <legend className="sr-only">Where you study</legend>
            <div>
              <label htmlFor={`${id}-country`} className="mb-1 block font-bold">Country</label>
              <select id={`${id}-country`} className="input" value={country} onChange={(e) => setCountry(e.target.value)} data-testid="ob-country">
                {COUNTRIES.map((c) => <option key={c} value={c}>{c}</option>)}
                <option value={OTHER}>Other (type it)</option>
              </select>
              {country === OTHER && (
                <input aria-label="Your country" className="input mt-2" maxLength={60} value={countryOther} onChange={(e) => setCountryOther(e.target.value)} placeholder="Type your country" autoFocus />
              )}
            </div>

            <div role="radiogroup" aria-labelledby={`${id}-uni`}>
              <p id={`${id}-uni`} className="mb-2 font-bold">University</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {UNIVERSITIES.map((u) => (
                  <Radio key={u} name="university" value={u} checked={uni === u} onChange={setUni} testid={u === UNIVERSITIES[0] ? "ob-uni-bmc" : undefined}>{u}</Radio>
                ))}
                <Radio name="university" value={OTHER} checked={uni === OTHER} onChange={setUni} testid="ob-uni-other">Other (type it)</Radio>
              </div>
              {uni === OTHER && (
                <input aria-label="Your university" className="input mt-2" maxLength={120} value={uniOther} onChange={(e) => setUniOther(e.target.value)} placeholder="Type your university or college" autoFocus />
              )}
            </div>

            <div role="radiogroup" aria-labelledby={`${id}-prog`}>
              <p id={`${id}-prog`} className="mb-2 font-bold">Programme</p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                {PROGRAMS.map((p) => (
                  <Radio key={p} name="program" value={p} checked={program === p} onChange={setProgram} testid={`ob-program-${p.toLowerCase()}`} compact>{p}</Radio>
                ))}
                <Radio name="program" value={OTHER} checked={program === OTHER} onChange={setProgram} compact>Other</Radio>
              </div>
              {program === OTHER && (
                <input aria-label="Your programme" className="input mt-2" maxLength={60} value={programOther} onChange={(e) => setProgramOther(e.target.value)} placeholder="Type your programme" autoFocus />
              )}
            </div>
          </fieldset>
        )}

        {step === 1 && (
          <fieldset className="space-y-6">
            <legend className="sr-only">Year and semester</legend>
            <div role="radiogroup" aria-labelledby={`${id}-year`}>
              <p id={`${id}-year`} className="mb-2 font-bold">Academic year</p>
              <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">
                {[1, 2, 3, 4, 5, 6, 7].map((y) => (
                  <Radio key={y} name="year" value={String(y)} checked={year === y} onChange={(v) => setYear(Number(v))} testid={`ob-year-${y}`} compact>
                    <span className="font-mono font-bold">Y{y}</span>
                  </Radio>
                ))}
              </div>
            </div>
            <div role="radiogroup" aria-labelledby={`${id}-sem`}>
              <p id={`${id}-sem`} className="mb-2 font-bold">Semester</p>
              <div className="grid grid-cols-3 gap-2 sm:max-w-md">
                {[1, 2, 3].map((s) => (
                  <Radio key={s} name="semester" value={String(s)} checked={semester === s} onChange={(v) => setSemester(Number(v))} testid={`ob-sem-${s}`} compact>
                    <span className="font-mono font-bold">S{s}</span>
                  </Radio>
                ))}
              </div>
            </div>
          </fieldset>
        )}

        {step === 2 && (
          <fieldset>
            <legend className="font-bold">Subjects you&apos;re studying now</legend>
            <p className="mt-1 text-[14.5px] text-muted">Pick as many as you like, or add your own. Optional.</p>
            <div className="mt-4 flex flex-wrap gap-2">
              {SUBJECTS.map((s) => (
                <Toggle key={s} on={subjects.includes(s)} onClick={() => setSubjects(toggle(subjects, s))} testid={`ob-subject-${s.toLowerCase().replace(/\s+/g, "-")}`}>{s}</Toggle>
              ))}
            </div>
            {customSubjects.length > 0 && (
              <ul className="mt-4 flex flex-wrap gap-2" aria-label="Subjects you added">
                {customSubjects.map((s) => (
                  <li key={s} className="inline-flex min-h-[44px] items-center gap-1 rounded-full border-[1.5px] border-teal bg-teal-soft pl-4 pr-1 text-[14.5px] font-semibold">
                    {s}
                    <button type="button" onClick={() => setSubjects(subjects.filter((x) => x !== s))} className="grid size-9 place-items-center rounded-full hover:bg-surface" aria-label={`Remove ${s}`}>
                      <X size={15} aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-5 flex gap-2">
              <label htmlFor={`${id}-custom`} className="sr-only">Add another subject</label>
              <input
                id={`${id}-custom`}
                className="input"
                maxLength={60}
                value={custom}
                onChange={(e) => setCustom(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addCustom();
                  }
                }}
                placeholder="Add another subject, e.g. Genetics"
                data-testid="ob-custom-subject"
              />
              <button type="button" className="btn btn-ghost shrink-0" onClick={addCustom} disabled={!custom.trim()} data-testid="ob-add-subject">
                <Plus size={16} aria-hidden /> Add
              </button>
            </div>
          </fieldset>
        )}

        {step === 3 && (
          <div className="space-y-7">
            <fieldset>
              <legend className="font-bold">What are you preparing for?</legend>
              <p className="mt-1 text-[14.5px] text-muted">Choose any that apply.</p>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {GOALS.map((g) => {
                  const on = goals.includes(g.id);
                  return (
                    <button
                      key={g.id}
                      type="button"
                      aria-pressed={on}
                      onClick={() => setGoals(toggle(goals, g.id))}
                      className="option"
                      data-state={on ? "selected" : undefined}
                      data-testid={`ob-goal-${g.id.toLowerCase().replace(/\s+/g, "-")}`}
                    >
                      <span className={`mt-0.5 grid size-5 shrink-0 place-items-center rounded-md border-[1.5px] ${on ? "border-teal bg-teal text-white" : "border-line"}`} aria-hidden>
                        {on && <Check size={13} />}
                      </span>
                      <span>
                        <span className="block font-bold">{g.id}</span>
                        <span className="block text-[13.5px] text-muted">{g.note}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <fieldset>
              <legend className="font-bold">Preferred explanation language</legend>
              <div className="mt-3 grid gap-2 sm:grid-cols-2" role="radiogroup">
                <Radio name="language" value="en" checked={language === "en"} onChange={() => setLanguage("en")} testid="ob-lang-en">
                  <span className="block font-bold">English</span>
                  <span className="block text-[13.5px] text-muted">Simple English with medical terms explained</span>
                </Radio>
                <Radio name="language" value="ar-en" checked={language === "ar-en"} onChange={() => setLanguage("ar-en")} testid="ob-lang-ar">
                  <span className="block font-bold">Arabic explanations, English terms</span>
                  <span className="block text-[13.5px] text-muted" lang="ar" dir="rtl">شرح بالعربية مع المصطلحات بالإنجليزية</span>
                </Radio>
              </div>
              {language === "ar-en" && (
                <p className="mt-2 text-[13.5px] text-muted">
                  Saved as your preference. Study material is currently generated in English only; Arabic explanations aren&apos;t available yet.
                </p>
              )}
            </fieldset>
          </div>
        )}

        <div className="mt-6 flex items-start gap-2 rounded-xl bg-sunken px-3.5 py-3 text-[13.5px] text-muted">
          <Info size={15} className="mt-0.5 shrink-0" aria-hidden />
          <p>
            Your answers are saved to your profile and don&apos;t lock or unlock any features. Curriculum mapping has <strong className="text-ink">not</strong> been verified with any university,
            including Batterjee Medical College.
          </p>
        </div>

        {error && <p role="alert" className="mt-4 rounded-xl bg-coral-soft px-3 py-2.5 text-[14.5px] font-semibold text-bad" data-testid="onboarding-error">{error}</p>}

        <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-dashed border-line pt-5">
          {step > 0 ? (
            <button type="button" className="btn btn-ghost" onClick={() => go(step - 1)} disabled={busy}>
              <ArrowLeft size={16} aria-hidden /> Back
            </button>
          ) : (
            <Link href="/dashboard" className="btn btn-ghost">Skip for now</Link>
          )}
          <span className="ml-auto" />
          {step < STEPS.length - 1 ? (
            <button type="button" className="btn btn-primary" onClick={() => go(step + 1)} data-testid="onboarding-next">
              Continue <ArrowRight size={16} aria-hidden />
            </button>
          ) : (
            <button type="button" className="btn btn-teal" onClick={save} disabled={busy} data-testid="onboarding-finish">
              {busy ? <><Loader2 size={16} className="animate-spin" aria-hidden /> Saving…</> : <>Save and start studying <ArrowRight size={16} aria-hidden /></>}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
