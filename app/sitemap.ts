import type { MetadataRoute } from "next";
import { data, specialtySlug } from "@/components/exam-data";

const BASE = "https://examini-psi.vercel.app";

export default function sitemap(): MetadataRoute.Sitemap {
  const main: MetadataRoute.Sitemap = [
    { url: `${BASE}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${BASE}/examens`, changeFrequency: "weekly", priority: 0.9 },
    { url: `${BASE}/ai-controle`, changeFrequency: "monthly", priority: 0.7 },
    { url: `${BASE}/quiz`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${BASE}/calendrier`, changeFrequency: "weekly", priority: 0.6 },
    { url: `${BASE}/envoyer`, changeFrequency: "monthly", priority: 0.4 },
  ];

  // Pages spécialités qui contiennent au moins un examen (pas de pages vides pour Google).
  const withExams = new Map<string, string>();
  for (const e of data.exams) {
    for (const name of [e.specialty, e.cmcSpecialty]) {
      if (!name) continue;
      const slug = specialtySlug(name);
      if (slug && !withExams.has(slug)) withExams.set(slug, name);
    }
  }
  const specialties: MetadataRoute.Sitemap = [...withExams.keys()].map((slug) => ({
    url: `${BASE}/specialites/${encodeURIComponent(slug)}`,
    changeFrequency: "weekly",
    priority: 0.8,
  }));

  return [...main, ...specialties];
}
