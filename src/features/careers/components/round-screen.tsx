"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

import { matchMinutes, type MatchEvent } from "@/domain/simulation/match";
import { liveSpeedPlan, nextPlaybackMinute } from "@/features/careers/live-playback";
import {
  activateMatchAudio,
  createMatchAudioContext,
  matchSoundEventKey,
  matchSoundForEvent,
  playMatchSound,
} from "@/features/careers/match-audio";
import { latestEventAt, matchesForManagedCompetition, scoreAt } from "@/features/careers/round-playback";
import type { PlayedMatch, RoundView } from "@/features/careers/round-types";
import { formatGameMoney } from "@/features/management/presentation";

import { LiveMatchControls, PenaltyChoice, type LiveUiAction } from "./live-match-controls";
import styles from "./round-screen.module.css";
import shell from "./career-shell.module.css";

type LiveRequestAction = LiveUiAction |
  { action: "TICK"; expectedMinute: number; minutes: number } |
  { action: "RESUME"; expectedMinute: number };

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

function pauseTitle(kind: NonNullable<NonNullable<RoundView["live"]>["pause"]>["kind"]) {
  return { HALFTIME: "Intervalo", INJURY: "Lesão", RED_CARD: "Expulsão", PENALTY: "Pênalti" }[kind];
}

export function RoundScreen({ gameId }: { gameId: string }) {
  const endpoint = `/api/careers/${gameId}/advance`;
  const liveEndpoint = `/api/careers/${gameId}/live`;
  const router = useRouter();
  const [round, setRound] = useState<RoundView>();
  const [selectedMatch, setSelectedMatch] = useState("");
  const [busy, setBusy] = useState(false);
  const [liveBusy, setLiveBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [reload, setReload] = useState(0);
  const [minute, setMinute] = useState(matchMinutes);
  const [targetMinute, setTargetMinute] = useState(matchMinutes);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(0.5);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [settlingLive, setSettlingLive] = useState(false);
  const [pauseMessage, setPauseMessage] = useState("");
  const [lineupOpen, setLineupOpen] = useState(false);
  const retryKey = useRef<string | undefined>(undefined);
  const liveRequest = useRef(false);
  const audioContext = useRef<AudioContext | null>(null);
  const heardEvents = useRef(new Set<string>());
  const lineupDialog = useRef<HTMLDialogElement>(null);

  function ensureMatchAudio(enabled = soundEnabled) {
    if (!enabled) return;
    if (!audioContext.current || audioContext.current.state === "closed") {
      audioContext.current = createMatchAudioContext();
    }
    void activateMatchAudio(audioContext.current).catch(() => undefined);
  }

  function toggleSound() {
    const enabled = !soundEnabled;
    setSoundEnabled(enabled);
    if (enabled) ensureMatchAudio(true);
    else {
      const context = audioContext.current;
      audioContext.current = null;
      if (context && context.state !== "closed") void context.close().catch(() => undefined);
    }
  }

  useEffect(() => () => {
    const context = audioContext.current;
    audioContext.current = null;
    if (context && context.state !== "closed") void context.close();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void fetch(endpoint, { signal: controller.signal }).then(async (response) => {
      if (!response.ok) throw new Error("A rodada está indisponível.");
      const saved = await response.json() as RoundView;
      setRound(saved);
      const savedMinute = saved.live?.minute ?? matchMinutes;
      setMinute(savedMinute);
      setTargetMinute(savedMinute);
      setSelectedMatch(saved.live?.managedFixtureId ?? "");
      setPlaying(false);
      setPauseMessage(saved.live && !saved.live.pause && saved.live.minute > 0 ? "Partida recuperada e pausada." : "");
    }).catch(() => {
      if (!controller.signal.aborted) setMessage("Não foi possível carregar a rodada.");
    });
    return () => controller.abort();
  }, [endpoint, reload]);

  const replaying = playing && !round?.live && minute < matchMinutes;
  useEffect(() => {
    if (!replaying) return;
    const timer = window.setInterval(() => setMinute((value) => Math.min(matchMinutes, value + 1)), 200 / speed);
    return () => window.clearInterval(timer);
  }, [replaying, speed]);

  const performLiveAction = useCallback(async (action: LiveRequestAction, continueAfter = false) => {
    if (liveRequest.current) return false;
    const automaticTick = action.action === "TICK";
    let continuePlayback = false;
    liveRequest.current = true;
    if (!automaticTick) setLiveBusy(true);
    setMessage("");
    try {
      const response = await fetch(liveEndpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(action),
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => null) as { message?: string } | null;
        throw new Error(payload?.message ?? "Não foi possível atualizar a partida.");
      }
      const saved = await response.json() as RoundView;
      setRound(saved);
      setTargetMinute(saved.live?.minute ?? matchMinutes);
      if (saved.live?.pause) {
        setSelectedMatch(saved.live.managedFixtureId);
        setPauseMessage("");
        if (action.action === "RESUME") setPlaying(false);
      } else if (!saved.live) {
        setPauseMessage("");
        if (automaticTick) setSettlingLive(true);
        else {
          setMinute(matchMinutes);
          setPlaying(false);
          router.refresh();
        }
      } else if (continueAfter) continuePlayback = true;
      return true;
    } catch (error) {
      setPlaying(false);
      setMessage(error instanceof Error ? error.message : "Não foi possível atualizar a partida.");
      return false;
    } finally {
      liveRequest.current = false;
      if (!automaticTick) setLiveBusy(false);
      // O próximo TICK só pode ser agendado depois que a trava desta requisição for liberada.
      if (continuePlayback) setPlaying(true);
    }
  }, [liveEndpoint, router]);

  const speedPlan = liveSpeedPlan(speed);
  useEffect(() => {
    if ((!round?.live && !settlingLive) || !playing || minute >= targetMinute) return;
    const timer = window.setTimeout(() => {
      const nextMinute = nextPlaybackMinute(minute, targetMinute);
      setMinute(nextMinute);
      if (nextMinute >= targetMinute && round?.live?.pause) setPlaying(false);
      if (settlingLive && nextMinute >= matchMinutes) {
        setSettlingLive(false);
        setPlaying(false);
        router.refresh();
      }
    }, speedPlan.minuteDurationMs);
    return () => window.clearTimeout(timer);
  }, [minute, playing, round?.live, router, settlingLive, speedPlan.minuteDurationMs, targetMinute]);

  useEffect(() => {
    const live = round?.live;
    if (!live || !playing || live.pause || live.minute >= matchMinutes || minute < targetMinute || liveRequest.current) return;
    const timer = window.setTimeout(() => {
      void performLiveAction({ action: "TICK", expectedMinute: live.minute, minutes: speedPlan.batchMinutes });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [minute, performLiveAction, playing, round?.live, speedPlan.batchMinutes, targetMinute]);

  const divisionMatches = round ? matchesForManagedCompetition(round.matches, round.managedClubId) : [];
  const managedMatch = divisionMatches.find((entry) => includesManagedClub(entry, round?.managedClubId ?? null));
  const match = divisionMatches.find((entry) => entry.id === selectedMatch) ?? managedMatch ?? divisionMatches[0];
  const events = match?.events.filter((event) => event.minute <= minute).toReversed() ?? [];
  const managedSide = managedMatch && round?.managedClubId
    ? managedMatch.homeClub.id === round.managedClubId ? "home" : "away"
    : null;

  useEffect(() => {
    if (!managedMatch || !managedSide) return;
    for (const event of managedMatch.events) {
      if (event.minute !== minute) continue;
      const sound = matchSoundForEvent(event, managedSide);
      if (!sound) continue;
      const key = matchSoundEventKey(event);
      if (heardEvents.current.has(key)) continue;
      heardEvents.current.add(key);
      if (soundEnabled) void playMatchSound(audioContext.current, sound).catch(() => undefined);
    }
  }, [managedMatch, managedSide, minute, soundEnabled]);

  function startReplay() {
    heardEvents.current.clear();
    ensureMatchAudio();
    setPauseMessage("");
    setSelectedMatch(managedMatch?.id ?? divisionMatches[0]?.id ?? "");
    setMinute(0);
    setTargetMinute(matchMinutes);
    setPlaying(true);
  }

  function openLineup() {
    if (!round?.live) return;
    setPlaying(false);
    setLineupOpen(true);
    if (lineupDialog.current && !lineupDialog.current.open) lineupDialog.current.showModal();
  }

  function closeLineup() {
    lineupDialog.current?.close();
  }

  async function continueLive() {
    ensureMatchAudio();
    if (settlingLive) {
      setPlaying(true);
      return;
    }
    const live = round?.live;
    if (!live) return;
    setPauseMessage("");
    if (live.pause && minute < targetMinute) {
      setPlaying(true);
      return;
    }
    if (live.pause?.kind === "PENALTY") return;
    if (live.minute >= matchMinutes) {
      setPlaying(false);
      const finished = await performLiveAction({ action: "RESUME", expectedMinute: live.minute });
      if (!finished) setPlaying(false);
      return;
    }
    if (live.pause) {
      setPlaying(false);
      const resumed = await performLiveAction({ action: "RESUME", expectedMinute: live.minute }, true);
      if (!resumed) setPlaying(false);
    } else {
      setPlaying(true);
    }
  }

  const liveMinute = round?.live?.minute;
  const livePauseKind = round?.live?.pause?.kind;
  useEffect(() => {
    if (liveMinute === undefined || liveMinute < matchMinutes || livePauseKind === "PENALTY" || liveRequest.current) return;
    void performLiveAction({ action: "RESUME", expectedMinute: liveMinute });
  }, [liveMinute, livePauseKind, performLiveAction]);

  async function advance(narrated: boolean) {
    if (!round || busy) return;
    if (narrated) {
      heardEvents.current.clear();
      ensureMatchAudio();
    }
    setBusy(true);
    setMessage("");
    retryKey.current ??= crypto.randomUUID();
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          idempotencyKey: retryKey.current, expectedRound: round.activeRound,
          expectedYear: round.activeYear, mode: narrated ? "LIVE" : "QUICK",
        }),
      });
      if (response.status === 409) {
        const latest = await fetch(endpoint);
        if (!latest.ok) throw new Error();
        const saved = await latest.json() as RoundView;
        setRound(saved);
        const savedMinute = saved.live?.minute ?? matchMinutes;
        setMinute(savedMinute);
        setTargetMinute(savedMinute);
        setSelectedMatch(saved.live?.managedFixtureId ?? "");
        retryKey.current = undefined;
        setPlaying(false);
        setMessage(saved.live ? "A partida em andamento foi recuperada." : "A rodada já foi jogada em outra aba. O resultado foi atualizado.");
        router.refresh();
        return;
      }
      if (!response.ok) throw new Error();
      const saved = await response.json() as RoundView;
      retryKey.current = undefined;
      setRound(saved);
      setSelectedMatch(saved.live?.managedFixtureId ?? "");
      setPauseMessage("");
      const savedMinute = saved.live?.minute ?? matchMinutes;
      setMinute(savedMinute);
      setTargetMinute(savedMinute);
      setPlaying(Boolean(saved.live && !saved.live.pause));
      router.refresh();
    } catch {
      setMessage("Não foi possível iniciar a rodada. Tente novamente.");
    } finally {
      setBusy(false);
    }
  }

  const livePause = minute >= targetMinute ? round?.live?.pause : null;
  const terminalRecovery = liveMinute !== undefined && liveMinute >= matchMinutes && livePauseKind !== "PENALTY";
  const visiblePauseMessage = terminalRecovery
    ? "A partida terminou. Finalize a rodada para iniciar o próximo jogo."
    : livePause?.message ?? pauseMessage;
  const livePlayback = Boolean(round?.live || settlingLive);
  const visiblyPlaying = playing && !livePause;

  return (
    <div className={styles.screen} aria-busy={busy || liveBusy}>
      {message && <p className={styles.status} role="status">{message}</p>}
      {!round && message && <div><button className={shell.button} type="button" onClick={() => { setMessage(""); setReload((value) => value + 1); }}>Tentar novamente</button></div>}
      {!round && !message && <p role="status">Carregando rodada…</p>}
      {round && !round.live && minute === matchMinutes && !playing && (
        <div className={styles.topControls}>
          <button disabled={busy} onClick={() => void advance(true)} type="button">
            Narrar rodada {round.activeRound + 1} de {round.activeYear}
          </button>
          <button disabled={busy} onClick={() => void advance(false)} type="button">Simular rapidamente</button>
        </div>
      )}
      {busy && <p role="status">Preparando a rodada…</p>}
      {round && !match && round.resultingRound > 0 && <p>Sem partidas na rodada {round.resultingRound}.</p>}
      {round && match && (
        <section className={styles.matchday} aria-labelledby="match-title">
          <header className={styles.roundHeader}>
            <div>
              <p>Resultados ao vivo</p>
              <h2 id="match-title">{round.seasonYear} · Rodada {round.resultingRound} · {match.competition}</h2>
            </div>
            <span className={`${styles.clock} ${styles.matchClock}`} aria-live="polite">
              {minute === matchMinutes ? "Fim de jogo · 90′" : livePause?.kind === "HALFTIME" ? "Intervalo · 45′" : `${minute}′`}
            </span>
          </header>

          <div className={styles.playbackControls}>
            {livePlayback ? (
              <>
                {visiblyPlaying ? (
                  <button className={styles.playbackAction} disabled={liveBusy} onClick={() => { setPlaying(false); setPauseMessage("Você pausou a partida. Faça ajustes ou continue quando quiser."); }} type="button">Pausar partida</button>
                ) : livePause?.kind !== "PENALTY" && (minute < matchMinutes || terminalRecovery) && (
                  <button className={`${styles.continueButton} ${styles.playbackAction}`} disabled={liveBusy} onClick={() => void continueLive()} type="button">
                    {terminalRecovery ? "Finalizar partida" : "Continuar partida"}
                  </button>
                )}
                {round.live && !terminalRecovery && <button disabled={liveBusy} onClick={openLineup} type="button">Alterar equipe</button>}
              </>
            ) : minute < matchMinutes ? (
              <>
                <button className={!playing ? styles.continueButton : undefined} onClick={() => setPlaying((value) => !value)} type="button">{playing ? "Pausar replay" : "Continuar replay"}</button>
                <button onClick={() => { setMinute(matchMinutes); setPlaying(false); }} type="button">Ver placar final</button>
              </>
            ) : <button onClick={startReplay} type="button">Rever narração</button>}
            {(livePlayback || minute < matchMinutes) && (
              <label className={styles.field}>Velocidade
                <select value={speed} onChange={(event) => setSpeed(Number(event.target.value))}>
                  <option value={0.25}>0,25× · bem lento</option><option value={0.5}>0,5× · lento</option>
                  <option value={1}>1×</option><option value={2}>2×</option><option value={4}>4×</option>
                </select>
              </label>
            )}
            {(livePlayback || minute < matchMinutes) && (
              <button
                aria-pressed={soundEnabled}
                className={styles.soundButton}
                onClick={toggleSound}
                type="button"
              >
                Som: {soundEnabled ? "ligado" : "desligado"}
              </button>
            )}
          </div>

          {visiblePauseMessage && (
            <div className={styles.pauseNotice} role="status">
              <div>
                <strong>{livePause ? pauseTitle(livePause.kind) : "Partida pausada"}</strong>
                <span>{visiblePauseMessage}</span>
              </div>
              {livePause?.kind === "PENALTY" && round.live ? (
                <PenaltyChoice busy={liveBusy} live={round.live} onAction={performLiveAction} />
              ) : round.live && terminalRecovery ? (
                <button className={shell.button} disabled={liveBusy} onClick={() => void continueLive()} type="button">Finalizar partida</button>
              ) : round.live && (
                <button className={shell.button} disabled={liveBusy} onClick={openLineup} type="button">Fazer ajustes</button>
              )}
            </div>
          )}

          <article className={styles.details} aria-label={`Detalhes de ${match.homeClub.name} contra ${match.awayClub.name}`}>
            <div className={styles.detailHeader}>
              <div><span>{match.homeClub.name}</span><strong>{scoreAt(match, minute, "home")} – {scoreAt(match, minute, "away")}</strong><span>{match.awayClub.name}</span></div>
              <p>Detalhes da partida · eventos mais recentes primeiro</p>
            </div>
            {minute === matchMinutes && (
              <p className={styles.status}>Finalizações {match.statistics.home.shots} – {match.statistics.away.shots} · No alvo {match.statistics.home.onTarget} – {match.statistics.away.onTarget}</p>
            )}
            {match.attendance !== null && match.gateRevenueCents !== null && (
              <dl className={styles.matchFinance} aria-label="Público e bilheteria da partida">
                <div><dt>Ingressos vendidos</dt><dd>{match.attendance.toLocaleString("pt-BR")}</dd></div>
                <div><dt>Receita de bilheteria</dt><dd>{formatGameMoney(BigInt(match.gateRevenueCents))}</dd></div>
              </dl>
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

          <div className={styles.matchGrid} aria-label={`Partidas de ${match.competition}`}>
            {divisionMatches.map((entry) => {
              const managed = includesManagedClub(entry, round.managedClubId);
              const selected = entry.id === match.id;
              const latest = latestEventAt(entry, minute);
              return (
                <button
                  aria-pressed={selected}
                  className={`${styles.matchRow} ${managed ? styles.managedMatch : ""}`}
                  key={entry.id}
                  onClick={() => setSelectedMatch(entry.id)}
                  type="button"
                >
                  <span className={styles.matchSummary}>
                    <span className={styles.homeTeam}>{entry.homeClub.name}</span>
                    <strong>{scoreAt(entry, minute, "home")}<span>–</span>{scoreAt(entry, minute, "away")}</strong>
                    <span className={styles.awayTeam}>{entry.awayClub.name}</span>
                  </span>
                  <span className={styles.matchUpdate}>
                    {latest ? <>
                      <span className={styles.eventIcon} aria-hidden="true">{eventIcon(latest)}</span>
                      <span><span className={styles.clock}>{latest.minute}′</span> · {eventText(latest)}</span>
                    </> : <span>{minute === matchMinutes ? "Partida sem lances" : "Aguardando lance"}</span>}
                  </span>
                  {managed && <small>Seu jogo</small>}
                </button>
              );
            })}
          </div>
        </section>
      )}
      <dialog aria-labelledby="lineup-dialog-title" className={styles.lineupDialog} onClose={() => setLineupOpen(false)} ref={lineupDialog}>
        <header className={styles.dialogHeader}>
          <div><p>Partida pausada</p><h2 id="lineup-dialog-title">Ajustes durante o jogo</h2></div>
          <button aria-label="Fechar ajustes" onClick={closeLineup} type="button">×</button>
        </header>
        <p className={styles.dialogHelp}>As alterações passam a valer nos próximos lances. Ao fechar, a partida permanece pausada.</p>
        {lineupOpen && round?.live && <LiveMatchControls busy={liveBusy} live={round.live} onAction={performLiveAction} />}
      </dialog>
    </div>
  );
}
