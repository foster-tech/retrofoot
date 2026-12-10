import styles from "@/features/careers/components/career-shell.module.css";
import { RoundScreen } from "@/features/careers/components/round-screen";

export const instant = false;

export default async function RoundPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <>
      <h1 className={styles.title}>Partidas</h1>
      <section className={styles.panel} aria-label="Simulação da rodada"><RoundScreen gameId={id} /></section>
    </>
  );
}
