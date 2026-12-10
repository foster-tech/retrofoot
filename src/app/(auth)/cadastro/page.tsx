import Link from "next/link";

import { SignUpForm } from "@/features/auth/components/auth-forms";

import styles from "../auth-layout.module.css";

export default function SignUpPage() {
  return (
    <main className={styles.page}>
      <section className={styles.card} aria-labelledby="signup-title">
        <header className={styles.heading}>
          <p className={styles.eyebrow}>RF-05 · Novo treinador</p>
          <h1 id="signup-title">Criar conta</h1>
          <p className={styles.description}>
            Cadastre seu perfil para iniciar e retomar carreiras no RetroFoot.
          </p>
        </header>
        <div className={styles.content}>
          <SignUpForm />
          <Link className={styles.home} href="/">
            ← Voltar ao início
          </Link>
        </div>
      </section>
    </main>
  );
}
