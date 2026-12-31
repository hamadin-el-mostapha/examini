"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useLang, typeLabel, institutionNameByValue } from "@/components/i18n";

export type CalendarEvent = {
  id: string;
  title: string;
  institution: string;
  specialty: string;
  type: string;
  date: string;
  note?: string;
};

function parseDate(value: string): Date | null {
  const d = /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? new Date(`${value}T00:00:00`)
    : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

export default function CalendarClient() {
  const { lang, t } = useLang();
  const [events, setEvents] = useState<CalendarEvent[] | null>(null);
  const [error, setError] = useState(false);

  const load = useCallback(() => {
    setError(false);
    setEvents(null);
    fetch("/api/calendar")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("api"))))
      .then((j: { events?: CalendarEvent[] }) => setEvents(j.events ?? []))
      .catch(() => setError(true));
  }, []);

  useEffect(load, [load]);

  const { upcoming, past } = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const sorted = [...(events ?? [])].sort((a, b) => a.date.localeCompare(b.date));
    const up: CalendarEvent[] = [];
    const pa: CalendarEvent[] = [];
    for (const ev of sorted) {
      const d = parseDate(ev.date);
      if (d && d < today) pa.push(ev);
      else up.push(ev);
    }
    return { upcoming: up, past: pa.reverse() };
  }, [events]);

  /* Regroupement des événements à venir par mois. */
  const groups = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    for (const ev of upcoming) {
      const d = parseDate(ev.date);
      const key = d
        ? new Intl.DateTimeFormat(lang === "ar" ? "ar-MA" : "fr-FR", {
            month: "long", year: "numeric",
          }).format(d)
        : ev.date;
      map.set(key, [...(map.get(key) ?? []), ev]);
    }
    return [...map.entries()];
  }, [upcoming, lang]);

  const renderEvent = (ev: CalendarEvent, muted = false) => {
    const d = parseDate(ev.date);
    return (
      <article className="card" key={ev.id} style={muted ? { opacity: 0.65 } : undefined}>
        <div style={{ display: "flex", gap: 14, alignItems: "flex-start", flexWrap: "wrap" }}>
          <div
            aria-hidden="true"
            style={{
              background: "#0F172A", color: "#FAF7F2", borderRadius: 12,
              padding: "8px 12px", textAlign: "center", minWidth: 64,
            }}
          >
            <b style={{ display: "block", fontSize: 22, lineHeight: 1.1 }}>
              {d ? d.getDate() : "—"}
            </b>
            <small style={{ color: "#0EA57A", fontWeight: 700 }}>
              {d
                ? new Intl.DateTimeFormat(lang === "ar" ? "ar-MA" : "fr-FR", { month: "short" }).format(d)
                : ev.date}
            </small>
          </div>
          <div style={{ flex: 1, minWidth: 200 }}>
            <div className="badges">
              <span className={`badge type type-${ev.type}`}>{typeLabel(ev.type, t)}</span>
              {d && (
                <span className="badge">
                  {new Intl.DateTimeFormat(lang === "ar" ? "ar-MA" : "fr-FR", {
                    weekday: "long", day: "numeric", month: "long", year: "numeric",
                  }).format(d)}
                </span>
              )}
            </div>
            <h3 dir="auto" style={{ marginTop: 6 }}>{ev.title}</h3>
            <div className="meta">
              {institutionNameByValue(ev.institution, lang)}
              {ev.specialty && <> · <span dir="auto">{ev.specialty}</span></>}
            </div>
            {ev.note && <p className="meta" dir="auto" style={{ margin: "6px 0 0" }}>{ev.note}</p>}
          </div>
        </div>
      </article>
    );
  };

  return (
    <main className="wrap" style={{ paddingTop: 32, paddingBottom: 48 }}>
      <h1 className="title" style={{ fontSize: 28, color: "#0F172A" }}>{t.calendarTitle}</h1>
      <p className="sub">{t.calendarSub}</p>

      {error ? (
        <div>
          <p className="ai-error">{t.calendarError}</p>
          <button type="button" className="btn" onClick={load}>{t.retry}</button>
        </div>
      ) : events === null ? (
        <p className="sub">{t.calendarLoading}</p>
      ) : events.length === 0 ? (
        <div className="empty">{t.calendarEmpty}</div>
      ) : (
        <>
          <h2 className="title" style={{ fontSize: 20, marginTop: 8 }}>{t.calendarUpcoming}</h2>
          {upcoming.length === 0 ? (
            <div className="empty">{t.calendarEmpty}</div>
          ) : (
            groups.map(([month, list]) => (
              <section key={month} style={{ marginTop: 18 }}>
                <h3 dir="auto" style={{ color: "#0EA57A", margin: "0 0 10px", fontSize: 17 }}>
                  {month}
                </h3>
                <div className="cards">{list.map((ev) => renderEvent(ev))}</div>
              </section>
            ))
          )}
          {past.length > 0 && (
            <>
              <h2 className="title" style={{ fontSize: 20, marginTop: 32 }}>{t.calendarPast}</h2>
              <div className="cards">{past.map((ev) => renderEvent(ev, true))}</div>
            </>
          )}
        </>
      )}
    </main>
  );
}
