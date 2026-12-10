import Link from "next/link";

import { SignInForm } from "@/features/auth/components/auth-forms";

import styles from "../auth-layout.module.css";

export const instant = false;

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ reset?: string }>;
}) {
  const { reset } = await searchParams;

  return (
    <main className={styles.page}>
      <section className={styles.card} aria-labelledby="signin-title">
        <header className={styles.heading}>
          <p className={styles.eyebrow}>RF-05 · Área do treinador</p>
          <h1 id="signin-title">Entrar</h1>
          <p className={styles.description}>
            Acesse seu perfil com e-mail e senha.
          </p>
        </header>
        <div className={styles.content}>
          <SignInForm passwordWasReset={reset === "success"} />
          <Link className={styles.home} href="/">
            ← Voltar ao início
          </Link>
        </div>
      </section>
    </main>
  );
}
