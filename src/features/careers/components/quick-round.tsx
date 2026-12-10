"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";

import styles from "./career-shell.module.css";

export function QuickRound({ gameId, year, round }: { gameId: string; year: number; round: number }) {
  const router = useRouter();
  const retry = useRef<string | undefined>(undefined);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);

  async function advance() {
    if (pending) return;
    setPending(true);
    setError(false);
    retry.current ??= crypto.randomUUID();
    try {
      const response = await fetch(`/api/careers/${gameId}/advance`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idempotencyKey: retry.current, expectedYear: year, expectedRound: round }),
      });
      if (!response.ok && response.status !== 409) throw new Error();
      router.push(`/carreiras/${gameId}/partidas`);
      router.refresh();
    } catch {
      setError(true);
      setPending(false);
    }
  }

  return (
    <>
      <button className={`${styles.button} ${styles.secondary}`} type="button" disabled={pending} onClick={() => void advance()}>
        {pending ? "Salvando rodada…" : error ? "Tentar simulação novamente" : "Simular rápido"}
      </button>
      {error && <p className={styles.notice} role="alert">Não foi possível carregar o resultado da rodada.</p>}
      {pending && <span className={styles.statusText} role="status">Simulação em andamento.</span>}
    </>
  );
}
