import Link from "next/link";

import { RequestPasswordResetForm } from "@/features/auth/components/auth-forms";

import styles from "../auth-layout.module.css";

export default function RequestPasswordResetPage() {
  return (
    <main className={styles.page}>
      <section className={styles.card} aria-labelledby="recovery-title">
        <header className={styles.heading}>
          <p className={styles.eyebrow}>RF-05 · Recuperação</p>
          <h1 id="recovery-title">Recuperar acesso</h1>
          <p className={styles.description}>
            Enviaremos um link de uso único se o e-mail estiver cadastrado.
          </p>
        </header>
        <div className={styles.content}>
          <RequestPasswordResetForm />
          <Link className={styles.home} href="/">
            ← Voltar ao início
          </Link>
        </div>
      </section>
    </main>
  );
}
