import type { Metadata } from "next";
import { EnvoyerView } from "@/components/views";

export const metadata: Metadata = { title: "إرسال امتحان | Examini — امتحاناتي" };

export default function EnvoyerPage() {
  return <EnvoyerView />;
}
