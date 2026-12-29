import type { Metadata } from "next";
import "./globals.css";
import ExamProvider from "@/components/ExamProvider";
import Sidebar from "@/components/Sidebar";

export const metadata: Metadata = {
  title: "Examini | امتحاناتي — امتحانات بني ملال-خنيفرة",
  description: "Examini (امتحاناتي): ابحث عن فروض وEFM وEFF وامتحانات الجامعة وOFPPT/ISTA وCMC وENSA في جهة بني ملال-خنيفرة حسب المؤسسة والتخصص والسنة.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl">
      <body>
        <ExamProvider>
          <div className="app-shell">
            <Sidebar />
            <div className="app-main">
              {children}
              <footer>
                <div className="wrap footer-grid">
                  <div>
                    <b><span dir="ltr">Examini</span> — امتحاناتي</b>
                    <p>امتحانات بني ملال-خنيفرة: فروض وEFM وEFF والجامعة وOFPPT/ISTA وCMC وENSA مصنفة حسب التخصص. الروابط كتفتح في مواقع المصادر الأصلية.</p>
                  </div>
                  <div className="footer-contact">
                    <b>تواصل معايا</b>
                    <p>
                      <span dir="ltr">Hamadin El Mostapha</span> — Développeur Web Full Stack<br />
                      Béni Mellal, Maroc<br />
                      <a href="mailto:hamadinelmostapha@gmail.com" dir="ltr">hamadinelmostapha@gmail.com</a><br />
                      <a href="tel:+212775905579" dir="ltr">+212 775 905 579</a>
                    </p>
                    <p className="footer-links">
                      <a href="https://www.linkedin.com/in/hamadin-el-mostapha-b40749457/" target="_blank" rel="noopener noreferrer">LinkedIn</a>
                      <a href="https://github.com/hamadin-el-mostapha" target="_blank" rel="noopener noreferrer">GitHub</a>
                      <a href="https://portfolio-el-mostapha.vercel.app/" target="_blank" rel="noopener noreferrer">Portfolio</a>
                    </p>
                  </div>
                </div>
              </footer>
            </div>
          </div>
        </ExamProvider>
      </body>
    </html>
  );
}
