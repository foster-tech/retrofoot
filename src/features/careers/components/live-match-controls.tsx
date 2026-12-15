"use client";

import { useState, type FormEvent } from "react";

import {
  fitsLiveFormation,
  formations,
  type Formation,
  type MatchPlayer,
} from "@/domain/simulation/lineups";
import type { LiveMatchPlayer, RoundView } from "@/features/careers/round-types";

import styles from "./round-screen.module.css";

type LiveRound = NonNullable<RoundView["live"]>;

export type LiveUiAction =
  | { action: "SUBSTITUTE"; expectedMinute: number; inPlayerId: string; outPlayerId?: string }
  | {
    action: "TACTIC";
    expectedMinute: number;
    formation: Formation;
    tactic: LiveRound["managedTeam"]["tactic"];
  }
  | { action: "PENALTY"; expectedMinute: number; playerId: string };

type SubmitAction = (action: LiveUiAction) => Promise<boolean>;

const positions = {
  GOALKEEPER: "Goleiro", RIGHT_BACK: "Lateral direito", LEFT_BACK: "Lateral esquerdo",
  CENTER_BACK: "Zagueiro", DEFENSIVE_MIDFIELDER: "Volante", MIDFIELDER: "Meio-campista",
  ATTACKING_MIDFIELDER: "Meia-atacante", WINGER: "Ponta", FORWARD: "Atacante",
} satisfies Record<MatchPlayer["position"], string>;

function staminaLevel(stamina: number) {
  if (stamina < 45) return "critical";
  if (stamina < 70) return "warning";
  return "good";
}

function PlayerPicker({ disabled, legend, name, onSelect, players, readOnly = false, selectedId }: {
  disabled: boolean;
  legend: string;
  name: string;
  onSelect?: (id: string) => void;
  players: LiveMatchPlayer[];
  readOnly?: boolean;
  selectedId: string;
}) {
  return (
    <fieldset className={styles.playerPicker} disabled={disabled}>
      <legend>{legend}</legend>
      <ul className={styles.playerList}>
        {players.map((player) => (
          <li key={player.id}>
            <label className={styles.playerOption} data-selected={player.id === selectedId || undefined}>
              <input
                checked={player.id === selectedId}
                disabled={readOnly}
                name={name}
                onChange={() => onSelect?.(player.id)}
                type="radio"
                value={player.id}
              />
              <span>
                <strong>{player.name}</strong>
                <small>{positions[player.position]} · força {player.overall}</small>
                <small className={styles.playerStamina} data-level={staminaLevel(player.stamina)}>
                  Fôlego {player.stamina}%
                </small>
              </span>
            </label>
          </li>
        ))}
      </ul>
    </fieldset>
  );
}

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
            <option key={player.id} value={player.id}>
              {player.name} · {positions[player.position]} · força {player.overall} · fôlego {player.stamina}%
            </option>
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
  const [outPlayerId, setOutPlayerId] = useState("");
  const [inPlayerId, setInPlayerId] = useState("");
  const [tactic, setTactic] = useState(live.managedTeam.tactic);
  const [formation, setFormation] = useState(live.managedTeam.formation);
  const [feedback, setFeedback] = useState("");
  const selectedOutPlayerId = injury && live.managedTeam.active.some((player) => player.id === live.pause?.playerId)
    ? live.pause?.playerId ?? ""
    : live.managedTeam.active.some((player) => player.id === outPlayerId) ? outPlayerId : "";
  const selectedInPlayerId = live.managedTeam.reserves.some((player) => player.id === inPlayerId)
    ? inPlayerId : "";
  const canSubstitute = live.managedTeam.substitutions < live.managedTeam.maxSubstitutions &&
    live.managedTeam.reserves.length > 0;
  const formationFits = fitsLiveFormation(
    live.managedTeam.active.map((player) => player.position),
    formation,
  );

  async function substitute(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedback("");
    const saved = await onAction({
      action: "SUBSTITUTE", expectedMinute: live.minute, inPlayerId: selectedInPlayerId,
      ...(!injury && selectedOutPlayerId ? { outPlayerId: selectedOutPlayerId } : {}),
    });
    if (saved) {
      setOutPlayerId("");
      setInPlayerId("");
      setFeedback("Substituição confirmada. A partida continua pausada.");
    }
  }

  async function saveTactic(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedback("");
    const saved = await onAction({ action: "TACTIC", expectedMinute: live.minute, formation, tactic });
    if (saved) setFeedback("Formação e estratégia atualizadas para os próximos lances.");
  }

  return (
    <div className={styles.liveEditor}>
      <p className={styles.editorSummary}>
        {live.managedTeam.substitutions} de {live.managedTeam.maxSubstitutions} substituições usadas
      </p>
      {injury && <p className={styles.injuryWarning}>{live.pause?.playerName} precisa ser substituído antes de continuar.</p>}
      <form className={`${styles.editorForm} ${styles.substitutionForm}`} onSubmit={substitute}>
        <h3>Substituição</h3>
        <div className={styles.substitutionLists}>
          <PlayerPicker
            disabled={busy || !canSubstitute}
            legend={injury ? "Jogadores em campo · lesionado selecionado" : "Jogadores em campo · escolha quem sai"}
            name="outPlayerId"
            onSelect={setOutPlayerId}
            players={live.managedTeam.active}
            readOnly={injury}
            selectedId={selectedOutPlayerId}
          />
          <PlayerPicker
            disabled={busy || !canSubstitute}
            legend="Banco de reservas · escolha quem entra"
            name="inPlayerId"
            onSelect={setInPlayerId}
            players={live.managedTeam.reserves}
            selectedId={selectedInPlayerId}
          />
        </div>
        <button disabled={busy || !canSubstitute || !selectedInPlayerId || (!injury && !selectedOutPlayerId)} type="submit">
          {busy ? "Salvando…" : "Confirmar substituição"}
        </button>
        {!canSubstitute && <p className={styles.status}>Não há substituições disponíveis.</p>}
      </form>

      <form className={styles.editorForm} onSubmit={saveTactic}>
        <h3>Estratégia</h3>
        <label>Formação
          <select
            disabled={busy}
            onChange={(event) => setFormation(event.target.value as Formation)}
            value={formation}
          >
            {formations.map((value) => <option key={value}>{value}</option>)}
          </select>
        </label>
        {!formationFits && (
          <p className={styles.formationWarning} role="alert">
            A distribuição atual não cabe nessa formação. Faça as substituições necessárias antes de salvar.
          </p>
        )}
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
        <button disabled={busy || !formationFits} type="submit">Salvar estratégia</button>
      </form>
      {feedback && <p className={styles.editorFeedback} role="status">{feedback}</p>}
    </div>
  );
}
