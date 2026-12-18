/**
 * Central plan + entitlement configuration (spec V2 §7, §9, §20).
 * Admins can override prices/allowances at runtime (stored in the server DB);
 * these are the defaults. Never hard-code plan checks elsewhere — use can().
 */
export const FEATURES = [
  "lecture.generate", // upload + AI generation of general study content
  "lecture.study", // explanations, summaries, atlas, keyword match, games
  "activities", // all 25 interactive activity types
  "tutor", // AI tutor
  "flashcards.review", // dedicated Flashcards module + spaced repetition
  "flashcards.generate",
  "flashcards.export", // Anki CSV export
  "qbank.access", // dedicated QBank: 35 short + 8 clinical per lecture
  "qbank.generate",
  "qbank.mock", // custom mock exams
  "analytics.advanced", // flashcard/QBank analytics
  "smle.prep",
] as const;
export type Feature = (typeof FEATURES)[number];

export type PlanId = "none" | "basic" | "advanced" | "lifetime";

export type PlanConfig = {
  id: PlanId;
  name: string;
  priceUsd: number | null; // null = not set (lifetime until owner approves)
  billing: "monthly" | "one-time" | "none";
  tagline: string;
  recommended?: boolean;
  available: boolean; // false => "Coming soon / Join waitlist"
  features: Feature[];
  allowances: {
    lectureGenerationsPerMonth: number;
    tutorMessagesPerDay: number;
    storageMb: number;
  };
  requiresStudentVerification?: boolean;
};

const GENERAL: Feature[] = ["lecture.generate", "lecture.study", "activities", "tutor"];
const PREMIUM: Feature[] = [
  "flashcards.review",
  "flashcards.generate",
  "flashcards.export",
  "qbank.access",
  "qbank.generate",
  "qbank.mock",
  "analytics.advanced",
  "smle.prep",
];

export const DEFAULT_PLANS: Record<PlanId, PlanConfig> = {
  none: {
    id: "none",
    name: "No plan",
    priceUsd: 0,
    billing: "none",
    tagline: "Explore the public demo lecture.",
    available: true,
    features: [],
    allowances: { lectureGenerationsPerMonth: 0, tutorMessagesPerDay: 5, storageMb: 50 },
  },
  basic: {
    id: "basic",
    name: "Basic",
    priceUsd: 10,
    billing: "monthly",
    tagline: "Every general learning tool for your own lectures.",
    available: true,
    features: GENERAL,
    allowances: { lectureGenerationsPerMonth: 8, tutorMessagesPerDay: 40, storageMb: 1024 },
  },
  advanced: {
    id: "advanced",
    name: "Advanced",
    priceUsd: 20,
    billing: "monthly",
    tagline: "Everything, including Flashcards and the full QBank.",
    recommended: true,
    available: true,
    features: [...GENERAL, ...PREMIUM],
    allowances: { lectureGenerationsPerMonth: 12, tutorMessagesPerDay: 80, storageMb: 3072 },
  },
  lifetime: {
    id: "lifetime",
    name: "Student Lifetime",
    priceUsd: null,
    billing: "one-time",
    tagline: "All Advanced features with a one-time payment.",
    available: false,
    features: [...GENERAL, ...PREMIUM],
    allowances: { lectureGenerationsPerMonth: 6, tutorMessagesPerDay: 60, storageMb: 3072 },
    requiresStudentVerification: true,
  },
};

export const PREMIUM_FEATURES = PREMIUM;

export const FEATURE_LABELS: Record<Feature, string> = {
  "lecture.generate": "Lecture upload & AI processing",
  "lecture.study": "Explanations, 10 summary formats, atlas, keyword match",
  activities: "All 25 interactive activity types",
  tutor: "Lecture-aware AI tutor",
  "flashcards.review": "Flashcards module with spaced repetition",
  "flashcards.generate": "30–40 flashcards generated per lecture",
  "flashcards.export": "Anki-compatible CSV export",
  "qbank.access": "QBank: 35 short + 8 clinical MCQs per lecture",
  "qbank.generate": "MCQ generation for every lecture",
  "qbank.mock": "Custom timed mock examinations",
  "analytics.advanced": "Exam Twin, flashcard & QBank analytics",
  "smle.prep": "SMLE preparation hub",
};
