"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  data, TYPE_TABS, examMatchesInstitution, examMatchesSpecialty,
  examMatchesQuery, searchExams, specialtyPath, sortByNewest, examCreatedTime,
} from "./exam-data";
import { useLang, typeLabel, typeTabLabel, institutionName, institutionDesc, cmcLevel } from "./i18n";
import { useExams } from "./ExamProvider";
import ExamCard from "./ExamCard";
import { ClockIcon, CheckIcon } from "./icons";

/* ---------- الرئيسية ---------- */
export function HomeView() {
  const { lang, t } = useLang();
  const router = useRouter();
  const { allExams, filters, setFilters, setViewer } = useExams();
  const [heroFocused, setHeroFocused] = useState(false);
  const countFor = (name: string) => allExams.filter((e) => examMatchesInstitution(e, name)).length;
  const specCount = (s: string) => allExams.filter((e) => e.specialty === s || e.cmcSpecialty === s).length;
  const heroSuggestions = filters.q.trim()
    ? searchExams(allExams, filters.q).slice(0, 5)
    : [];
  const cmcTypeCount = (spec: string, type: string) =>
    allExams.filter((e) => examMatchesInstitution(e, "CMC") && e.cmcSpecialty === spec && e.type === type).length;

  return (
    <>
      <div className="hero">
        <div className="wrap">
          <h1>{t.heroTitle}</h1>
<p>{t.heroText(t.region)}</p>
          <form
            className="hero-search"
            onSubmit={(ev) => { ev.preventDefault(); router.push("/examens"); }}
          >
            <input
              type="search"
              placeholder={t.heroPlaceholder}
              value={filters.q}
              onChange={(e) => setFilters({ q: e.target.value })}
              onFocus={() => setHeroFocused(true)}
              onBlur={() => setTimeout(() => setHeroFocused(false), 150)}
              aria-label={t.heroSearchLabel}
            />
            <button type="submit">{t.search}</button>
            {heroFocused && filters.q.trim() && (
              <div className="hero-suggestions">
                {heroSuggestions.length === 0 ? (
                  <p className="hero-suggestion-empty">
                    {lang === "ar" ? "ما لقينا حتى امتحان مطابق لهاد البحث." : "Aucun examen ne correspond à cette recherche."}
                  </p>
                ) : (
                  heroSuggestions.map((e) => (
                    <button
                      key={e.id}
                      type="button"
                      className="hero-suggestion"
                      onMouseDown={(ev) => ev.preventDefault()}
                      onClick={() => setViewer(e)}
                    >
                      <span className={`badge type type-${e.type}`}>{typeLabel(e.type, t)}</span>
                      <span className="hero-suggestion-title" dir="auto">{e.title}</span>
                      <span className="hero-suggestion-meta" dir="auto">
                        {e.specialty}{e.module ? ` · ${e.module}` : ""}{e.year ? ` · ${e.year}` : ""}
                      </span>
                    </button>
                  ))
                )}
              </div>
            )}
          </form>
          <div className="stats">
            <div className="stat"><b>{allExams.length}</b><small>{t.statExams}</small></div>
            <div className="stat"><b>{allExams.filter((e) => e.hasCorrection).length}</b><small>{t.statCorrection}</small></div>
            <div className="stat"><b>{data.specialties.length}</b><small>{t.statSpecialties}</small></div>
            <div className="stat"><b>{data.institutions.length}</b><small>{t.statInstitutions}</small></div>
          </div>
        </div>
      </div>

      <div className="wrap">
        <section className="block">
          <h2 className="title">{t.chooseInstitution}</h2>
          <p className="sub">{t.chooseInstitutionSub}</p>
          <div className="inst-grid">
            {data.institutions.map((i) => (
              <button
                key={i.id}
                className={`inst ${filters.inst === i.name ? "active" : ""}`}
                onClick={() => { setFilters({ inst: i.name }); router.push("/examens"); }}
              >
                <b>{institutionName(i.id, i.name, lang)}</b>
                <small>{institutionDesc(i.id, i.desc, lang)}</small>
                <span className="count">{t.examCount(countFor(i.name))}</span>
              </button>
            ))}
          </div>
        </section>

        <section className="block">
          <h2 className="title">{t.vocationalSpecialties}</h2>
          <p className="sub">{t.vocationalSub}</p>
          <div className="spec-list">
            {data.specialties.map((s) => (
              <Link key={s} href={specialtyPath(s)} className="spec">
                <span dir="auto">{s}</span> <span className="n">({specCount(s)})</span>
              </Link>
            ))}
          </div>
        </section>

        <section className="block">
          <h2 className="title">{t.cmcTitle}</h2>
          <p className="sub">{t.cmcSub}</p>
          <div className="cmc-grid">
            {data.cmcSpecialties.map((s) => (
              <Link key={s.name} href={specialtyPath(s.name)} className="cmc-card">
                <span className="cmc-name" dir="auto">{s.name}</span>
                <span className="badge">{cmcLevel(s.level, lang)}</span>
                <span className="cmc-counts">
                  <span>Contrôle <b>{cmcTypeCount(s.name, "controle")}</b></span>
                  <span>EFM <b>{cmcTypeCount(s.name, "efm")}</b></span>
                  <span>EFF <b>{cmcTypeCount(s.name, "eff")}</b></span>
                </span>
              </Link>
            ))}
          </div>
        </section>

        <section className="block">
          <h2 className="title">{t.howTitle}</h2>
          <p className="sub">{t.howSub}</p>
          <div className="steps">
            <div className="step"><div className="num">1</div><b>{t.step1}</b><p>{t.step1Text}</p></div>
            <div className="step"><div className="num">2</div><b>{t.step2}</b><p>{t.step2Text}</p></div>
            <div className="step"><div className="num">3</div><b>{t.step3}</b><p>{t.step3Text}</p></div>
            <div className="step"><div className="num">4</div><b>{t.step4}</b><p>{t.step4Text}</p></div>
          </div>
        </section>
      </div>
    </>
  );
}

/* ---------- الامتحانات ---------- */
export function ExamsView() {
  const { lang, t } = useLang();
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

  const matchesOtherFilters = (e: (typeof allExams)[number]) => (
    examMatchesQuery(e, q) &&
    examMatchesInstitution(e, inst) &&
    examMatchesSpecialty(e, spec) &&
    (year === "الكل" || String(e.year) === year) &&
    (moduleFilter === "الكل" || (e.module ?? "") === moduleFilter) &&
    (level === "الكل" || String(e.level ?? "") === level) &&
    (!onlyCorr || e.hasCorrection || !!e.correctionUrl)
  );
  const typeTabs = TYPE_TABS.filter(
    (t) => t.id !== "concours" || allExams.some((e) => e.type === "concours")
  );
  const typeCount = (id: string) =>
    allExams.filter((e) => matchesOtherFilters(e) && (id === "all" || e.type === id)).length;
  const results = allExams.filter(
    (e) => matchesOtherFilters(e) && (type === "all" || e.type === type)
  );
  const activeTypeLabel = typeTabLabel(type, t);

  return (
    <div className="wrap">
      <section className="block">
        <h2 className="title">{t.examsTitle}</h2>
        <p className="sub">{t.examsSub}</p>
        <div className="type-tabs" role="tablist" aria-label={t.typeLabel}>
          {typeTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={type === tab.id}
              className={`type-tab ${type === tab.id ? "active" : ""}`}
              onClick={() => setFilters({ type: tab.id })}
            >
              <span>{typeTabLabel(tab.id, t)}</span>
              <span className="type-count">{typeCount(tab.id)}</span>
            </button>
          ))}
        </div>
        <div className="filters">
          <input type="search" placeholder={t.searchPlaceholder} value={q} onChange={(e) => setFilters({ q: e.target.value })} aria-label={t.search} />
          <div className="selects">
            <label>{t.institution}
              <select value={inst} onChange={(e) => setFilters({ inst: e.target.value })}>
                <option value="الكل">{t.all}</option>
                {data.institutions.map((i) => <option key={i.id} value={i.name}>{institutionName(i.id, i.name, lang)}</option>)}
              </select>
            </label>
            <label>{t.specialty}
              <select value={spec} onChange={(e) => setFilters({ spec: e.target.value })}>
                <option value="الكل">{t.all}</option>
                {Array.from(new Set([...data.specialties, ...data.cmcSpecialties.map((s) => s.name)])).map((s) => <option key={s}>{s}</option>)}
              </select>
            </label>
            <label>{t.year}
              <select value={year} onChange={(e) => setFilters({ year: e.target.value })}>
                <option value="الكل">{t.all}</option>
                {years.map((y) => <option key={String(y)}>{y}</option>)}
              </select>
            </label>
            <label>{t.module}
              <select value={moduleFilter} onChange={(e) => setFilters({ moduleFilter: e.target.value })}>
                <option value="الكل">{t.all}</option>
                {modules.map((m) => <option key={m}>{m}</option>)}
              </select>
            </label>
            <label>{t.schoolYear}
              <select value={level} onChange={(e) => setFilters({ level: e.target.value })}>
                <option value="الكل">{t.all}</option>
                <option value="1">{t.level1}</option>
                <option value="2">{t.level2}</option>
              </select>
            </label>
          </div>
          <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 14 }}>
            <input type="checkbox" checked={onlyCorr} onChange={(e) => setFilters({ onlyCorr: e.target.checked })} />
            {t.onlyCorrection}
          </label>
        </div>

        <p className="result-line">{t.results(results.length)}{type !== "all" && <> {t.resultsIn} <b>{activeTypeLabel}</b></>}</p>
        {results.length === 0 ? (
          <div className="empty">
            {type === "all"
              ? <>{t.emptyAllBefore}<Link href="/envoyer">{t.emptyAllLink}</Link>{t.emptyAllAfter}</>
              : <>{t.emptyType(activeTypeLabel)}<Link href="/envoyer">{t.emptyTypeLink}</Link>{t.emptyTypeAfter}</>}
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
  const { lang, t } = useLang();
  const { allExams, favorites, recent, clearRecent } = useExams();
  const favExams = favorites
    .map((id) => allExams.find((e) => e.id === id))
    .filter((e): e is (typeof allExams)[number] => !!e);
  const recentExams = recent
    .map((id) => allExams.find((e) => e.id === id))
    .filter((e): e is (typeof allExams)[number] => !!e)
    .slice(0, 10);
  return (
    <div className="wrap">
      <section className="block">
        <h2 className="title">{t.favoritesTitle}</h2>
        <p className="sub">{t.favoritesSub}</p>
        {favExams.length === 0 ? (
          <div className="empty">
            {t.favoritesEmptyBefore}<Link href="/examens">{t.favoritesEmptyLink}</Link>{t.favoritesEmptyAfter}
          </div>
        ) : (
          <>
            <p className="result-line">{t.favoritesSaved(favExams.length)}</p>
            <div className="cards">
              {favExams.map((e) => <ExamCard key={e.id} exam={e} />)}
            </div>
          </>
        )}
      </section>
      <section className="block">
        <div className="section-head-row">
          <h2 className="title">
            <ClockIcon size={20} /> {lang === "ar" ? "آخر ما شفتي" : "Consultés récemment"}
          </h2>
          {recentExams.length > 0 && (
            <button type="button" className="btn ghost small-btn" onClick={clearRecent}>
              {lang === "ar" ? "مسح السجل" : "Effacer l'historique"}
            </button>
          )}
        </div>
        <p className="sub">
          {lang === "ar"
            ? "آخر 10 امتحانات فتحتي، محفوظة في هاد الجهاز باش ترجع ليها بسرعة."
            : "Les 10 derniers examens ouverts, conservés sur cet appareil pour y revenir vite."}
        </p>
        {recentExams.length === 0 ? (
          <div className="empty">
            {lang === "ar"
              ? "ما شفتي حتى امتحان باقي. ملي تفتح واحد غادي يبان ليك هنا."
              : "Vous n'avez encore ouvert aucun examen. Il apparaîtra ici dès la première consultation."}
          </div>
        ) : (
          <div className="cards">
            {recentExams.map((e) => <ExamCard key={e.id} exam={e} />)}
          </div>
        )}
      </section>
    </div>
  );
}

/* ---------- إرسال امتحان ---------- */
export function EnvoyerView() {
  const { lang, t } = useLang();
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
        <h2 className="title">{t.submitTitle}</h2>
        <p className="sub">{t.submitSub}</p>
        <form className="suggest" onSubmit={submitSuggestion}>
          {sent && <div className="ok">{t.submitOk}</div>}
          <label>{t.examTitle}
            <input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder={t.examTitlePlaceholder} />
          </label>
          <label>{t.examLink}
            <input required type="url" dir="ltr" value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} placeholder="https://…" />
          </label>
          <div className="selects" style={{ gridTemplateColumns: "1fr 1fr" }}>
            <label>{t.institution}
              <select value={form.institution} onChange={(e) => setForm({ ...form, institution: e.target.value })}>
                {data.institutions.map((i) => <option key={i.id} value={i.name}>{institutionName(i.id, i.name, lang)}</option>)}
              </select>
            </label>
            <label>{t.specialty}
              <input value={form.specialty} onChange={(e) => setForm({ ...form, specialty: e.target.value })} placeholder={t.specialtyPlaceholder} />
            </label>
            <label>{t.type}
              <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
                <option value="controle">{t.typeControleOne}</option>
                <option value="efm">EFM</option>
                <option value="eff">EFF</option>
              </select>
            </label>
            <label>{t.module}
              <input dir="ltr" value={form.module} onChange={(e) => setForm({ ...form, module: e.target.value })} placeholder="M104" />
            </label>
          </div>
          <button className="btn" type="submit" style={{ justifySelf: "start" }}>{t.submitButton}</button>
        </form>
        {suggestions.length > 0 && (
          <div className="pending">
            <b>{t.yourSuggestions(suggestions.length)}</b>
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
  const { lang, t } = useLang();
  const { allExams, setViewer, newExams, newCount, isFirstVisit, markNotificationsSeen } = useExams();
  const [notifySpec, setNotifySpec] = useState("");
  const [notifyMsg, setNotifyMsg] = useState("");

  useEffect(() => {
    try { setNotifySpec(localStorage.getItem("exam-notify-specialty") ?? ""); } catch { /* ignore */ }
  }, []);

  /* أحدث الامتحانات حسب تاريخ الإضافة؛ أول زيارة: آخر 5 بلا وسم "جديد" */
  const newest = sortByNewest(allExams).slice(0, isFirstVisit ? 5 : 20);
  const newIds = new Set(newExams.map((e) => e.id));
  const formatDate = (e: (typeof allExams)[number]) => {
    const time = examCreatedTime(e);
    if (!time) return e.year ? String(e.year) : "";
    try {
      return new Intl.DateTimeFormat(lang === "ar" ? "ar-MA" : "fr-FR", {
        day: "numeric", month: "short", year: "numeric",
      }).format(new Date(time));
    } catch {
      return new Date(time).toISOString().slice(0, 10);
    }
  };

  const newestInSpec = notifySpec
    ? sortByNewest(allExams.filter((e) => e.specialty === notifySpec || e.cmcSpecialty === notifySpec)).slice(0, 5)
    : [];

  async function enableNotify() {
    if (!notifySpec) { setNotifyMsg(t.notifyChooseFirst); return; }
    try { localStorage.setItem("exam-notify-specialty", notifySpec); } catch { /* ignore */ }
    if ("Notification" in window) {
      const perm = await Notification.requestPermission().catch(() => "denied");
      if (perm === "granted") {
        new Notification(t.footerTitle, { body: t.notifyBody(notifySpec) });
        setNotifyMsg(t.notifyEnabled);
        return;
      }
    }
    setNotifyMsg(t.notifySaved);
  }

  return (
    <div className="wrap">
      <section className="block">
        <h2 className="title">{t.notificationsTitle}</h2>
        <p className="sub">{t.notificationsSub}</p>

        <div className="section-head-row">
          <h3 className="notif-subtitle">
            {isFirstVisit
              ? (lang === "ar" ? "آخر الامتحانات المضافة" : "Derniers examens ajoutés")
              : newCount > 0
                ? (lang === "ar" ? `امتحانات جديدة منذ آخر زيارة (${newCount})` : `Nouveaux examens depuis votre dernière visite (${newCount})`)
                : (lang === "ar" ? "أحدث الامتحانات" : "Examens les plus récents")}
          </h3>
          {(newCount > 0 || isFirstVisit) && (
            <button type="button" className="btn ghost small-btn" onClick={markNotificationsSeen}>
              <CheckIcon size={16} />
              {lang === "ar" ? "تعليم الكل كمقروء" : "Tout marquer comme lu"}
            </button>
          )}
        </div>
        {!isFirstVisit && newCount === 0 && (
          <p className="notif-none">
            {lang === "ar"
              ? "ما كاين حتى امتحان جديد منذ آخر زيارة ديالك."
              : "Aucun nouvel examen depuis votre dernière visite."}
          </p>
        )}
        {newest.length === 0 ? (
          <div className="empty">{t.notifyEmpty}</div>
        ) : (
          <ul className="newest-list notif-list">
            {newest.map((e) => (
              <li key={e.id} className={newIds.has(e.id) ? "is-new" : ""}>
                <button type="button" onClick={() => setViewer(e)}>
                  <span dir="auto">{e.title}</span>
                  {newIds.has(e.id) && (
                    <span className="badge new-badge">{lang === "ar" ? "جديد" : "Nouveau"}</span>
                  )}
                </button>
                <span dir="auto">
                  {typeLabel(e.type, t)} · {e.specialty}
                  {formatDate(e) ? ` · ${formatDate(e)}` : ""}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="block">
        <h3 className="notif-subtitle">
          {lang === "ar" ? "تنبيهات شعبتك" : "Alertes pour votre filière"}
        </h3>
        <div className="notify-row">
          <select value={notifySpec} onChange={(e) => setNotifySpec(e.target.value)} aria-label={t.notifySpecialtyLabel}>
            <option value="">{t.chooseSpecialty}</option>
            {data.specialties.map((s) => <option key={s}>{s}</option>)}
          </select>
          <button type="button" className="btn" onClick={enableNotify}>{t.enableNotifications}</button>
        </div>
        {notifyMsg && <p className="ok" style={{ marginTop: 10 }}>{notifyMsg}</p>}
        {notifySpec && newestInSpec.length === 0 && (
          <div className="empty" style={{ marginTop: 14 }}>{t.notifyEmpty}</div>
        )}
        {newestInSpec.length > 0 && (
          <ul className="newest-list">
            {newestInSpec.map((e) => (
              <li key={e.id}>
                <button type="button" onClick={() => setViewer(e)}>{e.title}</button>
                <span>{typeLabel(e.type, t)}{e.year ? ` · ${e.year}` : ""}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
