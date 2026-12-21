/**
 * Static description of the 3D anatomy model: which organs exist, what they are called, which body
 * system they belong to, and how they are drawn. Geometry itself lives in /public/anatomy and is
 * derived from BodyParts3D (CC BY 4.0), so nothing here depends on three.js.
 */
export type OrganKey =
  | "colon" | "jejunum" | "ileum" | "duodenum" | "rectum" | "stomach" | "liver" | "pancreas"
  | "gallbladder" | "spleen" | "leftKidney" | "rightUreter" | "leftUreter" | "bladder";

export type BodySystem = "digestive" | "urinary";

/** The five parts of the colon the model can light up on its own. */
export type ColonRegion = "caecum" | "ascending" | "transverse" | "descending" | "sigmoid";
export const COLON_REGIONS: ColonRegion[] = ["caecum", "ascending", "transverse", "descending", "sigmoid"];

export type Bilingual = { en: string; ar: string };

export type OrganSpec = {
  key: OrganKey;
  system: BodySystem;
  label: Bilingual;
  /** Base colour used when the organ is not the subject of the lecture. */
  color: string;
  /** Higher draws nearer; used to decide what "peeling" hides first. */
  depth: number;
};

export const ORGANS: OrganSpec[] = [
  { key: "colon", system: "digestive", label: { en: "Colon", ar: "القولون" }, color: "#c08a5e", depth: 3 },
  { key: "rectum", system: "digestive", label: { en: "Rectum", ar: "المستقيم" }, color: "#a9714a", depth: 3 },
  { key: "jejunum", system: "digestive", label: { en: "Jejunum", ar: "الصائم" }, color: "#d7a06a", depth: 2 },
  { key: "ileum", system: "digestive", label: { en: "Ileum", ar: "اللفائفي" }, color: "#d7a06a", depth: 2 },
  { key: "duodenum", system: "digestive", label: { en: "Duodenum", ar: "الاثنا عشر" }, color: "#cf9a66", depth: 1 },
  { key: "stomach", system: "digestive", label: { en: "Stomach", ar: "المعدة" }, color: "#dd9c93", depth: 4 },
  { key: "liver", system: "digestive", label: { en: "Liver", ar: "الكبد" }, color: "#96483a", depth: 5 },
  { key: "pancreas", system: "digestive", label: { en: "Pancreas", ar: "البنكرياس" }, color: "#dcc07c", depth: 1 },
  { key: "gallbladder", system: "digestive", label: { en: "Gallbladder", ar: "المرارة" }, color: "#4f8057", depth: 2 },
  { key: "spleen", system: "digestive", label: { en: "Spleen", ar: "الطحال" }, color: "#6a4778", depth: 2 },
  { key: "leftKidney", system: "urinary", label: { en: "Left kidney", ar: "الكلى اليسرى" }, color: "#8a4a45", depth: 0 },
  { key: "rightUreter", system: "urinary", label: { en: "Right ureter", ar: "الحالب الأيمن" }, color: "#cbb98c", depth: 0 },
  { key: "leftUreter", system: "urinary", label: { en: "Left ureter", ar: "الحالب الأيسر" }, color: "#cbb98c", depth: 0 },
  { key: "bladder", system: "urinary", label: { en: "Urinary bladder", ar: "المثانة" }, color: "#c4b46a", depth: 1 },
];

export const ORGAN_BY_KEY: Record<OrganKey, OrganSpec> = Object.fromEntries(ORGANS.map(o => [o.key, o])) as Record<OrganKey, OrganSpec>;

export const SYSTEM_LABEL: Record<BodySystem, Bilingual> = {
  digestive: { en: "Digestive", ar: "الهضمي" },
  urinary: { en: "Urinary", ar: "البولي" },
};

/** Colour used for the structure the lecture is about. */
export const HIGHLIGHT = "#c8452f";
export const SELECTED = "#2f8f7f";

export const COLON_REGION_LABEL: Record<ColonRegion, Bilingual> = {
  caecum: { en: "Caecum", ar: "الأعور" },
  ascending: { en: "Ascending colon", ar: "القولون الصاعد" },
  transverse: { en: "Transverse colon", ar: "القولون المستعرض" },
  descending: { en: "Descending colon", ar: "القولون النازل" },
  sigmoid: { en: "Sigmoid colon", ar: "القولون السيني" },
};

/** Attribution the CC BY 4.0 licence requires wherever the model is shown. */
export const ATTRIBUTION = "BodyParts3D, Copyright© The Database Center for Life Science, licensed under CC BY 4.0";
