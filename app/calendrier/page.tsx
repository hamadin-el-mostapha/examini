import type { Metadata } from "next";
import CalendarClient from "./CalendarClient";

export const metadata: Metadata = {
  title: "تقويم الامتحانات — Calendrier des examens | Examini امتحاناتي",
  description:
    "تواريخ الفروض وEFM وEFF الجاية في جهة بني ملال-خنيفرة (OFPPT/ISTA وCMC والجامعة وENSA). " +
    "Calendrier des prochains contrôles, EFM et EFF à Béni Mellal-Khénifra.",
};

export default function CalendrierPage() {
  return <CalendarClient />;
}
