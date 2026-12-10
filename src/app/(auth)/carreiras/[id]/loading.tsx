import styles from "@/features/careers/components/career-shell.module.css";

export default function Loading() {
  return <p className={styles.loading} role="status">Carregando dados do clube…</p>;
}
