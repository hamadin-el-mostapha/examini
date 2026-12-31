import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/auth";
import {
  addCalendarEvent,
  deleteCalendarEvent,
  listCalendar,
  type CalendarEvent,
} from "@/lib/store";

export const dynamic = "force-dynamic";

/* Calendrier des examens (dates officielles ajoutées par l'admin uniquement,
   aucune date inventée : le seed data/calendar.json est vide).
   GET    /api/calendar -> { events: CalendarEvent[] } triés par date,
          événements futurs + récents (30 derniers jours).
   POST   /api/calendar (admin) { title, date, institution?, specialty?,
          type?, note? } -> 201 { event }
   DELETE /api/calendar?id=... (admin) -> { ok: true } */

const RECENT_DAYS = 30;

export async function GET() {
  try {
    const cutoff = new Date(Date.now() - RECENT_DAYS * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);
    const events = (await listCalendar()).filter(
      (e) => String(e.date).slice(0, 10) >= cutoff
    );
    return NextResponse.json({ events });
  } catch {
    return NextResponse.json({ events: [] });
  }
}

const str = (v: unknown, max: number) =>
  typeof v === "string" ? v.trim().slice(0, max) : "";

/** Accepte YYYY-MM-DD ou un datetime ISO complet ; rejette les dates invalides. */
function validIsoDate(v: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/.exec(v);
  if (!m) return false;
  if (Number.isNaN(new Date(v).getTime())) return false;
  // Rejette les débordements type 2026-02-31 (que Date normaliserait).
  const day = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return (
    day.getUTCFullYear() === Number(m[1]) &&
    day.getUTCMonth() + 1 === Number(m[2]) &&
    day.getUTCDate() === Number(m[3])
  );
}

export async function POST(req: Request) {
  if (!(await isAdmin())) {
    return NextResponse.json({ error: "خاص تسجيل دخول الأدمين" }, { status: 401 });
  }
  const b = await req.json().catch(() => ({}));
  const title = str(b.title, 200);
  const date = str(b.date, 40);
  if (!title || !validIsoDate(date)) {
    return NextResponse.json(
      { error: "العنوان وتاريخ صحيح (YYYY-MM-DD) ضروريين" },
      { status: 400 }
    );
  }
  const note = str(b.note, 500);
  const event: CalendarEvent = {
    id: `cal-${randomUUID()}`,
    title,
    institution: str(b.institution, 120),
    specialty: str(b.specialty, 160),
    type: str(b.type, 40),
    date,
    ...(note ? { note } : {}),
  };
  await addCalendarEvent(event);
  return NextResponse.json({ event }, { status: 201 });
}

export async function DELETE(req: Request) {
  if (!(await isAdmin())) {
    return NextResponse.json({ error: "خاص تسجيل دخول الأدمين" }, { status: 401 });
  }
  const id = new URL(req.url).searchParams.get("id")?.trim() ?? "";
  if (!id) {
    return NextResponse.json({ error: "id ضروري" }, { status: 400 });
  }
  const removed = await deleteCalendarEvent(id);
  if (!removed) {
    return NextResponse.json({ error: "ما لقيناش الحدث" }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
