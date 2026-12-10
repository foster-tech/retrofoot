import Link from "next/link";

import { ResetPasswordForm } from "@/features/auth/components/auth-forms";

import styles from "../auth-layout.module.css";

export const instant = false;

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; token?: string }>;
}) {
  const { error, token } = await searchParams;
  const invalidToken = error || !token;

  return (
    <main className={styles.page}>
      <section className={styles.card} aria-labelledby="reset-title">
        <header className={styles.heading}>
          <p className={styles.eyebrow}>RF-05 · Nova senha</p>
          <h1 id="reset-title">Redefinir senha</h1>
          <p className={styles.description}>
            Use uma senha nova com pelo menos 10 caracteres.
          </p>
        </header>
        <div className={styles.content}>
          {invalidToken ? (
            <p className={styles.invalid} role="alert">
              Este link é inválido ou expirou. Solicite uma nova recuperação.
            </p>
          ) : (
            <ResetPasswordForm token={token} />
          )}
          <Link className={styles.home} href="/recuperar-acesso">
            ← Solicitar novo link
          </Link>
        </div>
      </section>
    </main>
  );
}
