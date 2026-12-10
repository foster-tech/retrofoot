import styles from "./page.module.css";
import Link from "next/link";

const foundations = [
  {
    label: "Aplicação",
    value: "Next.js + React",
  },
  {
    label: "Linguagem",
    value: "TypeScript estrito",
  },
  {
    label: "Arquitetura",
    value: "Domínio isolado",
  },
];

export default function Home() {
  return (
    <main className={styles.page}>
      <section className={styles.hero} aria-labelledby="page-title">
        <p className={styles.eyebrow}>Fostertech apresenta</p>
        <h1 id="page-title">RetroFoot</h1>
        <p className={styles.tagline}>
          Gestão de futebol direta ao ponto. Monte seu elenco, escolha a tática
          e conduza o clube por temporadas sucessivas.
        </p>

        <div className={styles.status} role="status">
          <span className={styles.statusLight} aria-hidden="true" />
          Fundação técnica pronta para evoluir
        </div>

        <nav className={styles.actions} aria-label="Acesso à conta">
          <Link className={styles.primaryAction} href="/cadastro">
            Criar conta
          </Link>
          <Link className={styles.secondaryAction} href="/entrar">
            Entrar
          </Link>
        </nav>
      </section>

      <section className={styles.panel} aria-labelledby="foundation-title">
        <div className={styles.panelHeading}>
          <p>RF-01</p>
          <h2 id="foundation-title">Base do projeto</h2>
        </div>

        <dl className={styles.foundationList}>
          {foundations.map((foundation) => (
            <div className={styles.foundationItem} key={foundation.label}>
              <dt>{foundation.label}</dt>
              <dd>{foundation.value}</dd>
            </div>
          ))}
        </dl>
      </section>
    </main>
  );
}
