"use client";

import styles from "@/features/careers/components/career-shell.module.css";

export default function CareerError({ retry }: { retry: () => void }) {
  return (
    <section className={styles.panel} aria-labelledby="career-error">
      <h2 id="career-error">Não foi possível carregar a carreira</h2>
      <button className={styles.button} type="button" onClick={retry}>Tentar novamente</button>
    </section>
  );
}
