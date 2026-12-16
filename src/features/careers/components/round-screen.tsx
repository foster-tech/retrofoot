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
  type MatchSound,
} from "@/features/careers/match-audio";
import {
  latestEventAt,
  matchesForManagedCompetition,
  possessionPercentages,
  scoreAt,
} from "@/features/careers/round-playback";
import type { CareerClubDetails, PlayedMatch, RoundView } from "@/features/careers/round-types";
import { formatGameMoney } from "@/features/management/presentation";

import { LiveMatchControls, PenaltyChoice, type LiveUiAction } from "./live-match-controls";
import styles from "./round-screen.module.css";
import shell from "./career-shell.module.css";

type LiveRequestAction = LiveUiAction |
  { action: "TICK"; expectedMinute: number; minutes: number } |
  { action: "RESUME"; expectedMinute: number };

type ClubSummary = PlayedMatch["homeClub"];
type ClubDetailsState = { club: ClubSummary; data?: CareerClubDetails; error?: string };

const positions = {
  GOALKEEPER: "Goleiro", RIGHT_BACK: "Lateral direito", LEFT_BACK: "Lateral esquerdo",
  CENTER_BACK: "Zagueiro", DEFENSIVE_MIDFIELDER: "Volante", MIDFIELDER: "Meio-campista",
  ATTACKING_MIDFIELDER: "Meia-atacante", WINGER: "Ponta", FORWARD: "Atacante",
} satisfies Record<CareerClubDetails["players"][number]["position"], string>;
const playerStatuses = { AVAILABLE: "Disponível", INJURED: "Lesionado", SUSPENDED: "Suspenso" } as const;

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
  const [soundUnavailable, setSoundUnavailable] = useState(false);
  const [settlingLive, setSettlingLive] = useState(false);
  const [pauseMessage, setPauseMessage] = useState("");
  const [lineupOpen, setLineupOpen] = useState(false);
  const [clubDetails, setClubDetails] = useState<ClubDetailsState>();
  const retryKey = useRef<string | undefined>(undefined);
  const liveRequest = useRef(false);
  const clubRequest = useRef(0);
  const audioContext = useRef<AudioContext | null>(null);
  const heardEvents = useRef(new Set<string>());
  const pendingSounds = useRef(new Map<string, MatchSound>());
  const flushingSounds = useRef(false);
  const lineupDialog = useRef<HTMLDialogElement>(null);
  const clubDialog = useRef<HTMLDialogElement>(null);

  const flushMatchSounds = useCallback(async (context = audioContext.current) => {
    if (!soundEnabled || flushingSounds.current || pendingSounds.current.size === 0) return;
    flushingSounds.current = true;
    try {
      for (const [key, sound] of pendingSounds.current) {
        if (!await playMatchSound(context, sound)) {
          setSoundUnavailable(true);
          return;
        }
        heardEvents.current.add(key);
        pendingSounds.current.delete(key);
      }
      setSoundUnavailable(false);
    } catch {
      setSoundUnavailable(true);
    } finally {
      flushingSounds.current = false;
    }
  }, [soundEnabled]);

  async function ensureMatchAudio(enabled = soundEnabled) {
    if (!enabled) return false;
    if (!audioContext.current || audioContext.current.state === "closed") {
      audioContext.current = createMatchAudioContext();
    }
    try {
      const active = await activateMatchAudio(audioContext.current);
      setSoundUnavailable(!active);
      if (active) void flushMatchSounds(audioContext.current);
      return active;
    } catch {
      setSoundUnavailable(true);
      return false;
    }
  }

  function toggleSound() {
    if (soundUnavailable) {
      setSoundEnabled(true);
      setSoundUnavailable(false);
      void ensureMatchAudio(true);
      return;
    }
    const enabled = !soundEnabled;
    setSoundEnabled(enabled);
    if (enabled) void ensureMatchAudio(true);
    else {
      pendingSounds.current.clear();
      const context = audioContext.current;
      audioContext.current = null;
      if (context && context.state !== "closed") void context.close().catch(() => undefined);
    }
  }

  useEffect(() => () => {
    pendingSounds.current.clear();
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
    if (!managedMatch || !managedSide || !soundEnabled) return;
    for (const event of managedMatch.events) {
      if (event.minute !== minute) continue;
      const sound = matchSoundForEvent(event, managedSide);
      if (!sound) continue;
      const key = matchSoundEventKey(event);
      if (heardEvents.current.has(key) || pendingSounds.current.has(key)) continue;
      pendingSounds.current.set(key, sound);
    }
    const timer = window.setTimeout(() => void flushMatchSounds(), 0);
    return () => window.clearTimeout(timer);
  }, [flushMatchSounds, managedMatch, managedSide, minute, soundEnabled]);

  function startReplay() {
    heardEvents.current.clear();
    pendingSounds.current.clear();
    void ensureMatchAudio();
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

  async function openClubDetails(club: ClubSummary) {
    const request = ++clubRequest.current;
    setPlaying(false);
    setClubDetails({ club });
    if (clubDialog.current && !clubDialog.current.open) clubDialog.current.showModal();
    try {
      const response = await fetch(`/api/careers/${gameId}/clubs/${club.id}`);
      if (!response.ok) throw new Error();
      const data = await response.json() as CareerClubDetails;
      if (clubRequest.current === request) setClubDetails({ club, data });
    } catch {
      if (clubRequest.current === request) {
        setClubDetails({ club, error: "Não foi possível carregar os dados deste clube." });
      }
    }
  }

  function closeClubDetails() {
    clubRequest.current += 1;
    clubDialog.current?.close();
  }

  async function continueLive() {
    void ensureMatchAudio();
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
      pendingSounds.current.clear();
      void ensureMatchAudio();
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
  const possession = match ? possessionPercentages(match.statistics, minute) : null;
  const showMatchStatistics = Boolean(match && (
    minute === matchMinutes || match.id === round?.live?.managedFixtureId
  ));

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
                Som: {soundUnavailable ? "reativar" : soundEnabled ? "ligado" : "desligado"}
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
              <div>
                {match.homeClub.id === round.managedClubId
                  ? <span>{match.homeClub.name}</span>
                  : <button className={styles.clubDetailButton} onClick={() => void openClubDetails(match.homeClub)} type="button">{match.homeClub.name}</button>}
                <strong>{scoreAt(match, minute, "home")} – {scoreAt(match, minute, "away")}</strong>
                {match.awayClub.id === round.managedClubId
                  ? <span>{match.awayClub.name}</span>
                  : <button className={styles.clubDetailButton} onClick={() => void openClubDetails(match.awayClub)} type="button">{match.awayClub.name}</button>}
              </div>
              <p>Detalhes da partida · eventos mais recentes primeiro</p>
            </div>
            {showMatchStatistics && (
              <section className={styles.matchStatistics} aria-label="Estatísticas da partida">
                {possession ? <>
                  <div className={styles.possessionLabels}>
                    <b>{possession.home}%</b><span>Posse de bola</span><b>{possession.away}%</b>
                  </div>
                  <div
                    aria-label={`${match.homeClub.name} ${possession.home}% de posse; ${match.awayClub.name} ${possession.away}%`}
                    className={styles.possessionBar}
                    role="img"
                  >
                    <span className={styles.homePossession} style={{ width: `${possession.home}%` }} />
                    <span className={styles.awayPossession} style={{ width: `${possession.away}%` }} />
                  </div>
                </> : <p className={styles.status}>Posse de bola não registrada nesta partida antiga.</p>}
                <dl className={styles.matchNumbers}>
                  <div><dt>Finalizações</dt><dd>{match.statistics.home.shots} – {match.statistics.away.shots}</dd></div>
                  <div><dt>No alvo</dt><dd>{match.statistics.home.onTarget} – {match.statistics.away.onTarget}</dd></div>
                </dl>
              </section>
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
      <dialog
        aria-labelledby="club-dialog-title"
        className={`${styles.lineupDialog} ${styles.clubDialog}`}
        onClose={() => setClubDetails(undefined)}
        ref={clubDialog}
      >
        <header className={styles.dialogHeader}>
          <div><p>Informações do adversário</p><h2 id="club-dialog-title">{clubDetails?.club.name ?? "Clube"}</h2></div>
          <button aria-label="Fechar informações do clube" onClick={closeClubDetails} type="button">×</button>
        </header>
        {clubDetails?.data ? <>
          <dl className={styles.clubSummary}>
            <div><dt>Divisão</dt><dd>Série {clubDetails.data.club.currentDivision}</dd></div>
            <div><dt>Estádio</dt><dd>{clubDetails.data.club.stadiumCapacity.toLocaleString("pt-BR")} lugares</dd></div>
            <div><dt>Reputação</dt><dd>{clubDetails.data.club.reputation}</dd></div>
            <div><dt>Elenco</dt><dd>{clubDetails.data.players.length} jogadores</dd></div>
          </dl>
          <p className={styles.dialogHelp}>Consulta em modo somente leitura. Escalação, treino e tática continuam sob controle do clube adversário.</p>
          <div className={styles.clubRoster} role="region" aria-label={`Elenco de ${clubDetails.data.club.name}`} tabIndex={0}>
            <table>
              <thead><tr><th scope="col">Nº</th><th scope="col">Jogador</th><th scope="col">Posição</th><th scope="col">Idade</th><th scope="col">Força</th><th scope="col">Pot.</th><th scope="col">Condição</th><th scope="col">Moral</th><th scope="col">Situação</th></tr></thead>
              <tbody>{clubDetails.data.players.map((player) => <tr key={player.id}>
                <td>{player.shirtNumber ?? "–"}</td><th scope="row">{player.name}</th><td>{positions[player.position]}</td>
                <td>{player.age}</td><td>{player.overall}</td><td>{player.potential}</td><td>{player.fitness}</td>
                <td>{player.morale}</td><td data-unavailable={player.status !== "AVAILABLE" || undefined}>{playerStatuses[player.status]}</td>
              </tr>)}</tbody>
            </table>
          </div>
        </> : clubDetails?.error
          ? <p className={styles.injuryWarning} role="alert">{clubDetails.error}</p>
          : <p className={styles.dialogHelp} role="status">Carregando informações do clube…</p>}
      </dialog>
    </div>
  );
}
