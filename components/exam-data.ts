import rawData from "@/data/exams.json";

export type Exam = {
  id: string; title: string; institution: string; specialty: string;
  year: number | null; session: string; variant: string; type: string;
  hasCorrection: boolean; sourceUrl: string; sourceName: string; region: string;
  module?: string; level?: number;
  pdfUrl?: string; embedUrl?: string;
  institutions?: string[]; cmcSpecialty?: string;
  /* Fichier de correction séparé (optionnel) + date d'ajout ISO (notifications). */
  correctionUrl?: string; createdAt?: string;
};
export type ExamData = {
  region: string;
  institutions: { id: string; name: string; desc: string }[];
  specialties: string[];
  cmcSpecialties: { name: string; level: string }[];
  exams: Exam[];
};

/* امتحان يقدر يكون تابع لأكثر من مؤسسة (نفس الشعبة في OFPPT وCMC) */
export const examInstitutions = (e: Exam) => e.institutions ?? [e.institution];
export const examMatchesInstitution = (e: Exam, inst: string) =>
  inst === "الكل" || examInstitutions(e).includes(inst);
export const examMatchesSpecialty = (e: Exam, spec: string) =>
  spec === "الكل" || e.specialty === spec || e.cmcSpecialty === spec;
export type Suggestion = {
  title: string; url: string; institution: string; specialty: string;
  type?: string; module?: string; at: string;
  /* Champs optionnels des examens collectés par l'admin (collecteur d'URL) :
     le PDF assemblé est déjà stocké, l'examen reste en attente d'approbation. */
  pdfUrl?: string; year?: number | null; session?: string; variant?: string;
  hasCorrection?: boolean; sourceName?: string; collected?: boolean;
};

export const data = rawData as ExamData;

export const TYPE_TABS = [
  { id: "all", label: "الكل" },
  { id: "controle", label: "فروض / Contrôle" },
  { id: "efm", label: "EFM" },
  { id: "eff", label: "EFF" },
  { id: "concours", label: "مباراة ولوج" },
] as const;

export const TYPE_LABEL: Record<string, string> = {
  controle: "فرض / Contrôle",
  efm: "EFM",
  eff: "EFF",
  concours: "مباراة ولوج",
};

/* ================= Recherche intelligente / Smart search ================= */

/**
 * Normalise un texte pour la recherche : minuscules, sans accents ni
 * diacritiques, variantes arabes unifiées (ة/ه، ي/ى، إ/أ/آ/ا، ؤ/و، ئ/ي),
 * chiffres arabes convertis, ponctuation remplacée par des espaces.
 */
export function normalizeText(input: string | number | null | undefined): string {
  if (input === null || input === undefined) return "";
  return String(input)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "") // accents latins
    .replace(/[\u064b-\u065f\u0670\u0640]/g, "") // harakat + hamzas décomposées + tatweel
    .replace(/[إأآٱ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .toLowerCase()
    .replace(/[^a-z0-9\u0600-\u06ff]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

/* Synonymes cherchables par type (AR + FR), déjà pensés pour normalizeText. */
const TYPE_SEARCH_TERMS: Record<string, string> = {
  controle: "controle فرض فروض مراقبة مراقبه",
  efm: "efm fin de module نهاية الوحدة نهايه الوحده",
  eff: "eff fin de formation نهاية التكوين نهايه التكوين",
  concours: "concours مباراة ولوج مباراه",
};

const INSTITUTION_SEARCH_TERMS: [RegExp, string][] = [
  [/ofppt|ista/i, "ofppt ista مكتب التكوين المهني وانعاش الشغل"],
  [/\bcmc\b/i, "cmc cite des metiers et des competences مدينة المهن والكفاءات بني ملال"],
  [/جامع|كلي/, "universite faculte la fac الجامعة الكليات"],
  [/ensa/i, "ensa ecole nationale des sciences appliquees المدرسة الوطنية للعلوم التطبيقية"],
];

const SESSION_SEARCH_TERMS: [RegExp, string][] = [
  [/يونيو/, "يونيو juin june"],
  [/يناير/, "يناير janvier january"],
];

/** Texte cherchable complet d'un examen (avant normalisation). */
export function examSearchText(e: Exam): string {
  const parts: string[] = [
    e.title, e.specialty, e.cmcSpecialty ?? "", e.module ?? "",
    e.type, TYPE_SEARCH_TERMS[e.type] ?? "", TYPE_LABEL[e.type] ?? "", "امتحان examen",
    e.year ? String(e.year) : "", e.institution,
    ...(e.institutions ?? []), e.session, e.variant, e.sourceName ?? "",
  ];
  const instText = [e.institution, ...(e.institutions ?? [])].join(" ");
  for (const [re, terms] of INSTITUTION_SEARCH_TERMS) if (re.test(instText)) parts.push(terms);
  for (const [re, terms] of SESSION_SEARCH_TERMS) if (re.test(e.session ?? "")) parts.push(terms);
  if (e.module) {
    const digits = e.module.replace(/\D/g, "");
    if (digits) parts.push(`module ${digits} الوحدة ${digits}`);
  }
  const variantMatch = /^v\s*(\d+)$/i.exec((e.variant ?? "").trim());
  if (variantMatch) parts.push(`variante ${variantMatch[1]} النسخة ${variantMatch[1]}`);
  if (e.level === 1) parts.push("1 premiere annee السنة الأولى الاولى");
  if (e.level === 2) parts.push("2 deuxieme annee السنة الثانية الثانيه");
  if (e.hasCorrection || e.correctionUrl) parts.push("correction corrige تصحيح الحل");
  return parts.join(" ");
}

/** Code de module normalisé : majuscules, sans espaces ni ponctuation ("M 105" -> "M105"). */
export function normalizeModuleCode(code: string | null | undefined): string {
  return normalizeText(code).replace(/ /g, "").toUpperCase();
}

/*
 * Détection d'un code de module dans la requête : forme compacte
 * ("m105", "egtsa206", aussi "m10"/"m1050" qui ne matcheront aucun module
 * exact) ou forme espacée/tiret ("M 105", "EGTSA-206" -> tokens séparés).
 * "v1"/"v21" restent des variantes, pas des modules.
 */
const MODULE_CODE_TOKEN = /^[a-z]{1,6}\d{2,4}$/;
const MODULE_CODE_PREFIX = /^(m|egts|egtsa)$/;
const MODULE_CODE_DIGITS = /^\d{2,4}$/;

export function extractModuleCodes(query: string): { codes: string[]; rest: string[] } {
  const tokens = normalizeText(query).split(" ").filter(Boolean);
  const codes: string[] = [];
  const rest: string[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if (
      MODULE_CODE_PREFIX.test(token) &&
      i + 1 < tokens.length &&
      MODULE_CODE_DIGITS.test(tokens[i + 1])
    ) {
      codes.push(normalizeModuleCode(token + tokens[i + 1]));
      i++;
    } else if (MODULE_CODE_TOKEN.test(token) && !/^v\d+$/.test(token)) {
      codes.push(normalizeModuleCode(token));
    } else {
      rest.push(token);
    }
  }
  return { codes: Array.from(new Set(codes)), rest };
}

/**
 * Correspondance multi-mots (ET) sur le texte normalisé.
 * "eff developpement 2025", "efm m105", "contrôle réseaux" fonctionnent.
 * La forme compacte (sans espaces) permet "m105" pour "M 105".
 *
 * Code de module exact : si la requête contient un code ("M105", "m105",
 * "M 105", "EGTSA206", "efm m105"), seuls les examens dont le champ module
 * est exactement ce code correspondent — jamais un autre module ni un
 * sous-texte du titre ("M10" et "M1050" ne donnent donc rien). Les autres
 * mots de la requête doivent aussi correspondre ("efm m105").
 */
export function examMatchesQuery(e: Exam, query: string): boolean {
  const { codes, rest } = extractModuleCodes(query);
  if (codes.length === 0 && rest.length === 0) return true;
  if (codes.length > 0 && !codes.includes(normalizeModuleCode(e.module))) return false;
  if (rest.length === 0) return true;
  const hay = normalizeText(examSearchText(e));
  const compact = hay.replace(/ /g, "");
  return rest.every((token) => {
    if (hay.includes(token) || compact.includes(token)) return true;
    // pluriel léger : "examens" -> "examen", "controles" -> "controle"
    if (token.length > 3 && /[sx]$/.test(token)) {
      const singular = token.slice(0, -1);
      return hay.includes(singular) || compact.includes(singular);
    }
    return false;
  });
}

export function searchExams(exams: Exam[], query: string): Exam[] {
  if (!normalizeText(query)) return exams;
  const { codes } = extractModuleCodes(query);
  const matches = exams.filter((e) => examMatchesQuery(e, query));
  if (codes.length === 0) return matches;
  // Examens du module exact d'abord (tri stable : ordre d'origine conservé).
  const exact = (e: Exam) => (codes.includes(normalizeModuleCode(e.module)) ? 0 : 1);
  return matches
    .map((e, i) => ({ e, i }))
    .sort((a, b) => exact(a.e) - exact(b.e) || a.i - b.i)
    .map(({ e }) => e);
}

/* ================= Slugs des spécialités ================= */

/**
 * Slug d'URL d'une spécialité : sans accents, minuscules, tirets.
 * "Développement Digital — Web Full Stack" -> "developpement-digital-web-full-stack"
 * Les lettres arabes sont conservées telles quelles.
 */
export function specialtySlug(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\u0600-\u06ff]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export const specialtyPath = (name: string) => `/specialites/${specialtySlug(name)}`;

/* ================= Examens similaires ================= */

function sameSpecialty(a: Exam, b: Exam): boolean {
  return (
    a.specialty === b.specialty ||
    (!!a.cmcSpecialty && a.cmcSpecialty === b.cmcSpecialty) ||
    (!!a.cmcSpecialty && a.cmcSpecialty === b.specialty) ||
    (!!b.cmcSpecialty && b.cmcSpecialty === a.specialty)
  );
}

/**
 * Examens similaires : même module d'abord, puis même spécialité + même
 * type, puis même spécialité. Triés par année décroissante dans chaque groupe.
 */
export function similarExams(all: Exam[], exam: Exam, limit = 6): Exam[] {
  const rank = (e: Exam): number => {
    if (exam.module && e.module && e.module.toLowerCase() === exam.module.toLowerCase()) return 0;
    if (sameSpecialty(e, exam) && e.type === exam.type) return 1;
    if (sameSpecialty(e, exam)) return 2;
    return 3;
  };
  return all
    .filter((e) => e.id !== exam.id && rank(e) < 3)
    .sort((a, b) =>
      rank(a) - rank(b) ||
      (b.year ?? 0) - (a.year ?? 0) ||
      examCreatedTime(b) - examCreatedTime(a)
    )
    .slice(0, limit);
}

/* ================= Dates / nouveautés ================= */

/** Timestamp d'ajout (createdAt ISO) ; 0 si absent ou invalide. */
export function examCreatedTime(e: Exam): number {
  if (!e.createdAt) return 0;
  const time = Date.parse(e.createdAt);
  return Number.isNaN(time) ? 0 : time;
}

/** Plus récents d'abord : createdAt, puis année, puis titre. */
export function sortByNewest(exams: Exam[]): Exam[] {
  return [...exams].sort((a, b) =>
    examCreatedTime(b) - examCreatedTime(a) ||
    (b.year ?? 0) - (a.year ?? 0) ||
    a.title.localeCompare(b.title)
  );
}

/* ================= Partage + statistiques ================= */

export const PRODUCTION_ORIGIN = "https://examini-psi.vercel.app";

/** Lien direct vers un examen (ouvre la visionneuse via ?exam=<id>). */
export function examShareUrl(e: Exam): string {
  const origin =
    typeof window !== "undefined" && window.location?.origin
      ? window.location.origin
      : PRODUCTION_ORIGIN;
  return `${origin}/examens?exam=${encodeURIComponent(e.id)}`;
}

export function whatsappShareUrl(e: Exam, lang: "ar" | "fr"): string {
  const intro = lang === "ar" ? "شوف هاد الامتحان في Examini" : "Regarde cet examen sur Examini";
  const text = `${intro} : ${e.title}\n${examShareUrl(e)}`;
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

/** Statistiques vues/téléchargements : fire-and-forget, jamais bloquant. */
export function postExamStat(examId: string, kind: "view" | "download"): void {
  try {
    if (typeof window === "undefined") return;
    fetch("/api/stats", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ examId, kind }),
      keepalive: true,
    }).catch(() => { /* statistiques best-effort */ });
  } catch { /* ignore */ }
}
