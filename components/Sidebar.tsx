"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useExams } from "./ExamProvider";
import { data, specialtyPath } from "./exam-data";
import { useLang, type Dict, type Lang } from "./i18n";
import {
  HomeIcon, FileTextIcon, SparklesIcon, StarIcon, UploadIcon, BellIcon,
  ShieldIcon, GraduationCapIcon, CalendarIcon, QuizIcon,
} from "./icons";
import type { ComponentType } from "react";

type NavItem = {
  href: string;
  Icon: ComponentType<{ size?: number }>;
  labelKey?: keyof Dict;
  label?: { ar: string; fr: string };
};

const ITEMS: NavItem[] = [
  { href: "/", labelKey: "navHome", Icon: HomeIcon },
  { href: "/examens", labelKey: "navExams", Icon: FileTextIcon },
  { href: "/ai-controle", labelKey: "navAi", Icon: SparklesIcon },
  { href: "/calendrier", label: { ar: "التقويم", fr: "Calendrier" }, Icon: CalendarIcon },
  { href: "/quiz", label: { ar: "المراجعة", fr: "Quiz" }, Icon: QuizIcon },
  { href: "/favoris", labelKey: "navFavorites", Icon: StarIcon },
  { href: "/envoyer", labelKey: "navSubmit", Icon: UploadIcon },
  { href: "/notifications", labelKey: "navNotifications", Icon: BellIcon },
  { href: "/admin", labelKey: "navAdmin", Icon: ShieldIcon },
];

export default function Sidebar() {
  const pathname = usePathname();
  const { favorites, suggestions, newCount } = useExams();
  const { lang, setLang, t } = useLang();

  return (
    <aside className="sidebar">
      <Link href="/" className="sidebar-logo">
        <span className="logo-mark"><GraduationCapIcon size={22} /></span><span dir="ltr">Examini</span>
        <small>{t.brandSub}</small>
      </Link>
      <div className="lang-switch" role="group" aria-label={t.langLabel}>
        {(["ar", "fr"] as Lang[]).map((l) => (
          <button
            key={l}
            type="button"
            className={`lang-btn ${lang === l ? "active" : ""}`}
            aria-pressed={lang === l}
            onClick={() => setLang(l)}
          >
            {l === "ar" ? "العربية" : "Français"}
          </button>
        ))}
      </div>
      <nav className="sidebar-nav" aria-label={t.navLabel}>
        {ITEMS.map((item) => {
          const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
          const badge =
            item.href === "/favoris" && favorites.length > 0 ? favorites.length :
            item.href === "/notifications" && newCount > 0 ? newCount :
            item.href === "/admin" && suggestions.length > 0 ? suggestions.length :
            null;
          const label = item.label ? item.label[lang] : (t[item.labelKey as keyof Dict] as string);
          return (
            <Link key={item.href} href={item.href} className={`sidebar-link ${active ? "active" : ""}`} aria-current={active ? "page" : undefined}>
              <span className="sidebar-icon"><item.Icon size={19} /></span>
              <span>{label}</span>
              {badge !== null && <span className="sidebar-badge">{badge}</span>}
            </Link>
          );
        })}
      </nav>
      <nav className="sidebar-specs" aria-label={lang === "ar" ? "التخصصات" : "Spécialités"}>
        <p className="sidebar-specs-title">{lang === "ar" ? "التخصصات" : "Spécialités"}</p>
        {data.specialties.map((s) => {
          const href = specialtyPath(s);
          const active = pathname === href;
          return (
            <Link key={s} href={href} className={`sidebar-spec-link ${active ? "active" : ""}`} aria-current={active ? "page" : undefined}>
              <span dir="auto">{s}</span>
            </Link>
          );
        })}
      </nav>
      <p className="sidebar-foot">Contrôle · EFM · EFF<br />{t.sidebarFoot}</p>
    </aside>
  );
}
