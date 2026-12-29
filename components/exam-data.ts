import rawData from "@/data/exams.json";

export type Exam = {
  id: string; title: string; institution: string; specialty: string;
  year: number | null; session: string; variant: string; type: string;
  hasCorrection: boolean; sourceUrl: string; sourceName: string; region: string;
  module?: string; level?: number;
  institutions?: string[]; cmcSpecialty?: string;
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
