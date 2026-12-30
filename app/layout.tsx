import type { Metadata } from "next";
import "./globals.css";
import ExamProvider from "@/components/ExamProvider";
import LangProvider from "@/components/i18n";
import Sidebar from "@/components/Sidebar";
import Footer from "@/components/Footer";

export const metadata: Metadata = {
  title: "Examini | امتحاناتي — امتحانات بني ملال-خنيفرة",
  description: "Examini (امتحاناتي): ابحث عن فروض وEFM وEFF وامتحانات الجامعة وOFPPT/ISTA وCMC وENSA في جهة بني ملال-خنيفرة حسب المؤسسة والتخصص والسنة.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl">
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
