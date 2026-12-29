import type { Metadata } from "next";
import { ExamsView } from "@/components/views";

export const metadata: Metadata = { title: "الامتحانات | Examini — امتحاناتي" };

export default function ExamensPage() {
  return <ExamsView />;
}
