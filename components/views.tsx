"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { data, TYPE_LABEL, TYPE_TABS, examMatchesInstitution, examMatchesSpecialty } from "./exam-data";
import { useExams } from "./ExamProvider";
import ExamCard from "./ExamCard";

/* ---------- الرئيسية ---------- */
export function HomeView() {
  const router = useRouter();
  const { allExams, filters, setFilters } = useExams();
  const countFor = (name: string) => allExams.filter((e) => examMatchesInstitution(e, name)).length;
  const specCount = (s: string) => allExams.filter((e) => e.specialty === s).length;
  const cmcTypeCount = (spec: string, type: string) =>
    allExams.filter((e) => examMatchesInstitution(e, "CMC") && e.cmcSpecialty === spec && e.type === type).length;

  return (
    <>
      <div className="hero">
        <div className="wrap">
          <h1><span dir="ltr">Examini</span> — امتحاناتي</h1>
          <p>
            امتحانات جهة {data.region} في مكان واحد: فروض وContrôle وEFM وEFF ديال
            OFPPT وISTA، وامتحانات الجامعة وCMC وENSA، مصنفة حسب النوع والمؤسسة
            والتخصص والسنة، مع روابط المصادر للفتح والتحميل.
          </p>
          <form
            className="hero-search"
            onSubmit={(ev) => { ev.preventDefault(); router.push("/examens"); }}
          >
            <input
              type="search"
              placeholder="قلب على امتحان: تخصص، سنة، EFF…"
              value={filters.q}
              onChange={(e) => setFilters({ q: e.target.value })}
              aria-label="بحث في الامتحانات"
            />
            <button type="submit">بحث</button>
          </form>
          <div className="stats">
            <div className="stat"><b>{allExams.length}</b><small>امتحان متوفر</small></div>
            <div className="stat"><b>{allExams.filter((e) => e.hasCorrection).length}</b><small>مع التصحيح</small></div>
            <div className="stat"><b>{data.specialties.length}</b><small>تخصص</small></div>
            <div className="stat"><b>{data.institutions.length}</b><small>مؤسسات</small></div>
          </div>
        </div>
      </div>

      <div className="wrap">
        <section className="block">
          <h2 className="title">اختر المؤسسة</h2>
          <p className="sub">النسخة الأولى مركزة على OFPPT/ISTA، وباقي المؤسسات كتزاد تدريجياً.</p>
          <div className="inst-grid">
            {data.institutions.map((i) => (
              <button
                key={i.id}
                className={`inst ${filters.inst === i.name ? "active" : ""}`}
                onClick={() => { setFilters({ inst: i.name }); router.push("/examens"); }}
              >
                <b>{i.name}</b>
                <small>{i.desc}</small>
                <span className="count">{countFor(i.name)} امتحان</span>
              </button>
            ))}
          </div>
        </section>

        <section className="block">
          <h2 className="title">تخصصات التكوين المهني</h2>
          <p className="sub">كنجمعو أكبر عدد من الفروض وEFM وEFF لكل تخصص. التخصصات اللي فيها 0 باقي كنقلبو ليها على امتحانات.</p>
          <div className="spec-list">
            {data.specialties.map((s) => (
              <button
                key={s}
                className={`spec ${filters.spec === s ? "active" : ""}`}
                onClick={() => { setFilters({ spec: s }); router.push("/examens"); }}
              >
                <span dir="auto">{s}</span> <span className="n">({specCount(s)})</span>
              </button>
            ))}
          </div>
        </section>

        <section className="block">
          <h2 className="title">شعب CMC بني ملال</h2>
          <p className="sub">
            مدينة المهن والكفاءات بني ملال فيها 48 شعبة في 10 أقطاب (19 تقني متخصص، 16 تقني، 9 تأهيل، 4 تأهيلية).
            هنا الشعب ديال تقني متخصص وتقني، مع عدد الفروض وEFM وEFF لكل شعبة — اللي فيها 0 باقي كنقلبو ليها.
            برك على شعبة باش تشوف امتحاناتها.
          </p>
          <div className="cmc-grid">
            {data.cmcSpecialties.map((s) => (
              <button
                key={s.name}
                className="cmc-card"
                onClick={() => { setFilters({ inst: "CMC", spec: s.name }); router.push("/examens"); }}
              >
                <span className="cmc-name" dir="auto">{s.name}</span>
                <span className="badge">{s.level}</span>
                <span className="cmc-counts">
                  <span>Contrôle <b>{cmcTypeCount(s.name, "controle")}</b></span>
                  <span>EFM <b>{cmcTypeCount(s.name, "efm")}</b></span>
                  <span>EFF <b>{cmcTypeCount(s.name, "eff")}</b></span>
                </span>
              </button>
            ))}
          </div>
        </section>

        <section className="block">
          <h2 className="title">كيفاش كيتجمعو الامتحانات؟</h2>
          <p className="sub">الذكاء الاصطناعي كيساعد في الجمع والتصنيف، ولكن النشر كيبقى بموافقة الإدارة بعد المراجعة.</p>
          <div className="steps">
            <div className="step"><div className="num">1</div><b>البحث</b><p>AI كيقلب في المصادر الموثوقة على امتحانات جديدة.</p></div>
            <div className="step"><div className="num">2</div><b>التصنيف</b><p>كيصنف كل امتحان حسب المؤسسة والتخصص والسنة والنوع.</p></div>
            <div className="step"><div className="num">3</div><b>المراجعة</b><p>الإدارة كتراجع المصدر والمعلومات وتوافق قبل النشر.</p></div>
            <div className="step"><div className="num">4</div><b>النشر</b><p>الامتحان الموافق عليه كيبان في الموقع مع رابط المصدر.</p></div>
          </div>
        </section>
      </div>
    </>
  );
}

/* ---------- الامتحانات ---------- */
export function ExamsView() {
  const { allExams, filters, setFilters } = useExams();
  const { q, inst, spec, year, type, moduleFilter, level, onlyCorr } = filters;

  const years = useMemo(
    () => Array.from(new Set(allExams.map((e) => e.year).filter(Boolean))).sort((a, b) => (b as number) - (a as number)),
    [allExams]
  );
  const modules = useMemo(
    () => Array.from(new Set(allExams.map((e) => e.module).filter(Boolean))).sort() as string[],
    [allExams]
  );

  const matchesOtherFilters = (e: (typeof allExams)[number]) => {
    const hay = `${e.title} ${e.specialty} ${e.institution} ${e.variant} ${e.year ?? ""} ${e.type} ${e.module ?? ""} ${TYPE_LABEL[e.type] ?? ""}`.toLowerCase();
    return (
      hay.includes(q.trim().toLowerCase()) &&
      examMatchesInstitution(e, inst) &&
      examMatchesSpecialty(e, spec) &&
      (year === "الكل" || String(e.year) === year) &&
      (moduleFilter === "الكل" || (e.module ?? "") === moduleFilter) &&
      (level === "الكل" || String(e.level ?? "") === level) &&
      (!onlyCorr || e.hasCorrection)
    );
  };
  const typeTabs = TYPE_TABS.filter(
    (t) => t.id !== "concours" || allExams.some((e) => e.type === "concours")
  );
  const typeCount = (id: string) =>
    allExams.filter((e) => matchesOtherFilters(e) && (id === "all" || e.type === id)).length;
  const results = allExams.filter(
    (e) => matchesOtherFilters(e) && (type === "all" || e.type === type)
  );
  const activeTypeLabel = TYPE_TABS.find((t) => t.id === type)?.label ?? "الكل";

  return (
    <div className="wrap">
      <section className="block">
        <h2 className="title">البحث في الامتحانات</h2>
        <p className="sub">اختر النوع أولاً — فروض / Contrôle أو EFM أو EFF — ومن بعد صفّي حسب المؤسسة والتخصص والسنة.</p>
        <div className="type-tabs" role="tablist" aria-label="نوع الامتحان">
          {typeTabs.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={type === t.id}
              className={`type-tab ${type === t.id ? "active" : ""}`}
              onClick={() => setFilters({ type: t.id })}
            >
              <span>{t.label}</span>
              <span className="type-count">{typeCount(t.id)}</span>
            </button>
          ))}
        </div>
        <div className="filters">
          <input type="search" placeholder="مثال: Développement Digital أو EFF 2025…" value={q} onChange={(e) => setFilters({ q: e.target.value })} aria-label="بحث" />
          <div className="selects">
            <label>المؤسسة
              <select value={inst} onChange={(e) => setFilters({ inst: e.target.value })}>
                <option>الكل</option>
                {data.institutions.map((i) => <option key={i.id}>{i.name}</option>)}
              </select>
            </label>
            <label>التخصص
              <select value={spec} onChange={(e) => setFilters({ spec: e.target.value })}>
                <option>الكل</option>
                {Array.from(new Set([...data.specialties, ...data.cmcSpecialties.map((s) => s.name)])).map((s) => <option key={s}>{s}</option>)}
              </select>
            </label>
            <label>السنة
              <select value={year} onChange={(e) => setFilters({ year: e.target.value })}>
                <option>الكل</option>
                {years.map((y) => <option key={String(y)}>{y}</option>)}
              </select>
            </label>
            <label>الوحدة / Module
              <select value={moduleFilter} onChange={(e) => setFilters({ moduleFilter: e.target.value })}>
                <option>الكل</option>
                {modules.map((m) => <option key={m}>{m}</option>)}
              </select>
            </label>
            <label>السنة الدراسية
              <select value={level} onChange={(e) => setFilters({ level: e.target.value })}>
                <option value="الكل">الكل</option>
                <option value="1">السنة الأولى</option>
                <option value="2">السنة الثانية</option>
              </select>
            </label>
          </div>
          <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 14 }}>
            <input type="checkbox" checked={onlyCorr} onChange={(e) => setFilters({ onlyCorr: e.target.checked })} />
            غير الامتحانات اللي معاها التصحيح
          </label>
        </div>

        <p className="result-line">{results.length} نتيجة{type !== "all" && <> في <b>{activeTypeLabel}</b></>}</p>
        {results.length === 0 ? (
          <div className="empty">
            {type === "all"
              ? <>ما كاين حتى امتحان مطابق دابا. هاد القسم باقي كيتعمر — <Link href="/envoyer">اقترح علينا امتحان</Link> وغادي نراجعوه ونزيدوه.</>
              : <>ما كاين حتى {activeTypeLabel} مطابق لهاد الاختيارات دابا. جرّب تبدل المؤسسة أو التخصص أو السنة، أو <Link href="/envoyer">اقترح علينا واحد</Link> وغادي نراجعوه ونزيدوه.</>}
          </div>
        ) : (
          <div className="cards">
            {results.map((e) => <ExamCard key={e.id} exam={e} />)}
          </div>
        )}
      </section>
    </div>
  );
}

/* ---------- المفضلة ---------- */
export function FavorisView() {
  const { allExams, favorites } = useExams();
  const favExams = allExams.filter((e) => favorites.includes(e.id));
  return (
    <div className="wrap">
      <section className="block">
        <h2 className="title">المفضلة ★</h2>
        <p className="sub">الامتحانات اللي حفظتي بالنجمة، محفوظة في هاد الجهاز.</p>
        {favExams.length === 0 ? (
          <div className="empty">
            ما عندك حتى امتحان في المفضلة دابا. روح لـ<Link href="/examens"> الامتحانات</Link> وبرك على ☆ حدا أي امتحان باش تحفظو هنا.
          </div>
        ) : (
          <>
            <p className="result-line">{favExams.length} امتحان محفوظ</p>
            <div className="cards">
              {favExams.map((e) => <ExamCard key={e.id} exam={e} />)}
            </div>
          </>
        )}
      </section>
    </div>
  );
}

/* ---------- إرسال امتحان ---------- */
export function EnvoyerView() {
  const { suggestions, addSuggestion } = useExams();
  const [sent, setSent] = useState(false);
  const [form, setForm] = useState({
    title: "", url: "", institution: data.institutions[0]?.name ?? "",
    specialty: "", type: "efm", module: "",
  });

  async function submitSuggestion(ev: React.FormEvent) {
    ev.preventDefault();
    // Send to backend for admin review; keep a local copy for the sender.
    try {
      await fetch("/api/submissions", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
    } catch { /* local copy below still saved */ }
    addSuggestion({ ...form, at: new Date().toISOString() });
    setForm({ title: "", url: "", institution: data.institutions[0]?.name ?? "", specialty: "", type: "efm", module: "" });
    setSent(true);
  }

  return (
    <div className="wrap">
      <section className="block" style={{ paddingBottom: 10 }}>
        <h2 className="title">إرسال امتحان</h2>
        <p className="sub">عندك رابط امتحان أو تصحيح؟ صيفطو لينا، غادي يتراجع في لوحة التحكم قبل ما يتنشر.</p>
        <form className="suggest" onSubmit={submitSuggestion}>
          {sent && <div className="ok">توصلنا بالاقتراح، شكراً! غادي يتراجع قبل النشر.</div>}
          <label>عنوان الامتحان
            <input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="مثال: EFF Développement Digital 2025 V2" />
          </label>
          <label>رابط الامتحان
            <input required type="url" dir="ltr" value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} placeholder="https://…" />
          </label>
          <div className="selects" style={{ gridTemplateColumns: "1fr 1fr" }}>
            <label>المؤسسة
              <select value={form.institution} onChange={(e) => setForm({ ...form, institution: e.target.value })}>
                {data.institutions.map((i) => <option key={i.id}>{i.name}</option>)}
              </select>
            </label>
            <label>التخصص
              <input value={form.specialty} onChange={(e) => setForm({ ...form, specialty: e.target.value })} placeholder="التخصص" />
            </label>
            <label>النوع
              <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
                <option value="controle">فرض / Contrôle</option>
                <option value="efm">EFM</option>
                <option value="eff">EFF</option>
              </select>
            </label>
            <label>الوحدة / Module
              <input dir="ltr" value={form.module} onChange={(e) => setForm({ ...form, module: e.target.value })} placeholder="M104" />
            </label>
          </div>
          <button className="btn" type="submit" style={{ justifySelf: "start" }}>إرسال الاقتراح</button>
        </form>
        {suggestions.length > 0 && (
          <div className="pending">
            <b>اقتراحاتك المحفوظة للمراجعة ({suggestions.length}):</b>
            <ul>
              {suggestions.map((s, i) => (
                <li key={i}>{s.title} — {s.institution} — <a href={s.url} target="_blank" rel="noopener noreferrer">{s.url}</a></li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}

/* ---------- التنبيهات ---------- */
export function NotificationsView() {
  const { allExams, setViewer } = useExams();
  const [notifySpec, setNotifySpec] = useState("");
  const [notifyMsg, setNotifyMsg] = useState("");

  useEffect(() => {
    try { setNotifySpec(localStorage.getItem("exam-notify-specialty") ?? ""); } catch { /* ignore */ }
  }, []);

  const newestInSpec = notifySpec
    ? allExams.filter((e) => e.specialty === notifySpec).sort((a, b) => (b.year ?? 0) - (a.year ?? 0)).slice(0, 5)
    : [];

  async function enableNotify() {
    if (!notifySpec) { setNotifyMsg("اختر الشعبة أولاً."); return; }
    try { localStorage.setItem("exam-notify-specialty", notifySpec); } catch { /* ignore */ }
    if ("Notification" in window) {
      const perm = await Notification.requestPermission().catch(() => "denied");
      if (perm === "granted") {
        new Notification("Examini — امتحاناتي", { body: `غادي نعلموك بالامتحانات الجديدة في ${notifySpec}` });
        setNotifyMsg("تم تفعيل التنبيهات لهاد الشعبة.");
        return;
      }
    }
    setNotifyMsg("تحفظات الشعبة. التنبيهات ديال المتصفح ما مفعّلاش، ولكن غادي تشوف الجديد هنا في الموقع.");
  }

  return (
    <div className="wrap">
      <section className="block">
        <h2 className="title">التنبيهات — امتحانات جديدة في شعبتك</h2>
        <p className="sub">اختر شعبتك وفعّل التنبيه، وغادي يبان ليك هنا أحدث الامتحانات ديالها.</p>
        <div className="notify-row">
          <select value={notifySpec} onChange={(e) => setNotifySpec(e.target.value)} aria-label="شعبة التنبيهات">
            <option value="">اختر الشعبة…</option>
            {data.specialties.map((s) => <option key={s}>{s}</option>)}
          </select>
          <button type="button" className="btn" onClick={enableNotify}>فعّل التنبيهات</button>
        </div>
        {notifyMsg && <p className="ok" style={{ marginTop: 10 }}>{notifyMsg}</p>}
        {notifySpec && newestInSpec.length === 0 && (
          <div className="empty" style={{ marginTop: 14 }}>ما كاين حتى امتحان في هاد الشعبة دابا — ملي يتزاد واحد غادي يبان ليك هنا.</div>
        )}
        {newestInSpec.length > 0 && (
          <ul className="newest-list">
            {newestInSpec.map((e) => (
              <li key={e.id}>
                <button type="button" onClick={() => setViewer(e)}>{e.title}</button>
                <span>{TYPE_LABEL[e.type] ?? e.type}{e.year ? ` · ${e.year}` : ""}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
