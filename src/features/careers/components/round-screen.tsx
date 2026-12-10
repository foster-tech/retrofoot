"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

import { matchMinutes, type MatchEvent } from "@/domain/simulation/match";
import type { RoundView } from "@/features/careers/round-types";

import styles from "./round-screen.module.css";
import shell from "./career-shell.module.css";

function eventText(event: MatchEvent) {
  switch (event.type) {
    case "GOAL": return `Gol de ${event.playerName}`;
    case "YELLOW_CARD": return `Cartão amarelo para ${event.playerName}`;
    case "RED_CARD": return `${event.playerName} foi expulso`;
    case "INJURY": return `${event.playerName} saiu lesionado`;
    case "SUBSTITUTION": return `Entra ${event.playerName}, sai ${event.replacedPlayerName}`;
  }
}

export function RoundScreen({ gameId }: { gameId: string }) {
  const endpoint = `/api/careers/${gameId}/advance`;
  const router = useRouter();
  const [round, setRound] = useState<RoundView>();
  const [selectedMatch, setSelectedMatch] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [reload, setReload] = useState(0);
  const [minute, setMinute] = useState(matchMinutes);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const retryKey = useRef<string | undefined>(undefined);

  useEffect(() => {
    const controller = new AbortController();
    void fetch(endpoint, { signal: controller.signal }).then(async (response) => {
      if (!response.ok) throw new Error("A rodada está indisponível.");
      setRound(await response.json() as RoundView);
    }).catch(() => {
      if (!controller.signal.aborted) setMessage("Não foi possível carregar a rodada.");
    });
    return () => controller.abort();
  }, [endpoint, reload]);

  const active = playing && minute < matchMinutes;
  useEffect(() => {
    if (!active) return;
    const timer = window.setInterval(() => setMinute((value) => Math.min(matchMinutes, value + 1)), 200 / speed);
    return () => window.clearInterval(timer);
  }, [active, speed]);

  const match = round?.matches.find((entry) => entry.id === selectedMatch) ??
    round?.matches.find((entry) => entry.homeClub.id === round.managedClubId || entry.awayClub.id === round.managedClubId) ??
    round?.matches[0];
  const events = match?.events.filter((event) => event.minute <= minute) ?? [];
  const goals = (side: MatchEvent["side"]) => events.filter((event) => event.type === "GOAL" && event.side === side).length;

  async function advance(narrated: boolean) {
    if (!round || busy) return;
    setBusy(true);
    setMessage("");
    retryKey.current ??= crypto.randomUUID();
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idempotencyKey: retryKey.current, expectedRound: round.activeRound, expectedYear: round.activeYear }),
      });
      if (response.status === 409) {
        const latest = await fetch(endpoint);
        if (!latest.ok) throw new Error();
        setRound(await latest.json() as RoundView);
        retryKey.current = undefined;
        setMinute(matchMinutes);
        setPlaying(false);
        setMessage("A rodada já foi jogada em outra aba. O resultado foi atualizado.");
        router.refresh();
        return;
      }
      if (!response.ok) throw new Error();
      const saved = await response.json() as RoundView;
      retryKey.current = undefined;
      setRound(saved);
      setSelectedMatch("");
      const replay = narrated && saved.matches.length > 0;
      setMinute(replay ? 0 : matchMinutes);
      setPlaying(replay);
      router.refresh();
    } catch {
      setMessage("Não foi possível carregar o resultado. Tente novamente.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={styles.screen} aria-busy={busy}>
      {message && <p className={styles.status} role="status">{message}</p>}
      {!round && message && <div><button className={shell.button} type="button" onClick={() => { setMessage(""); setReload((value) => value + 1); }}>Tentar novamente</button></div>}
      {!round && !message && <p role="status">Carregando rodada…</p>}
      {round && (
        <div className={styles.controls}>
          <button disabled={busy || active} onClick={() => void advance(true)} type="button">
            Narrar rodada {round.activeRound + 1} de {round.activeYear}
          </button>
          <button disabled={busy || active} onClick={() => void advance(false)} type="button">Simular rapidamente</button>
        </div>
      )}
      {busy && <p role="status">Salvando a rodada…</p>}
      {round && !match && round.resultingRound > 0 && <p>Sem partidas na rodada {round.resultingRound}.</p>}
      {round && match && (
        <section className={styles.match} aria-labelledby="match-title">
          <h2 id="match-title">{round.seasonYear} · Rodada {round.resultingRound} · {match.competition}</h2>
          {round.matches.length > 1 && (
            <label className={styles.field}>
              Partida
              <select value={match.id} onChange={(event) => {
                setSelectedMatch(event.target.value);
                setMinute(matchMinutes);
                setPlaying(false);
              }}>
                {round.matches.map((entry) => (
                  <option key={entry.id} value={entry.id}>{entry.homeClub.name} × {entry.awayClub.name}</option>
                ))}
              </select>
            </label>
          )}
          <div className={styles.scoreboard}>
            <span>{match.homeClub.name}</span>
            <strong aria-live="polite">{goals("home")} – {goals("away")}</strong>
            <span>{match.awayClub.name}</span>
          </div>
          <div className={styles.controls}>
            <span className={styles.clock}>{minute === matchMinutes ? "Fim de jogo · 90′" : `${minute}′`}</span>
            {minute < matchMinutes ? (
              <>
                <button onClick={() => setPlaying((value) => !value)} type="button">{playing ? "Pausar" : "Continuar"}</button>
                <button onClick={() => { setMinute(matchMinutes); setPlaying(false); }} type="button">Ver placar final</button>
              </>
            ) : (
              <button onClick={() => { setMinute(0); setPlaying(true); }} type="button">Rever narração</button>
            )}
            <label className={styles.field}>
              Velocidade
              <select value={speed} onChange={(event) => setSpeed(Number(event.target.value))}>
                <option value={1}>1×</option><option value={2}>2×</option><option value={4}>4×</option>
              </select>
            </label>
          </div>
          {minute === matchMinutes && (
            <p className={styles.status}>
              Finalizações {match.statistics.home.shots} – {match.statistics.away.shots} · No alvo {match.statistics.home.onTarget} – {match.statistics.away.onTarget}
            </p>
          )}
          {minute === matchMinutes && match.decider && (
            <p>
              Agregado {match.decider.aggregate.home} – {match.decider.aggregate.away}
              {match.decider.extraTime && ` · Prorrogação ${match.decider.extraTime.home} – ${match.decider.extraTime.away}`}
              {match.decider.penalties && ` · Pênaltis ${match.decider.penalties.home} – ${match.decider.penalties.away}`}
              {` · Vencedor ${match.decider.winnerClubId === match.homeClub.id ? match.homeClub.name : match.awayClub.name}`}
            </p>
          )}
          {events.length ? (
            <ol className={styles.events} aria-label="Eventos da partida">
              {events.map((event, index) => (
                <li key={index}>
                  <span className={styles.clock}>{event.minute}′</span>
                  <span>{eventText(event)} <small>· {event.side === "home" ? match.homeClub.name : match.awayClub.name}</small></span>
                </li>
              ))}
            </ol>
          ) : <p className={styles.status}>{minute < matchMinutes ? "Aguardando o primeiro lance." : "Partida sem lances registrados."}</p>}
        </section>
      )}
    </div>
  );
}
