import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/auth";
import { deleteExam } from "@/lib/store";

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdmin())) return NextResponse.json({ error: "خاص تسجيل دخول الأدمين" }, { status: 401 });
  const { id } = await params;
  const ok = await deleteExam(decodeURIComponent(id));
  if (!ok) return NextResponse.json({ error: "ما لقيناش هاد الامتحان في المنشورات (الامتحانات الأساسية ما كتحذفش من هنا)" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
