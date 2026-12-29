"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useExams } from "./ExamProvider";

const ITEMS = [
  { href: "/", label: "الرئيسية", icon: "🏠" },
  { href: "/examens", label: "الامتحانات", icon: "📚" },
  { href: "/ai-controle", label: "حوّل الدرس إلى Contrôle", icon: "🤖" },
  { href: "/favoris", label: "المفضلة", icon: "⭐" },
  { href: "/envoyer", label: "إرسال امتحان", icon: "📤" },
  { href: "/notifications", label: "التنبيهات", icon: "🔔" },
  { href: "/admin", label: "لوحة التحكم", icon: "🛠️" },
] as const;

export default function Sidebar() {
  const pathname = usePathname();
  const { favorites, suggestions } = useExams();

  return (
    <aside className="sidebar">
      <Link href="/" className="sidebar-logo">
        <span dir="ltr">Examini</span>
        <small>امتحاناتي — بني ملال-خنيفرة</small>
      </Link>
      <nav className="sidebar-nav" aria-label="أقسام الموقع">
        {ITEMS.map((item) => {
          const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
          const badge =
            item.href === "/favoris" && favorites.length > 0 ? favorites.length :
            item.href === "/admin" && suggestions.length > 0 ? suggestions.length :
            null;
          return (
            <Link key={item.href} href={item.href} className={`sidebar-link ${active ? "active" : ""}`} aria-current={active ? "page" : undefined}>
              <span className="sidebar-icon" aria-hidden>{item.icon}</span>
              <span>{item.label}</span>
              {badge !== null && <span className="sidebar-badge">{badge}</span>}
            </Link>
          );
        })}
      </nav>
      <p className="sidebar-foot">فروض · EFM · EFF<br />الجامعة · OFPPT/ISTA · CMC · ENSA</p>
    </aside>
  );
}
