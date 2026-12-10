import Link from "next/link";
import { Suspense } from "react";

import { SignOutButton } from "@/features/auth/components/auth-forms";
import { CareerManager } from "@/features/careers/components/career-manager";
import { getCurrentUser } from "@/features/auth/current-user";

import styles from "../auth-layout.module.css";

async function TrainerProfile() {
  const user = await getCurrentUser();

  return (
    <>
      <dl className={styles.profile}>
        <div>
          <dt>Treinador</dt>
          <dd>{user.name}</dd>
        </div>
        <div>
          <dt>E-mail</dt>
          <dd>{user.email}</dd>
        </div>
      </dl>
      <SignOutButton />
      <CareerManager />
    </>
  );
}

export default function AccountPage() {
  return (
    <main className={styles.page}>
      <section className={styles.card} aria-labelledby="account-title">
        <header className={styles.heading}>
          <p className={styles.eyebrow}>RF-05 · Sessão segura</p>
          <h1 id="account-title">Perfil do treinador</h1>
          <p className={styles.description}>
            Sua sessão identifica o proprietário de cada carreira.
          </p>
        </header>
        <div className={styles.content}>
          <Suspense fallback={<p>Carregando perfil...</p>}>
            <TrainerProfile />
          </Suspense>
          <Link className={styles.home} href="/">
            ← Voltar ao início
          </Link>
        </div>
      </section>
    </main>
  );
}
