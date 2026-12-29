import type { Metadata } from "next";
import LessonToControle from "@/components/LessonToControle";
import { data } from "@/components/exam-data";

export const metadata: Metadata = { title: "حوّل الدرس إلى Contrôle | Examini — امتحاناتي" };

export default function AiControlePage() {
  return (
    <div className="wrap">
      <LessonToControle specialties={data.specialties} />
    </div>
  );
}
