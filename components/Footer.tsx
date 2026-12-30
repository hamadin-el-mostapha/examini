"use client";

import { useLang } from "./i18n";

export default function Footer() {
  const { t } = useLang();
  return (
    <footer>
      <div className="wrap footer-grid">
        <div>
          <b>{t.footerTitle}</b>
          <p>{t.footerText}</p>
        </div>
        <div className="footer-contact">
          <b>{t.footerContact}</b>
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
  );
}
