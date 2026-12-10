import Link from "next/link";
import type { ReactNode } from "react";

import type { CareerContext } from "../dashboard";
import { CareerNavigation } from "./career-navigation";
import styles from "./career-shell.module.css";

export function CareerShell({ career, children }: { career: CareerContext; children: ReactNode }) {
  return (
    <div className={styles.frame}>
      <a className={styles.skip} href="#conteudo-carreira">Ir para o conteúdo</a>
      <aside className={styles.rail}>
        <div className={styles.railInner}>
          <Link href={`/carreiras/${career.id}`} className={styles.wordmark}><span aria-hidden="true" className={styles.mark}>RF</span>RetroFoot</Link>
          <CareerNavigation gameId={career.id} />
          <Link href="/conta" className={styles.switchCareer}>Trocar carreira</Link>
        </div>
      </aside>
      <div className={styles.workspace}>
        <header className={styles.topbar}>
          <strong>{career.name}</strong>
          <span>{career.club ? `Série ${career.club.currentDivision} · ` : ""}{career.season.year} · Rodada {career.season.currentRound}</span>
        </header>
        <main id="conteudo-carreira" tabIndex={-1} className={styles.stage}>{children}</main>
      </div>
    </div>
  );
}
