import type { Metadata } from "next";
import { Tajawal } from "next/font/google";
import "./globals.css";
import ExamProvider from "@/components/ExamProvider";
import LangProvider from "@/components/i18n";
import Sidebar from "@/components/Sidebar";
import Footer from "@/components/Footer";

const tajawal = Tajawal({ subsets: ["arabic", "latin"], weight: ["400", "500", "700", "800"], variable: "--font-tajawal", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL("https://examini-psi.vercel.app"),
  title: "Examini | امتحاناتي — امتحانات بني ملال-خنيفرة",
  description: "Examini (امتحاناتي): ابحث عن فروض وEFM وEFF وامتحانات الجامعة وOFPPT/ISTA وCMC وENSA في جهة بني ملال-خنيفرة حسب المؤسسة والتخصص والسنة.",
  openGraph: {
    title: "Examini | امتحاناتي — امتحانات بني ملال-خنيفرة",
    description: "فروض وEFM وEFF وامتحانات الجامعة وOFPPT/ISTA وCMC وENSA في جهة بني ملال-خنيفرة، مصنفة حسب التخصص والسنة.",
    url: "https://examini-psi.vercel.app",
    siteName: "Examini",
    type: "website",
  },
  // Google Search Console : mettre le code de vérification dans Vercel
  // (Production) sous GOOGLE_SITE_VERIFICATION, puis redéployer.
  ...(process.env.GOOGLE_SITE_VERIFICATION
    ? { verification: { google: process.env.GOOGLE_SITE_VERIFICATION } }
    : {}),
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl" className={tajawal.variable}>
      <body>
        <LangProvider>
          <ExamProvider>
            <div className="app-shell">
              <Sidebar />
              <div className="app-main">
                {children}
                <Footer />
              </div>
            </div>
          </ExamProvider>
        </LangProvider>
      </body>
    </html>
  );
}
