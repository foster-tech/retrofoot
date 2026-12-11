"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

import { matchMinutes, type MatchEvent } from "@/domain/simulation/match";
import { matchesForManagedCompetition, pauseAtMinute, scoreAt } from "@/features/careers/round-playback";
import type { PlayedMatch, RoundView } from "@/features/careers/round-types";

import styles from "./round-screen.module.css";
import shell from "./career-shell.module.css";

function eventText(event: MatchEvent) {
  switch (event.type) {
    case "GOAL": return `Gol de ${event.playerName}`;
    case "PENALTY": return event.scored ? `Pênalti convertido por ${event.playerName}` : `Pênalti perdido por ${event.playerName}`;
    case "YELLOW_CARD": return `Cartão amarelo para ${event.playerName}`;
    case "RED_CARD": return `${event.playerName} foi expulso`;
    case "INJURY": return `${event.playerName} saiu lesionado`;
    case "SUBSTITUTION": return `Entra ${event.playerName}, sai ${event.replacedPlayerName}`;
  }
}

function eventIcon(event: MatchEvent) {
  switch (event.type) {
    case "GOAL": return "⚽";
    case "PENALTY": return "P";
    case "YELLOW_CARD": return "🟨";
    case "RED_CARD": return "🟥";
    case "INJURY": return "✚";
    case "SUBSTITUTION": return "⇄";
  }
}

function includesManagedClub(match: PlayedMatch, managedClubId: string | null) {
  return match.homeClub.id === managedClubId || match.awayClub.id === managedClubId;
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
  const [pauseMessage, setPauseMessage] = useState("");
  const [halftime, setHalftime] = useState(false);
  const retryKey = useRef<string | undefined>(undefined);
  const handledPauses = useRef(new Set<string>());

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

  const divisionMatches = round ? matchesForManagedCompetition(round.matches, round.managedClubId) : [];
  const managedMatch = divisionMatches.find((entry) => includesManagedClub(entry, round?.managedClubId ?? null));
  const match = divisionMatches.find((entry) => entry.id === selectedMatch) ?? managedMatch ?? divisionMatches[0];
  const events = match?.events.filter((event) => event.minute <= minute).toReversed() ?? [];

  useEffect(() => {
    if (!playing || !managedMatch || !round) return;
    const reason = pauseAtMinute(managedMatch, round.managedClubId, minute);
    if (!reason || handledPauses.current.has(reason.key)) return;
    handledPauses.current.add(reason.key);
    setSelectedMatch(managedMatch.id);
    setPauseMessage(reason.message);
    setHalftime(reason.halftime);
    setPlaying(false);
  }, [managedMatch, minute, playing, round]);

  function startReplay() {
    handledPauses.current.clear();
    setPauseMessage("");
    setHalftime(false);
    setSelectedMatch(managedMatch?.id ?? divisionMatches[0]?.id ?? "");
    setMinute(0);
    setPlaying(true);
  }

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
      handledPauses.current.clear();
      setRound(saved);
      setSelectedMatch("");
      setPauseMessage("");
      setHalftime(false);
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
        <div className={styles.topControls}>
          <button disabled={busy || active} onClick={() => void advance(true)} type="button">
            Narrar rodada {round.activeRound + 1} de {round.activeYear}
          </button>
          <button disabled={busy || active} onClick={() => void advance(false)} type="button">Simular rapidamente</button>
        </div>
      )}
      {busy && <p role="status">Salvando a rodada…</p>}
      {round && !match && round.resultingRound > 0 && <p>Sem partidas na rodada {round.resultingRound}.</p>}
      {round && match && (
        <section className={styles.matchday} aria-labelledby="match-title">
          <header className={styles.roundHeader}>
            <div>
              <p>Resultados ao vivo</p>
              <h2 id="match-title">{round.seasonYear} · Rodada {round.resultingRound} · {match.competition}</h2>
            </div>
            <span className={styles.clock} aria-live="polite">{minute === matchMinutes ? "Fim de jogo · 90′" : minute === 45 && !playing ? "Intervalo · 45′" : `${minute}′`}</span>
          </header>

          <div className={styles.playbackControls}>
            {minute < matchMinutes ? (
              <>
                <button onClick={() => { setPauseMessage(""); setHalftime(false); setPlaying((value) => !value); }} type="button">{playing ? "Pausar rodada" : "Continuar rodada"}</button>
                <button onClick={() => { setMinute(matchMinutes); setPlaying(false); setPauseMessage(""); setHalftime(false); }} type="button">Ver placar final</button>
              </>
            ) : <button onClick={startReplay} type="button">Rever narração</button>}
            <label className={styles.field}>Velocidade
              <select value={speed} onChange={(event) => setSpeed(Number(event.target.value))}>
                <option value={1}>1×</option><option value={2}>2×</option><option value={4}>4×</option>
              </select>
            </label>
          </div>

          {pauseMessage && (
            <div className={styles.pauseNotice} role="status">
              <div><strong>Jogo pausado</strong><span>{pauseMessage}</span></div>
              {halftime && <Link className={shell.button} href={`/carreiras/${gameId}/elenco`} rel="noopener noreferrer" target="_blank">Ajustar time para o 2º tempo</Link>}
            </div>
          )}

          <div className={styles.matchGrid} aria-label={`Partidas de ${match.competition}`}>
            {divisionMatches.map((entry) => {
              const managed = includesManagedClub(entry, round.managedClubId);
              const selected = entry.id === match.id;
              return (
                <button
                  aria-pressed={selected}
                  className={`${styles.matchRow} ${managed ? styles.managedMatch : ""}`}
                  key={entry.id}
                  onClick={() => setSelectedMatch(entry.id)}
                  type="button"
                >
                  <span className={styles.homeTeam}>{entry.homeClub.name}</span>
                  <strong>{scoreAt(entry, minute, "home")}<span>–</span>{scoreAt(entry, minute, "away")}</strong>
                  <span className={styles.awayTeam}>{entry.awayClub.name}</span>
                  {managed && <small>Seu jogo</small>}
                </button>
              );
            })}
          </div>

          <article className={styles.details} aria-label={`Detalhes de ${match.homeClub.name} contra ${match.awayClub.name}`}>
            <div className={styles.detailHeader}>
              <div><span>{match.homeClub.name}</span><strong>{scoreAt(match, minute, "home")} – {scoreAt(match, minute, "away")}</strong><span>{match.awayClub.name}</span></div>
              <p>Detalhes da partida · eventos mais recentes primeiro</p>
            </div>
            {minute === matchMinutes && (
              <p className={styles.status}>Finalizações {match.statistics.home.shots} – {match.statistics.away.shots} · No alvo {match.statistics.home.onTarget} – {match.statistics.away.onTarget}</p>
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
                  <li key={`${event.minute}-${event.type}-${event.playerId}-${index}`}>
                    <span className={styles.eventIcon} aria-hidden="true">{eventIcon(event)}</span>
                    <span className={styles.clock}>{event.minute}′</span>
                    <span>{eventText(event)} <small>· {event.side === "home" ? match.homeClub.name : match.awayClub.name}</small></span>
                  </li>
                ))}
              </ol>
            ) : <p className={styles.status}>{minute < matchMinutes ? "Aguardando o primeiro lance." : "Partida sem lances registrados."}</p>}
          </article>
        </section>
      )}
    </div>
  );
}
