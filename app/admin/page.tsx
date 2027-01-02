"use client";
import { useEffect, useState } from "react";
import { data, type Exam, type Suggestion } from "@/components/exam-data";
import { useLang, typeLabel, institutionName, institutionNameByValue } from "@/components/i18n";

const EMPTY = {
  type: "efm", title: "", institution: data.institutions[0]?.name ?? "",
  specialty: "", module: "", level: "0", year: "", session: "",
  variant: "", hasCorrection: false, sourceUrl: "", sourceName: "", pdfUrl: "",
  correctionUrl: "",
};

type ExamExt = Exam & { correctionUrl?: string; createdAt?: string };
type ExamStat = { views: number; downloads: number };
type CalendarEvent = {
  id: string; title: string; institution: string; specialty: string;
  type: string; date: string; note?: string;
};
const EMPTY_EVENT = {
  title: "", institution: data.institutions[0]?.name ?? "",
  specialty: "", type: "eff", date: "", note: "",
};

export default function AdminPage() {
  const { lang, t } = useLang();
  const [auth, setAuth] = useState<null | boolean>(null);
  const [configured, setConfigured] = useState(true);
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState<(Suggestion & { id: string })[]>([]);
  const [published, setPublished] = useState<Exam[]>([]);
  const [form, setForm] = useState(EMPTY);
  const [msg, setMsg] = useState("");
  const [collectUrl, setCollectUrl] = useState("");
  const [collectBusy, setCollectBusy] = useState(false);
  const [collectInfo, setCollectInfo] = useState<null | {
    pages: number; source: string; classification: string; directPdf: boolean;
  }>(null);
  const [searchForm, setSearchForm] = useState({
    institution: "OFPPT / ISTA", specialty: "", specialtyMode: "all", type: "all", limit: "5",
  });
  const [stats, setStats] = useState<Record<string, ExamStat>>({});
  const [calendarEvents, setCalendarEvents] = useState<CalendarEvent[]>([]);
  const [eventForm, setEventForm] = useState(EMPTY_EVENT);
  const [searchBusy, setSearchBusy] = useState(false);
  const [searchResult, setSearchResult] = useState<null | {
    sources?: { source: string; status: string; detail: string }[];
    candidates?: { id: number; title: string; url: string; pages: number | null; year: number | null }[];
    results?: { id: number; title: string; status: string; error?: string; pages?: number }[];
    newCount?: number;
  }>(null);

  async function loadStats() {
    try {
      const r = await fetch("/api/stats");
      const j = r.ok ? await r.json() : {};
      setStats(j.stats ?? {});
    } catch { setStats({}); }
  }
  async function loadCalendar() {
    try {
      const r = await fetch("/api/calendar");
      const j = r.ok ? await r.json() : {};
      setCalendarEvents(j.events ?? []);
    } catch { setCalendarEvents([]); }
  }

  async function load() {
    const [subs, exams] = await Promise.all([
      fetch("/api/submissions").then((r) => (r.ok ? r.json() : { submissions: [] })),
      fetch("/api/exams").then((r) => (r.ok ? r.json() : { exams: [] })),
    ]);
    setPending(subs.submissions ?? []);
    const seedIds = new Set(data.exams.map((e) => e.id));
    setPublished((exams.exams ?? []).filter((e: Exam) => !seedIds.has(e.id)));
    loadStats();
    loadCalendar();
  }

  useEffect(() => {
    fetch("/api/admin/login").then((r) => r.json()).then((j) => {
      setAuth(Boolean(j.authenticated)); setConfigured(j.configured !== false);
      if (j.authenticated) load();
    }).catch(() => setAuth(false));
  }, []);

  async function login(e: React.FormEvent) {
    e.preventDefault();
    const r = await fetch("/api/admin/login", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });
    if (r.ok) { setAuth(true); setPassword(""); setMsg(""); load(); }
    else setMsg((await r.json().catch(() => ({}))).error ?? t.wrongPassword);
  }
  async function logout() {
    await fetch("/api/admin/logout", { method: "POST" });
    setAuth(false); setPending([]); setPublished([]);
    setStats({}); setCalendarEvents([]);
  }

  async function addCalendarEvent(e: React.FormEvent) {
    e.preventDefault();
    const r = await fetch("/api/calendar", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...eventForm, note: eventForm.note.trim() || undefined }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { setMsg(j.error ?? t.genericProblem); return; }
    setEventForm({ ...EMPTY_EVENT, institution: eventForm.institution, type: eventForm.type });
    setMsg(t.calendarAdded);
    if (j.event) {
      setCalendarEvents((prev) => [...prev, j.event].sort((a, b) => a.date.localeCompare(b.date)));
    } else {
      loadCalendar();
    }
  }
  async function removeCalendarEvent(id: string) {
    const r = await fetch(`/api/calendar?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    if (!r.ok) { setMsg((await r.json().catch(() => ({}))).error ?? t.genericProblem); return; }
    setCalendarEvents((prev) => prev.filter((ev) => ev.id !== id));
    setMsg(t.calendarDeleted);
  }

  async function addExam(e: React.FormEvent) {
    e.preventDefault();
    const r = await fetch("/api/exams", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...form,
        year: form.year.trim() ? Number(form.year) : null,
        level: Number(form.level) || 0,
        correctionUrl: form.correctionUrl.trim() || undefined,
        hasCorrection: form.hasCorrection || Boolean(form.correctionUrl.trim()),
      }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { setMsg(j.error ?? t.genericProblem); return; }
    setPublished((prev) => [j.exam, ...prev]);
    setForm({ ...EMPTY, type: form.type, institution: form.institution });
    setMsg(t.publishedMsg(j.exam.title));
    window.dispatchEvent(new Event("exam-local-updated"));
  }

  async function moderate(id: string, action: "approve" | "reject") {
    const r = await fetch(`/api/submissions/${encodeURIComponent(id)}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { setMsg(j.error ?? t.genericProblem); return; }
    setPending((prev) => prev.filter((s) => s.id !== id));
    if (j.exam) setPublished((prev) => [j.exam, ...prev]);
    setMsg(action === "approve" ? t.approvedMsg : t.rejectedMsg);
    window.dispatchEvent(new Event("exam-local-updated"));
  }
  const approve = (i: number) => moderate(pending[i].id, "approve");
  const reject = (i: number) => moderate(pending[i].id, "reject");
  async function removePublished(i: number) {
    const exam = published[i];
    const r = await fetch(`/api/exams/${encodeURIComponent(exam.id)}`, { method: "DELETE" });
    if (!r.ok) { setMsg((await r.json().catch(() => ({}))).error ?? t.genericProblem); return; }
    setPublished((prev) => prev.filter((_, j) => j !== i));
    setMsg(t.deletedMsg);
    window.dispatchEvent(new Event("exam-local-updated"));
  }

  async function uploadPdf(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setMsg(t.uploadingPdf);
    const body = new FormData();
    body.append("file", file);
    const r = await fetch("/api/admin/upload-pdf", { method: "POST", body });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { setMsg(j.error ?? t.genericProblem); return; }
    setForm((prev) => ({ ...prev, pdfUrl: j.pdfUrl }));
    setMsg(t.pdfUploaded);
  }

  async function collect(dryRun: boolean) {
    if (!collectUrl.trim()) return;
    setCollectBusy(true);
    try {
      const r = await fetch("/api/admin/collect-exam", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: collectUrl.trim(), dryRun,
          ...(dryRun ? {} : {
            metadata: {
              title: form.title, institution: form.institution, specialty: form.specialty,
              type: form.type, module: form.module,
              year: form.year.trim() ? Number(form.year) : null,
              session: form.session, variant: form.variant,
              hasCorrection: form.hasCorrection, sourceName: form.sourceName,
              correctionUrl: form.correctionUrl.trim() || undefined,
            },
          }),
        }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { setMsg(j.error ?? t.genericProblem); return; }
      const m = j.metadata ?? {};
      setCollectInfo({
        pages: j.imageCount ?? 0, source: j.attribution?.sourceName ?? m.sourceName ?? "",
        classification: j.classification ?? "", directPdf: Boolean(j.directPdf),
      });
      if (dryRun) {
        setForm((prev) => ({
          ...prev,
          type: m.type ?? prev.type,
          title: m.title ?? prev.title,
          institution: data.institutions.some((i) => i.name === m.institution) ? m.institution : prev.institution,
          specialty: m.specialty ?? "", module: m.module ?? "",
          year: m.year ? String(m.year) : "", session: m.session ?? "",
          variant: m.variant ?? "", hasCorrection: Boolean(m.hasCorrection),
          sourceUrl: j.sourceUrl ?? collectUrl.trim(), sourceName: m.sourceName ?? "", pdfUrl: "",
          correctionUrl: m.correctionUrl ?? "",
        }));
        setMsg((j.warnings?.length ? `${j.warnings.join(" ")} ` : "") +
          (j.directPdf && !j.imageCount
            ? t.collectorPdfMsg(j.attribution?.sourceName ?? "")
            : t.collectorPreviewMsg(j.imageCount ?? 0, j.attribution?.sourceName ?? "")));
      } else {
        setMsg(t.collectorSavedMsg);
        setCollectUrl("");
        setCollectInfo(null);
        load();
      }
    } catch {
      setMsg(t.genericProblem);
    } finally {
      setCollectBusy(false);
    }
  }

  async function runSearch(dryRun: boolean) {
    setSearchBusy(true);
    setSearchResult(null);
    try {
      const r = await fetch("/api/admin/collect-search", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          institution: searchForm.institution, specialty: searchForm.specialtyMode === "all" ? "" : searchForm.specialty, allSpecialties: searchForm.specialtyMode === "all",
          type: searchForm.type === "all" ? "" : searchForm.type,
          limit: Number(searchForm.limit) || 5, dryRun,
        }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { setMsg(j.error ?? t.genericProblem); return; }
      setSearchResult(j);
      if (!dryRun) {
        setMsg(j.added > 0 ? t.searchAddedMsg(j.added) : t.searchNone);
        load();
      } else if (!j.candidates?.length) {
        setMsg(t.searchNone);
      }
    } catch {
      setMsg(t.genericProblem);
    } finally {
      setSearchBusy(false);
    }
  }

  const set = (k: keyof typeof EMPTY) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
      setForm({ ...form, [k]: e.target.type === "checkbox" ? (e.target as HTMLInputElement).checked : e.target.value });

  /* Statistiques : jointure titres (publiés + seed) triée par consultations. */
  const statRows = Object.entries(stats)
    .map(([id, s]) => ({
      id,
      title: [...published, ...data.exams].find((e) => e.id === id)?.title ?? id,
      views: s?.views ?? 0,
      downloads: s?.downloads ?? 0,
    }))
    .sort((a, b) => b.views - a.views || b.downloads - a.downloads);
  const totalViews = statRows.reduce((sum, r) => sum + r.views, 0);
  const totalDownloads = statRows.reduce((sum, r) => sum + r.downloads, 0);
  const sortedEvents = [...calendarEvents].sort((a, b) => a.date.localeCompare(b.date));
  const setEvent = (k: keyof typeof EMPTY_EVENT) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
      setEventForm({ ...eventForm, [k]: e.target.value });

  if (auth === null) return <main className="wrap" style={{ paddingTop: 32 }}><p className="sub">{t.checking}</p></main>;
  if (!auth) {
    return (
      <main className="wrap" style={{ paddingTop: 32, paddingBottom: 48 }}>
        <h1 className="title">{t.adminLoginTitle}</h1>
        <p className="sub">{configured ? t.adminLoginSub : t.adminNotConfigured}</p>
        {msg && <p className="ok">{msg}</p>}
        <form className="suggest" onSubmit={login}>
          <label>{t.password}
            <input required type="password" dir="ltr" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
          </label>
          <button type="submit" className="btn">{t.login}</button>
        </form>
      </main>
    );
  }

  return (
    <main className="wrap" style={{ paddingTop: 32, paddingBottom: 48 }}>
      <h1 className="title">{t.adminTitle}</h1>
      <p className="sub">{t.adminSub}</p>
      <p><a className="btn ghost" href="/api/admin/backup">{lang === "ar" ? "تحميل نسخة احتياطية" : "Télécharger la sauvegarde"}</a></p>
      {msg && <p className="ok">{msg}</p>}

      <h2 className="title" style={{ fontSize: 20, marginTop: 24 }}>{t.searchTitle}</h2>
      <p className="sub">{t.searchSub}</p>
      <form className="suggest" onSubmit={(e) => { e.preventDefault(); runSearch(true); }}>
        <label>{t.institution}
          <select value={searchForm.institution} onChange={(e) => setSearchForm({ ...searchForm, institution: e.target.value })}>
            <option value="الكل">{t.searchAll}</option>
            {data.institutions.map((i) => <option key={i.id} value={i.name}>{institutionName(i.id, i.name, lang)}</option>)}
          </select>
        </label>
        <label>{t.specialtyAdmin}
          <select value={searchForm.specialtyMode}
            onChange={(e) => setSearchForm({ ...searchForm, specialtyMode: e.target.value })}>
            <option value="all">{lang === "ar" ? "جميع الشعب (عشوائي)" : "Toutes les filières (aléatoire)"}</option>
            <option value="one">{lang === "ar" ? "شعبة واحدة" : "Une seule filière"}</option>
          </select>
        </label>
        {searchForm.specialtyMode === "one" && (
          <label>{t.specialtyAdmin}
            <input dir="auto" list="search-specialties" value={searchForm.specialty}
              onChange={(e) => setSearchForm({ ...searchForm, specialty: e.target.value })}
              placeholder="Développement Digital…" />
            <datalist id="search-specialties">
              {[...data.specialties, ...data.cmcSpecialties.map((c) => c.name)].map((s) => <option key={s} value={s} />)}
            </datalist>
          </label>
        )}
        <label>{t.type}
          <select value={searchForm.type} onChange={(e) => setSearchForm({ ...searchForm, type: e.target.value })}>
            <option value="all">{t.searchAll}</option>
            <option value="controle">{t.typeControleOne}</option>
            <option value="efm">EFM</option>
            <option value="eff">EFF</option>
            <option value="concours">{t.typeConcours}</option>
          </select>
        </label>
        <label>{t.searchLimit}
          <select value={searchForm.limit} onChange={(e) => setSearchForm({ ...searchForm, limit: e.target.value })}>
            <option value="3">3</option>
            <option value="5">5</option>
          </select>
        </label>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <button type="submit" className="btn ghost" disabled={searchBusy}>
            {searchBusy ? t.searchBusy : t.searchPreview}
          </button>
          <button type="button" className="btn" disabled={searchBusy} onClick={() => runSearch(false)}>
            {searchBusy ? t.searchBusy : t.searchRun}
          </button>
        </div>
      </form>
      {searchResult?.sources && (
        <div className="cards" style={{ marginTop: 12 }}>
          {searchResult.sources.map((s) => (
            <article className="card" key={s.source}>
              <h3 dir="auto">{s.source}</h3>
              <div className="meta" dir="auto">{s.detail}</div>
            </article>
          ))}
          {searchResult.candidates && searchResult.candidates.length > 0 && (
            <article className="card">
              <h3>{t.searchCandidates(searchResult.candidates.length)}</h3>
              {searchResult.candidates.map((c) => (
                <div className="meta" key={c.id} dir="auto">
                  <a href={c.url} target="_blank" rel="noopener noreferrer">{c.title}</a>
                  {c.pages ? ` · ${c.pages}p` : ""}{c.year ? ` · ${c.year}` : ""}
                </div>
              ))}
            </article>
          )}
          {searchResult.results && searchResult.results.length > 0 && (
            <article className="card">
              {searchResult.results.map((r) => (
                <div className="meta" key={r.id} dir="auto">
                  {r.status === "added" ? "✓" : "✗"} {r.title}
                  {r.pages ? ` · ${r.pages}p` : ""}{r.error ? ` — ${r.error}` : ""}
                </div>
              ))}
            </article>
          )}
        </div>
      )}

      <h2 className="title" style={{ fontSize: 20, marginTop: 32 }}>{t.collectorTitle}</h2>
      <p className="sub">{t.collectorSub}</p>
      <form className="suggest" onSubmit={(e) => { e.preventDefault(); collect(true); }}>
        <label>{t.collectorUrl}
          <input required type="url" dir="ltr" value={collectUrl}
            onChange={(e) => setCollectUrl(e.target.value)}
            placeholder="https://www.wadifa-info.com/fr/modele-concours/…" />
        </label>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <button type="submit" className="btn ghost" disabled={collectBusy}>
            {collectBusy ? t.collectorBusy : t.collectorPreview}
          </button>
          <button type="button" className="btn" disabled={collectBusy || !collectInfo}
            onClick={() => collect(false)}>
            {collectBusy ? t.collectorBusy : t.collectorSaveDraft}
          </button>
        </div>
        {collectInfo && (
          <p className="sub" dir="auto">
            {t.collectorAttribution(collectInfo.source)} · {t.collectorClassifiedBy(collectInfo.classification)}
          </p>
        )}
      </form>

      <h2 className="title" style={{ fontSize: 20, marginTop: 32 }}>{t.addExam}</h2>
      <form className="suggest" onSubmit={addExam}>
        <label>{t.type}
          <select value={form.type} onChange={set("type")}>
            <option value="controle">{t.typeControleOne}</option>
            <option value="efm">EFM</option>
            <option value="eff">EFF</option>
            <option value="concours">{t.typeConcours}</option>
          </select>
        </label>
        <label>{t.titleRequired}
          <input required dir="auto" value={form.title} onChange={set("title")} placeholder={t.titlePlaceholder} />
        </label>
        <label>{t.institution}
          <select value={form.institution} onChange={set("institution")}>
            {data.institutions.map((i) => <option key={i.id} value={i.name}>{institutionName(i.id, i.name, lang)}</option>)}
          </select>
        </label>
        <label>{t.specialtyAdmin}
          <input dir="auto" list="admin-specialties" value={form.specialty} onChange={set("specialty")} placeholder="Développement Digital…" />
          <datalist id="admin-specialties">
            {data.specialties.map((s) => <option key={s} value={s} />)}
          </datalist>
        </label>
        <label>Module
          <input dir="auto" value={form.module} onChange={set("module")} placeholder="M204" />
        </label>
        <label>{t.trainingYear}
          <select value={form.level} onChange={set("level")}>
            <option value="0">—</option>
            <option value="1">{t.level1}</option>
            <option value="2">{t.level2}</option>
          </select>
        </label>
        <label>{t.examYear}
          <input inputMode="numeric" value={form.year} onChange={set("year")} placeholder="2026" />
        </label>
        <label>{t.session}
          <input value={form.session} onChange={set("session")} placeholder={t.sessionPlaceholder} />
        </label>
        <label>{t.variant}
          <input dir="auto" value={form.variant} onChange={set("variant")} placeholder="V1" />
        </label>
        <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <input type="checkbox" checked={form.hasCorrection} onChange={set("hasCorrection")} style={{ width: "auto" }} />
          {t.withCorrection}
        </label>
        <label>{t.sourceLink}
          <input required type="url" dir="ltr" value={form.sourceUrl} onChange={set("sourceUrl")} placeholder="https://…" />
        </label>
        <label>{t.pdfLink}
          <input type="url" dir="ltr" value={form.pdfUrl} onChange={set("pdfUrl")} placeholder="https://…/exam.pdf" />
        </label>
        <label>{t.uploadPdf}
          <input type="file" accept="application/pdf" onChange={uploadPdf} />
        </label>
        <label>{t.adminCorrectionUrl}
          <input type="url" dir="ltr" value={form.correctionUrl} onChange={set("correctionUrl")} placeholder="https://…/correction.pdf" />
        </label>
        <label>{t.sourceName}
          <input dir="auto" value={form.sourceName} onChange={set("sourceName")} placeholder="Wadifa Info / OFPPT…" />
        </label>
        <button type="submit" className="btn">{t.publishExam}</button>
      </form>

      <h2 className="title" style={{ fontSize: 20, marginTop: 32 }}>{t.pendingReview(pending.length)}</h2>
      {pending.length === 0 ? (
        <div className="empty">{t.pendingEmpty}</div>
      ) : (
        <div className="cards">
          {pending.map((s, i) => (
            <article className="card" key={i}>
              <h3 dir="auto">{s.title}</h3>
              <div className="meta">{institutionNameByValue(s.institution, lang)} · <span dir="auto">{s.specialty}</span>{s.module ? ` · ${s.module}` : ""} · {typeLabel(s.type ?? "efm", t)}{s.year ? ` · ${s.year}` : ""}{s.session ? ` · ${s.session}` : ""}{s.variant ? ` · ${s.variant}` : ""}{s.hasCorrection ? ` · ${t.withCorrection}` : ""}{s.sourceName ? ` · ${s.sourceName}` : ""}</div>
              <div className="actions">
                <a className="btn ghost" href={s.url} target="_blank" rel="noopener noreferrer">{t.openLink}</a>
                {s.pdfUrl && <a className="btn ghost" href={s.pdfUrl} target="_blank" rel="noopener noreferrer">{t.view} PDF</a>}
                <button type="button" className="btn" onClick={() => approve(i)}>{t.approvePublish}</button>
                <button type="button" className="btn danger" onClick={() => reject(i)}>{t.reject}</button>
              </div>
            </article>
          ))}
        </div>
      )}

      <h2 className="title" style={{ fontSize: 20, marginTop: 32 }}>{t.yourPublished(published.length)}</h2>
      {published.length === 0 ? (
        <div className="empty">{t.publishedEmpty}</div>
      ) : (
        <div className="cards">
          {published.map((e, i) => (
            <article className="card" key={e.id ?? i}>
              <h3 dir="auto">{e.title}</h3>
              <div className="meta">
                {typeLabel(e.type, t)} · {institutionNameByValue(e.institution, lang)} · <span dir="auto">{e.specialty}</span>
                {e.module ? ` · ${e.module}` : ""}{e.year ? ` · ${e.year}` : ""}{e.hasCorrection ? ` · ${t.withCorrection}` : ""}
              </div>
              <div className="actions">
                <a className="btn ghost" href={e.sourceUrl} target="_blank" rel="noopener noreferrer">{t.openLink}</a>
                {e.pdfUrl && <a className="btn ghost" href={e.pdfUrl} target="_blank" rel="noopener noreferrer">{t.view} PDF</a>}
                {(e as ExamExt).correctionUrl && <a className="btn ghost" href={(e as ExamExt).correctionUrl} target="_blank" rel="noopener noreferrer">{t.correctionLink}</a>}
                <button type="button" className="btn danger" onClick={() => removePublished(i)}>{t.delete}</button>
              </div>
            </article>
          ))}
        </div>
      )}
      <h2 className="title" style={{ fontSize: 20, marginTop: 32 }}>{t.statsTitle}</h2>
      <p className="sub">{t.statsSub}</p>
      <div className="stats" style={{ marginBottom: 12 }}>
        <div className="stat" style={{ background: "#0F172A" }}>
          <b>{totalViews}</b>
          <small>{t.statsTotalViews}</small>
        </div>
        <div className="stat" style={{ background: "#0F172A" }}>
          <b>{totalDownloads}</b>
          <small>{t.statsTotalDownloads}</small>
        </div>
      </div>
      {statRows.length === 0 ? (
        <div className="empty">{t.statsEmpty}</div>
      ) : (
        <div className="card" style={{ overflowX: "auto", padding: 0 }}>
          <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 420 }}>
            <thead>
              <tr style={{ background: "#0F172A", color: "#FAF7F2" }}>
                <th style={{ textAlign: "start", padding: "10px 14px" }}>{t.statsExam}</th>
                <th style={{ textAlign: "end", padding: "10px 14px" }}>{t.statsViews}</th>
                <th style={{ textAlign: "end", padding: "10px 14px" }}>{t.statsDownloads}</th>
              </tr>
            </thead>
            <tbody>
              {statRows.map((r) => (
                <tr key={r.id} style={{ borderTop: "1px solid #E2E8F0" }}>
                  <td dir="auto" style={{ padding: "10px 14px" }}>{r.title}</td>
                  <td style={{ textAlign: "end", padding: "10px 14px", fontWeight: 700 }}>{r.views}</td>
                  <td style={{ textAlign: "end", padding: "10px 14px", fontWeight: 700, color: "#0EA57A" }}>{r.downloads}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p style={{ marginTop: 10 }}>
        <button type="button" className="btn ghost" onClick={loadStats}>{t.statsRefresh}</button>
      </p>

      <h2 className="title" style={{ fontSize: 20, marginTop: 32 }}>{t.calendarAdminTitle}</h2>
      <p className="sub">{t.calendarAdminSub}</p>
      <form className="suggest" onSubmit={addCalendarEvent}>
        <label>{t.calendarEventTitle}
          <input required dir="auto" value={eventForm.title} onChange={setEvent("title")} placeholder={t.calendarEventPlaceholder} />
        </label>
        <label>{t.institution}
          <select value={eventForm.institution} onChange={setEvent("institution")}>
            {data.institutions.map((i) => <option key={i.id} value={i.name}>{institutionName(i.id, i.name, lang)}</option>)}
          </select>
        </label>
        <label>{t.specialtyAdmin}
          <input dir="auto" list="calendar-specialties" value={eventForm.specialty} onChange={setEvent("specialty")} placeholder="Développement Digital…" />
          <datalist id="calendar-specialties">
            {[...data.specialties, ...data.cmcSpecialties.map((c) => c.name)].map((s) => <option key={s} value={s} />)}
          </datalist>
        </label>
        <label>{t.type}
          <select value={eventForm.type} onChange={setEvent("type")}>
            <option value="controle">{t.typeControleOne}</option>
            <option value="efm">EFM</option>
            <option value="eff">EFF</option>
            <option value="concours">{t.typeConcours}</option>
          </select>
        </label>
        <label>{t.calendarDate}
          <input required type="date" dir="ltr" value={eventForm.date} onChange={setEvent("date")} />
        </label>
        <label>{t.calendarNote}
          <input dir="auto" value={eventForm.note} onChange={setEvent("note")} />
        </label>
        <button type="submit" className="btn">{t.calendarAddEvent}</button>
      </form>
      <h3 className="title" style={{ fontSize: 17, marginTop: 24 }}>{t.calendarEventsList(sortedEvents.length)}</h3>
      {sortedEvents.length === 0 ? (
        <div className="empty">{t.calendarNoEvents}</div>
      ) : (
        <div className="cards">
          {sortedEvents.map((ev) => (
            <article className="card" key={ev.id}>
              <h3 dir="auto">{ev.title}</h3>
              <div className="meta">
                {typeLabel(ev.type, t)} · {institutionNameByValue(ev.institution, lang)}
                {ev.specialty && <> · <span dir="auto">{ev.specialty}</span></>}
                {" · "}<span dir="ltr">{ev.date}</span>
                {ev.note && <> · <span dir="auto">{ev.note}</span></>}
              </div>
              <div className="actions">
                <button type="button" className="btn danger" onClick={() => removeCalendarEvent(ev.id)}>{t.delete}</button>
              </div>
            </article>
          ))}
        </div>
      )}

      <p style={{ marginTop: 24 }}><a href="/">{t.backHome}</a> · <button type="button" className="btn ghost" onClick={logout}>{t.logout}</button></p>
    </main>
  );
}
