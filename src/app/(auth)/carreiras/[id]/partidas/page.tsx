import Link from "next/link";

import { RoundScreen } from "@/features/careers/components/round-screen";

import styles from "../../../auth-layout.module.css";

export const instant = false;

export default async function RoundPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <main className={styles.page} style={{ width: "min(100% - 2rem, 760px)" }}>
      <section className={styles.card} aria-labelledby="round-title">
        <header className={styles.heading}>
          <h1 id="round-title">Partidas</h1>
        </header>
        <div className={styles.content}>
          <RoundScreen gameId={id} />
          <Link className={styles.home} href={`/carreiras/${id}/gestao`}>Gestão do clube</Link>
          {" · "}
          <Link className={styles.home} href={`/carreiras/${id}/competicoes`}>Competições</Link>
          {" · "}
          <Link className={styles.home} href={`/carreiras/${id}/elenco`}>Gerir elenco e tática</Link>
          {" · "}
          <Link className={styles.home} href="/conta">Voltar às carreiras</Link>
        </div>
      </section>
    </main>
  );
}
