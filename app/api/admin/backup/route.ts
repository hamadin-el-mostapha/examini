import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/auth";
import { listCalendar, listPublishedExams, listStats, listSubmissions } from "@/lib/store";

export const dynamic = "force-dynamic";

/* Admin-only JSON backup of Examini data. */
export async function GET() {
  if (!(await isAdmin())) return NextResponse.json({ error: "خاص تسجيل دخول الأدمين" }, { status: 401 });
  const [exams, submissions, stats, calendar] = await Promise.all([
    listPublishedExams(), listSubmissions(), listStats(), listCalendar(),
  ]);
  const body = JSON.stringify({ exportedAt: new Date().toISOString(), exams, submissions, stats, calendar }, null, 2);
  return new NextResponse(body, {
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="examini-backup-${new Date().toISOString().slice(0, 10)}.json"`,
      "Cache-Control": "private, no-store",
    },
  });
}
