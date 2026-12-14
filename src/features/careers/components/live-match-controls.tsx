"use client";

import { useState, type FormEvent } from "react";

import type { RoundView } from "@/features/careers/round-types";

import styles from "./round-screen.module.css";

type LiveRound = NonNullable<RoundView["live"]>;

export type LiveUiAction =
  | { action: "SUBSTITUTE"; expectedMinute: number; inPlayerId: string; outPlayerId?: string }
  | { action: "TACTIC"; expectedMinute: number; tactic: LiveRound["managedTeam"]["tactic"] }
  | { action: "PENALTY"; expectedMinute: number; playerId: string };

type SubmitAction = (action: LiveUiAction) => Promise<boolean>;

export function PenaltyChoice({ busy, live, onAction }: { busy: boolean; live: LiveRound; onAction: SubmitAction }) {
  const [playerId, setPlayerId] = useState(live.managedTeam.active[0]?.id ?? "");
  const selectedPlayerId = live.managedTeam.active.some((player) => player.id === playerId)
    ? playerId : live.managedTeam.active[0]?.id ?? "";

  return (
    <form className={styles.penaltyChoice} onSubmit={(event) => {
      event.preventDefault();
      if (selectedPlayerId) void onAction({ action: "PENALTY", expectedMinute: live.minute, playerId: selectedPlayerId });
    }}>
      <label>Escolha o cobrador
        <select disabled={busy} onChange={(event) => setPlayerId(event.target.value)} value={selectedPlayerId}>
          {live.managedTeam.active.map((player) => (
            <option key={player.id} value={player.id}>{player.name} · {player.position} · força {player.overall}</option>
          ))}
        </select>
      </label>
      <button className={styles.continueButton} disabled={busy || !selectedPlayerId} type="submit">
        {busy ? "Cobrando…" : "Confirmar cobrador"}
      </button>
    </form>
  );
}

export function LiveMatchControls({ busy, live, onAction }: { busy: boolean; live: LiveRound; onAction: SubmitAction }) {
  const injury = live.pause?.kind === "INJURY" && live.pause.side === live.managedSide;
  const [outPlayerId, setOutPlayerId] = useState(live.managedTeam.active[0]?.id ?? "");
  const [inPlayerId, setInPlayerId] = useState(live.managedTeam.reserves[0]?.id ?? "");
  const [tactic, setTactic] = useState(live.managedTeam.tactic);
  const [feedback, setFeedback] = useState("");
  const selectedOutPlayerId = live.managedTeam.active.some((player) => player.id === outPlayerId)
    ? outPlayerId : live.managedTeam.active[0]?.id ?? "";
  const selectedInPlayerId = live.managedTeam.reserves.some((player) => player.id === inPlayerId)
    ? inPlayerId : live.managedTeam.reserves[0]?.id ?? "";
  const canSubstitute = live.managedTeam.substitutions < live.managedTeam.maxSubstitutions &&
    live.managedTeam.reserves.length > 0;

  async function substitute(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedback("");
    const saved = await onAction({
      action: "SUBSTITUTE", expectedMinute: live.minute, inPlayerId: selectedInPlayerId,
      ...(!injury && selectedOutPlayerId ? { outPlayerId: selectedOutPlayerId } : {}),
    });
    if (saved) setFeedback("Substituição confirmada. A partida continua pausada.");
  }

  async function saveTactic(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedback("");
    const saved = await onAction({ action: "TACTIC", expectedMinute: live.minute, tactic });
    if (saved) setFeedback("Estratégia atualizada para os próximos lances.");
  }

  return (
    <div className={styles.liveEditor}>
      <p className={styles.editorSummary}>
        {live.managedTeam.substitutions} de {live.managedTeam.maxSubstitutions} substituições usadas
      </p>
      {injury && <p className={styles.injuryWarning}>{live.pause?.playerName} precisa ser substituído antes de continuar.</p>}
      <form className={styles.editorForm} onSubmit={substitute}>
        <h3>Substituição</h3>
        {!injury && (
          <label>Jogador que sai
            <select disabled={busy || !canSubstitute} onChange={(event) => setOutPlayerId(event.target.value)} value={selectedOutPlayerId}>
              {live.managedTeam.active.map((player) => (
                <option key={player.id} value={player.id}>{player.name} · {player.position} · força {player.overall}</option>
              ))}
            </select>
          </label>
        )}
        <label>Jogador que entra
          <select disabled={busy || !canSubstitute} onChange={(event) => setInPlayerId(event.target.value)} value={selectedInPlayerId}>
            {live.managedTeam.reserves.map((player) => (
              <option key={player.id} value={player.id}>{player.name} · {player.position} · força {player.overall}</option>
            ))}
          </select>
        </label>
        <button disabled={busy || !canSubstitute || !selectedInPlayerId || (!injury && !selectedOutPlayerId)} type="submit">
          {busy ? "Salvando…" : "Confirmar substituição"}
        </button>
        {!canSubstitute && <p className={styles.status}>Não há substituições disponíveis.</p>}
      </form>

      <form className={styles.editorForm} onSubmit={saveTactic}>
        <h3>Estratégia</h3>
        <label>Estilo
          <select disabled={busy} onChange={(event) => setTactic((current) => ({ ...current, style: event.target.value as typeof current.style }))} value={tactic.style}>
            <option value="ATTACKING">Ofensivo</option>
            <option value="BALANCED">Equilibrado</option>
            <option value="COUNTER_ATTACK">Contra-ataque</option>
            <option value="DEFENSIVE">Defensivo</option>
          </select>
        </label>
        <label>Pressão · {tactic.pressing}
          <input disabled={busy} max={100} min={0} onChange={(event) => setTactic((current) => ({ ...current, pressing: Number(event.target.value) }))} type="range" value={tactic.pressing} />
        </label>
        <label>Ritmo · {tactic.tempo}
          <input disabled={busy} max={100} min={0} onChange={(event) => setTactic((current) => ({ ...current, tempo: Number(event.target.value) }))} type="range" value={tactic.tempo} />
        </label>
        <button disabled={busy} type="submit">Salvar estratégia</button>
      </form>
      {feedback && <p className={styles.editorFeedback} role="status">{feedback}</p>}
    </div>
  );
}
