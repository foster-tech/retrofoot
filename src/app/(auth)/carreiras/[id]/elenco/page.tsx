import styles from "@/features/careers/components/career-shell.module.css";
import { SquadScreen } from "@/features/squad/components/squad-screen";

export const instant = false;

export default async function SquadPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <>
      <h1 className={styles.title}>Elenco e escalação</h1>
      <SquadScreen gameId={id} />
    </>
  );
}
