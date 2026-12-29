import type { Metadata } from "next";
import { FavorisView } from "@/components/views";

export const metadata: Metadata = { title: "المفضلة | Examini — امتحاناتي" };

export default function FavorisPage() {
  return <FavorisView />;
}
