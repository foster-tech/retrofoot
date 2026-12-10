"use client";

import { type FormEvent, useEffect, useMemo, useState } from "react";
import Link from "next/link";

import styles from "./career-manager.module.css";

type Career = {
  club: { currentDivision: string; name: string } | null;
  id: string;
  name: string;
  season: { currentRound: number; year: number } | null;
  tier: "FREE" | "PREMIUM";
};

type Club = { division: string; id: string; name: string };

export function CareerManager() {
  const [careers, setCareers] = useState<Career[]>([]);
  const [clubs, setClubs] = useState<Club[]>([]);
  const [division, setDivision] = useState("A");
  const [entitlement, setEntitlement] = useState<"FREE" | "PREMIUM">("FREE");
  const [message, setMessage] = useState("");

  async function refresh() {
    const [careerResponse, clubResponse] = await Promise.all([
      fetch("/api/careers"),
      fetch("/api/clubs"),
    ]);
    if (careerResponse.ok) {
      const data = (await careerResponse.json()) as {
        careers: Career[];
        entitlement: "FREE" | "PREMIUM";
      };
      setCareers(data.careers);
      setEntitlement(data.entitlement);
    }
    if (clubResponse.ok) setClubs(((await clubResponse.json()) as { clubs: Club[] }).clubs);
  }

  useEffect(() => {
    let active = true;
    void fetch("/api/careers")
      .then((response) => response.json())
      .then((data: { careers?: Career[]; entitlement?: "FREE" | "PREMIUM" }) => {
        if (!active) return;
        setCareers(data.careers ?? []);
        setEntitlement(data.entitlement ?? "FREE");
      });
    void fetch("/api/clubs")
      .then((response) => response.json())
      .then((data: { clubs?: Club[] }) => {
        if (active) setClubs(data.clubs ?? []);
      });
    return () => {
      active = false;
    };
  }, []);

  const filteredClubs = useMemo(
    () => clubs.filter((club) => club.division === division),
    [clubs, division],
  );

  async function create(event: FormEvent<HTMLFormElement>, tier: "FREE" | "PREMIUM") {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const body = {
      idempotencyKey: crypto.randomUUID(),
      name: String(form.get("name")),
      tier,
      ...(tier === "PREMIUM" ? { clubId: String(form.get("clubId")) } : {}),
    };
    const response = await fetch("/api/careers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    setMessage(response.ok ? "Carreira criada." : "Não foi possível criar a carreira.");
    if (response.ok) await refresh();
  }

  async function advance(careerId: string) {
    const response = await fetch(`/api/careers/${careerId}/advance`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idempotencyKey: crypto.randomUUID() }),
    });
    setMessage(response.ok ? "Rodada salva." : "Não foi possível avançar a rodada.");
    if (response.ok) await refresh();
  }

  async function checkout() {
    const response = await fetch("/api/billing/checkout", { method: "POST" });
    const data = (await response.json()) as { url?: string };
    if (response.ok && data.url) window.location.assign(data.url);
    else setMessage("Checkout indisponível neste ambiente.");
  }

  return (
    <section className={styles.manager} aria-labelledby="careers-title">
      <h2 id="careers-title">Carreiras</h2>
      {message && <p className={styles.message}>{message}</p>}
      <ul className={styles.list}>
        {careers.map((career) => (
          <li key={career.id}>
            <strong>{career.name}</strong>
            <span>
              {career.club?.name ?? "Sem clube"} · {career.club?.currentDivision ?? "-"} · {career.season?.year ?? "-"}/rodada {career.season?.currentRound ?? 0}
            </span>
            <button onClick={() => void advance(career.id)} type="button">Avançar rodada</button>
            <Link href={`/carreiras/${career.id}/elenco`}>Gerir elenco e tática</Link>
          </li>
        ))}
      </ul>

      <form className={styles.form} onSubmit={(event) => void create(event, "FREE")}>
        <h3>Nova carreira Free</h3>
        <input aria-label="Nome da carreira Free" name="name" placeholder="Minha carreira" required />
        <p>O clube será sorteado entre os elegíveis da Série D, sem reroll.</p>
        <button type="submit">Sortear clube e criar</button>
      </form>

      {entitlement === "PREMIUM" ? (
        <form className={styles.form} onSubmit={(event) => void create(event, "PREMIUM")}>
          <h3>Nova carreira Premium</h3>
          <input aria-label="Nome da carreira Premium" name="name" placeholder="Minha carreira Premium" required />
          <select aria-label="Divisão" onChange={(event) => setDivision(event.target.value)} value={division}>
            {['A', 'B', 'C', 'D'].map((value) => <option key={value}>{value}</option>)}
          </select>
          <select aria-label="Clube" name="clubId" required>
            {filteredClubs.map((club) => <option key={club.id} value={club.id}>{club.name}</option>)}
          </select>
          <button type="submit">Criar com clube escolhido</button>
        </form>
      ) : (
        <div className={styles.premium}>
          <h3>Premium</h3>
          <p>Escolha livremente clubes das divisões A–D. Carreiras existentes não mudam.</p>
          <button onClick={() => void checkout()} type="button">Assinar Premium</button>
        </div>
      )}
    </section>
  );
}
