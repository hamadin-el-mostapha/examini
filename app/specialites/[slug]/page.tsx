import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { data } from "@/components/exam-data";
import SpecialtyClient from "./SpecialtyClient";

/* Slug local (même algorithme que specialtySlug prévu dans exam-data :
   suppression des accents, minuscules, tirets). */
function slugify(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\u0600-\u06ff]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/* Toutes les spécialités connues : liste principale, filières CMC,
   et spécialités présentes dans les examens (y compris cmcSpecialty). */
function allSpecialtyNames(): string[] {
  const bySlug = new Map<string, string>();
  const add = (name?: string) => {
    if (!name) return;
    const slug = slugify(name);
    if (slug && !bySlug.has(slug)) bySlug.set(slug, name);
  };
  data.specialties.forEach(add);
  data.cmcSpecialties.forEach((c) => add(c.name));
  data.exams.forEach((e) => { add(e.specialty); add(e.cmcSpecialty); });
  return [...bySlug.values()];
}

function resolveName(slug: string): string | null {
  return allSpecialtyNames().find((n) => slugify(n) === slug) ?? null;
}

export function generateStaticParams() {
  return allSpecialtyNames().map((name) => ({ slug: slugify(name) }));
}

export async function generateMetadata(
  { params }: { params: Promise<{ slug: string }> }
): Promise<Metadata> {
  const { slug } = await params;
  const name = resolveName(slug);
  if (!name) return { title: "Examini — امتحاناتي" };
  const count = data.exams.filter(
    (e) => slugify(e.specialty) === slug || slugify(e.cmcSpecialty ?? "") === slug
  ).length;
  const title = `${name} — فروض وEFM وEFF | Examini امتحاناتي`;
  const description =
    `امتحانات ${name} في جهة بني ملال-خنيفرة (OFPPT/ISTA وCMC والجامعة وENSA) : ` +
    `فروض وContrôle وEFM وEFF${count ? ` — ${count} امتحان متوفر` : ""}، ` +
    `مصنفة حسب السنة والنوع مع روابط المصادر للفتح والتحميل. ` +
    `Examens ${name} à Béni Mellal-Khénifra : contrôles, EFM et EFF.`;
  return {
    title,
    description,
    openGraph: { title, description, type: "website" },
  };
}

export default async function SpecialtyPage(
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;
  const name = resolveName(slug);
  if (!name) notFound();
  const others = allSpecialtyNames()
    .filter((n) => slugify(n) !== slug)
    .map((n) => ({
      name: n,
      slug: slugify(n),
      count: data.exams.filter(
        (e) => slugify(e.specialty) === slugify(n) || slugify(e.cmcSpecialty ?? "") === slugify(n)
      ).length,
    }))
    .filter((o) => o.count > 0)
    .slice(0, 12);
  return <SpecialtyClient name={name} slug={slug} others={others} />;
}
