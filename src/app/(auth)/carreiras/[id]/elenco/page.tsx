import { isReferenceCatalog } from "@/domain/catalog";
import styles from "@/features/careers/components/career-shell.module.css";
import { getCurrentCareer } from "@/features/careers/current-career";
import { SquadScreen } from "@/features/squad/components/squad-screen";

export const instant = false;

export default async function SquadPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const career = await getCurrentCareer(id);
  return (
    <>
      <h1 className={styles.title}>Elenco e escalação</h1>
      {isReferenceCatalog(career.catalogVersion) && (
        <p className={styles.notice}>O elenco inicial combina nomes de referência e atletas criados pelo jogo. Idades, valores e evolução são simulados.</p>
      )}
      <SquadScreen gameId={id} />
    </>
  );
}
