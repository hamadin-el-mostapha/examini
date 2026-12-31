import type { Metadata } from "next";
import QuizClient from "./QuizClient";

export const metadata: Metadata = {
  title: "اختبار QCM — Quiz QCM | Examini امتحاناتي",
  description:
    "صايب اختبار QCM بالذكاء الاصطناعي من موضوع أو درس، مع التصحيح والشرح، للتحضير للفروض وEFM وEFF في بني ملال-خنيفرة. " +
    "Créez un quiz QCM par IA à partir d'un sujet ou d'un cours, avec correction et explications.",
};

export default function QuizPage() {
  return <QuizClient />;
}
