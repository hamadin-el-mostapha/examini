import type { Metadata } from "next";
import { NotificationsView } from "@/components/views";

export const metadata: Metadata = { title: "التنبيهات | Examini — امتحاناتي" };

export default function NotificationsPage() {
  return <NotificationsView />;
}
