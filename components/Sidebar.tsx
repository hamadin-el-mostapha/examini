"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useExams } from "./ExamProvider";
import { useLang, type Dict, type Lang } from "./i18n";

const ITEMS: { href: string; labelKey: keyof Dict; icon: string }[] = [
  { href: "/", labelKey: "navHome", icon: "🏠" },
  { href: "/examens", labelKey: "navExams", icon: "📚" },
  { href: "/ai-controle", labelKey: "navAi", icon: "🤖" },
  { href: "/favoris", labelKey: "navFavorites", icon: "⭐" },
  { href: "/envoyer", labelKey: "navSubmit", icon: "📤" },
  { href: "/notifications", labelKey: "navNotifications", icon: "🔔" },
  { href: "/admin", labelKey: "navAdmin", icon: "🛠️" },
];

export default function Sidebar() {
  const pathname = usePathname();
  const { favorites, suggestions } = useExams();
  const { lang, setLang, t } = useLang();

  return (
    <aside className="sidebar">
      <Link href="/" className="sidebar-logo">
        <span dir="ltr">Examini</span>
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
            item.href === "/admin" && suggestions.length > 0 ? suggestions.length :
            null;
          return (
            <Link key={item.href} href={item.href} className={`sidebar-link ${active ? "active" : ""}`} aria-current={active ? "page" : undefined}>
              <span className="sidebar-icon" aria-hidden>{item.icon}</span>
              <span>{t[item.labelKey] as string}</span>
              {badge !== null && <span className="sidebar-badge">{badge}</span>}
            </Link>
          );
        })}
      </nav>
      <p className="sidebar-foot">Contrôle · EFM · EFF<br />{t.sidebarFoot}</p>
    </aside>
  );
}
