import Link from "next/link";

import { SquadScreen } from "@/features/squad/components/squad-screen";

import styles from "../../../auth-layout.module.css";

export const instant = false;

export default async function SquadPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <main className={styles.page} style={{ width: "min(100% - 2rem, 1180px)" }}>
      <section className={styles.card} aria-labelledby="squad-title">
        <header className={styles.heading}>
          <p className={styles.eyebrow}>FOS-7 · Gestão tática</p>
          <h1 id="squad-title">Elenco e escalação</h1>
        </header>
        <div className={styles.content}>
          <SquadScreen gameId={id} />
          <Link className={styles.home} href="/conta">← Voltar às carreiras</Link>
        </div>
      </section>
    </main>
  );
}
