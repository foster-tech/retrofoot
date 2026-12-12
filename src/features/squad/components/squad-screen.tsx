"use client";

import { type FormEvent, useEffect, useState } from "react";

import { fitsFormation, formations, selectLineup, type Formation, type MatchPlayer } from "@/domain/simulation/lineups";
import type { TacticalInput } from "@/domain/simulation/tactics";
import shell from "@/features/careers/components/career-shell.module.css";

import styles from "./squad-screen.module.css";

const positions = {
  GOALKEEPER: "Goleiro", RIGHT_BACK: "Lateral direito", LEFT_BACK: "Lateral esquerdo",
  CENTER_BACK: "Zagueiro", DEFENSIVE_MIDFIELDER: "Volante", MIDFIELDER: "Meio-campista",
  ATTACKING_MIDFIELDER: "Meia-atacante", WINGER: "Ponta", FORWARD: "Atacante",
};
const stylesOfPlay = { BALANCED: "Equilibrado", ATTACKING: "Ofensivo", DEFENSIVE: "Defensivo", COUNTER_ATTACK: "Contra-ataque" };
const statuses = { AVAILABLE: "Disponível", INJURED: "Lesionado", SUSPENDED: "Suspenso" };

type Player = {
  age: number;
  firstName: string;
  fitness: number;
  id: string;
  lastName: string;
  morale: number;
  overall: number;
  position: MatchPlayer["position"];
  potential: number;
  status: keyof typeof statuses;
};
type Role = "OUT" | "RESERVE" | "STARTER";
type Draft = TacticalInput & { formation: Formation };
type Saved = Draft & { starters: string[]; reserves: string[] };

const initialDraft: Draft = { formation: "4-4-2", style: "BALANCED", pressing: 50, tempo: 50 };

async function roster(root: string, signal?: AbortSignal) {
  const response = await fetch(`${root}/roster`, { signal });
  if (!response.ok) throw new Error();
  return ((await response.json()) as { players: Player[] }).players;
}

export function SquadScreen({ gameId, compact = false, onSaved }: {
  compact?: boolean;
  gameId: string;
  onSaved?: () => void;
}) {
  const root = `/api/careers/${gameId}`;
  const [players, setPlayers] = useState<Player[] | null>(null);
  const [roles, setRoles] = useState<Record<string, Role>>({});
  const [draft, setDraft] = useState<Draft>(initialDraft);
  const [position, setPosition] = useState("");
  const [sort, setSort] = useState("overall");
  const [focus, setFocus] = useState("FITNESS");
  const [reload, setReload] = useState(0);
  const [loadError, setLoadError] = useState(false);
  const [busy, setBusy] = useState<"save" | "train" | "refresh">();
  const [message, setMessage] = useState<{ error?: boolean; text: string }>();
  const [refreshNeeded, setRefreshNeeded] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const [current, response] = await Promise.all([
          roster(root, controller.signal), fetch(`${root}/tactic`, { signal: controller.signal }),
        ]);
        if (!response.ok) throw new Error();
        const { tactic } = await response.json() as { tactic: Saved | null };
        if (controller.signal.aborted) return;
        setPlayers(current);
        if (tactic) {
          setDraft(tactic);
          const available = new Set(current.filter((player) => player.status === "AVAILABLE").map(({ id }) => id));
          const saved = [...tactic.starters.map((id) => [id, "STARTER"] as const), ...tactic.reserves.map((id) => [id, "RESERVE"] as const)];
          setRoles(Object.fromEntries(saved.filter(([id]) => available.has(id))));
          if (saved.some(([id]) => !available.has(id))) setMessage({ text: "Há desfalques na última escalação salva. Revise os titulares e as reservas." });
        }
      } catch {
        if (!controller.signal.aborted) setLoadError(true);
      }
    }
    void load();
    return () => controller.abort();
  }, [root, reload]);

  if (!players) return (
    <section className={shell.panel} aria-label="Elenco">
      {loadError ? <>
        <p role="alert" className={shell.notice}>Não foi possível carregar o elenco e a tática.</p>
        <div><button className={shell.button} type="button" onClick={() => { setLoadError(false); setReload((value) => value + 1); }}>Tentar novamente</button></div>
      </> : <p role="status">Carregando elenco e tática…</p>}
    </section>
  );

  const available = players.filter((player) => player.status === "AVAILABLE");
  const starters = available.filter(({ id }) => roles[id] === "STARTER");
  const reserves = available.filter(({ id }) => roles[id] === "RESERVE");
  const visible = players.filter((player) => !position || player.position === position).sort((a, b) =>
    sort === "name" ? `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`, "pt-BR") : b.overall - a.overall,
  );

  function suggest(current: Player[]) {
    const players = current.map((player): MatchPlayer => ({
      ...player, name: `${player.firstName} ${player.lastName}`, available: player.status === "AVAILABLE",
    }));
    const lineup = selectLineup(players, players, { ...draft, starters: [], reserves: [] });
    setDraft({ ...draft, formation: lineup.formation });
    setRoles(Object.fromEntries([
      ...lineup.starters.map(({ id }) => [id, "STARTER"] as const),
      ...lineup.reserves.map(({ id }) => [id, "RESERVE"] as const),
    ]));
    setMessage({ text: "Escalação sugerida. Revise e salve para confirmar." });
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (starters.length !== 11 || reserves.length > 12 || !fitsFormation(starters.map((player) => player.position), draft.formation)) {
      setMessage({ error: true, text: "Escolha 11 titulares nas posições da formação e até 12 reservas." });
      return;
    }
    setBusy("save");
    try {
      const response = await fetch(`${root}/tactic`, {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ formation: draft.formation, style: draft.style, pressing: draft.pressing, tempo: draft.tempo, starters: starters.map(({ id }) => id), reserves: reserves.map(({ id }) => id) }),
      });
      if (response.status === 409) {
        const feedback = await response.json() as { error?: string };
        setMessage({ error: true, text: feedback.error ?? "Confira as posições e a disponibilidade dos atletas." });
      } else if (!response.ok) throw new Error();
      else {
        setMessage({ text: "Escalação e tática salvas." });
        onSaved?.();
      }
    } catch {
      setMessage({ error: true, text: "Não foi possível salvar. Suas alterações continuam na tela." });
    } finally {
      setBusy(undefined);
    }
  }

  async function updateRoster(train: boolean) {
    if (busy) return;
    setBusy(train ? "train" : "refresh");
    let applied = false;
    try {
      if (train) {
        const response = await fetch(`${root}/training`, {
          method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ focus }),
        });
        if (!response.ok) throw new Error();
        applied = true;
      }
      setPlayers(await roster(root));
      setRefreshNeeded(false);
      setMessage({ text: train ? "Treino aplicado. Atributos atualizados." : "Elenco atualizado." });
    } catch {
      setRefreshNeeded(true);
      setMessage({ error: true, text: applied ? "Treino aplicado. Atualize o elenco para consultar os atributos." : "Não foi possível confirmar a operação. Atualize o elenco para conferir." });
    } finally {
      setBusy(undefined);
    }
  }

  return (
    <div className={styles.screen} aria-busy={Boolean(busy)}>
      <form className={`${shell.panel} ${compact ? styles.compact : ""}`} onSubmit={(event) => void save(event)}>
        <div className={styles.heading}><h2>Escalação</h2><p>{starters.length}/11 titulares · {reserves.length}/12 reservas</p></div>
        <fieldset className={styles.controls} disabled={Boolean(busy)}>
          <legend className={shell.statusText}>Ajustes táticos</legend>
          <label>Formação<select value={draft.formation} onChange={(event) => setDraft({ ...draft, formation: event.target.value as Formation })}>
            {formations.map((value) => <option key={value}>{value}</option>)}
          </select></label>
          <label>Estilo<select value={draft.style} onChange={(event) => setDraft({ ...draft, style: event.target.value as TacticalInput["style"] })}>
            {Object.entries(stylesOfPlay).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select></label>
          <label>Pressão <output>{draft.pressing}</output><input type="range" min="0" max="100" value={draft.pressing} onChange={(event) => setDraft({ ...draft, pressing: event.target.valueAsNumber })} /></label>
          <label>Ritmo <output>{draft.tempo}</output><input type="range" min="0" max="100" value={draft.tempo} onChange={(event) => setDraft({ ...draft, tempo: event.target.valueAsNumber })} /></label>
        </fieldset>

        {message && <p className={message.error ? shell.notice : styles.message} role={message.error ? "alert" : "status"}>{message.text}</p>}
        <div className={styles.controls}>
          <label>Posição<select value={position} onChange={(event) => setPosition(event.target.value)}>
            <option value="">Todas</option>{Object.entries(positions).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select></label>
          <label>Ordenar por<select value={sort} onChange={(event) => setSort(event.target.value)}><option value="overall">Força</option><option value="name">Nome</option></select></label>
          <button className={`${shell.button} ${shell.secondary}`} type="button" disabled={Boolean(busy) || available.length === 0} onClick={() => suggest(players)}>Sugerir escalação</button>
          <button className={shell.button} type="submit" disabled={Boolean(busy) || !players.length}>{busy === "save" ? "Salvando…" : "Salvar escalação"}</button>
        </div>
        {visible.length ? <div className={styles.tableWrap} role="region" aria-label="Tabela do elenco" tabIndex={0}>
          <table>
            <thead><tr><th scope="col">Atleta</th><th scope="col">Posição</th><th scope="col">Força</th><th scope="col">Pot.</th><th scope="col">Condição</th><th scope="col">Moral</th><th scope="col">Situação</th><th scope="col">Função</th></tr></thead>
            <tbody>{visible.map((player) => (
              <tr key={player.id}>
                <th scope="row"><strong>{player.firstName} {player.lastName}</strong><small>{player.age} anos</small></th>
                <td>{positions[player.position]}</td><td>{player.overall}</td><td>{player.potential}</td><td>{player.fitness}</td><td>{player.morale}</td>
                <td data-unavailable={player.status !== "AVAILABLE" || undefined}>{statuses[player.status]}</td>
                <td><select aria-label={`Função de ${player.firstName} ${player.lastName}`} disabled={Boolean(busy) || player.status !== "AVAILABLE"} value={player.status === "AVAILABLE" ? roles[player.id] ?? "OUT" : "OUT"} onChange={(event) => setRoles({ ...roles, [player.id]: event.target.value as Role })}>
                  <option value="OUT">Fora</option><option value="STARTER">Titular</option><option value="RESERVE">Reserva</option>
                </select></td>
              </tr>
            ))}</tbody>
          </table>
        </div> : <p>Não há atletas no filtro selecionado.</p>}
      </form>

      {!compact && <section className={shell.panel} aria-labelledby="training-heading">
        <h2 id="training-heading">Treinamento</h2>
        <div className={styles.controls}>
          <label>Foco do treino<select value={focus} onChange={(event) => setFocus(event.target.value)}>
            <option value="FITNESS">Condição física</option><option value="MORALE">Moral do elenco</option><option value="BALANCED">Equilibrado</option>
          </select></label>
          <button className={`${shell.button} ${shell.secondary}`} disabled={Boolean(busy) || !players.length} type="button" onClick={() => void updateRoster(true)}>{busy === "train" ? "Aplicando…" : "Aplicar treino"}</button>
          {refreshNeeded && <button className={`${shell.button} ${shell.secondary}`} disabled={Boolean(busy)} type="button" onClick={() => void updateRoster(false)}>Atualizar elenco</button>}
        </div>
      </section>}
    </div>
  );
}
