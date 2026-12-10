"use client";

import { useEffect, useMemo, useState } from "react";

import styles from "./squad-screen.module.css";

type Player = {
  birthDate: string;
  firstName: string;
  fitness: number;
  id: string;
  lastName: string;
  morale: number;
  overall: number;
  position: string;
  potential: number;
  status: string;
};

type Role = "OUT" | "RESERVE" | "STARTER";

export function SquadScreen({ gameId }: { gameId: string }) {
  const [players, setPlayers] = useState<Player[]>([]);
  const [roles, setRoles] = useState<Record<string, Role>>({});
  const [position, setPosition] = useState("");
  const [sort, setSort] = useState("overall");
  const [formation, setFormation] = useState("4-4-2");
  const [style, setStyle] = useState("BALANCED");
  const [message, setMessage] = useState("");

  useEffect(() => {
    const query = new URLSearchParams({ sort });
    if (position) query.set("position", position);
    void fetch(`/api/careers/${gameId}/roster?${query}`)
      .then((response) => response.json())
      .then((data: { players?: Player[] }) => setPlayers(data.players ?? []));
  }, [gameId, position, sort]);

  const counts = useMemo(
    () => Object.values(roles).reduce((total, role) => ({
      starters: total.starters + (role === "STARTER" ? 1 : 0),
      reserves: total.reserves + (role === "RESERVE" ? 1 : 0),
    }), { starters: 0, reserves: 0 }),
    [roles],
  );

  async function saveTactic() {
    const response = await fetch(`/api/careers/${gameId}/tactic`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        formation,
        pressing: 50,
        reserves: Object.keys(roles).filter((id) => roles[id] === "RESERVE"),
        starters: Object.keys(roles).filter((id) => roles[id] === "STARTER"),
        style,
        tempo: 50,
      }),
    });
    setMessage(response.ok ? "Tática salva." : "Escalação inválida para a formação.");
  }

  async function train(focus: string) {
    const response = await fetch(`/api/careers/${gameId}/training`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ focus }),
    });
    setMessage(response.ok ? "Treino aplicado." : "Não foi possível treinar.");
    if (response.ok) setSort((value) => `${value}`);
  }

  return (
    <div className={styles.screen}>
      <div className={styles.controls}>
        <select aria-label="Filtrar posição" onChange={(e) => setPosition(e.target.value)} value={position}>
          <option value="">Todas as posições</option>
          {["GOALKEEPER", "RIGHT_BACK", "LEFT_BACK", "CENTER_BACK", "DEFENSIVE_MIDFIELDER", "MIDFIELDER", "ATTACKING_MIDFIELDER", "WINGER", "FORWARD"].map((value) => <option key={value}>{value}</option>)}
        </select>
        <select aria-label="Ordenar elenco" onChange={(e) => setSort(e.target.value)} value={sort}>
          <option value="overall">Força</option><option value="name">Nome</option>
        </select>
        <button onClick={() => void train("FITNESS")} type="button">Treino físico</button>
        <button onClick={() => void train("MORALE")} type="button">Treino moral</button>
      </div>
      <p>{counts.starters}/11 titulares · {counts.reserves} reservas</p>
      {message && <p className={styles.message}>{message}</p>}
      <div className={styles.tableWrap}>
        <table><thead><tr><th>Atleta</th><th>Idade</th><th>Posição</th><th>Força</th><th>Pot.</th><th>Cond.</th><th>Moral</th><th>Status</th><th>Função</th></tr></thead>
          <tbody>{players.map((player) => <tr key={player.id}>
            <td>{player.firstName} {player.lastName}</td>
            <td>{new Date().getUTCFullYear() - new Date(player.birthDate).getUTCFullYear()}</td>
            <td>{player.position}</td><td>{player.overall}</td><td>{player.potential}</td><td>{player.fitness}</td><td>{player.morale}</td><td>{player.status}</td>
            <td><select aria-label={`Função de ${player.firstName}`} disabled={player.status !== "AVAILABLE"} onChange={(e) => setRoles((current) => ({ ...current, [player.id]: e.target.value as Role }))} value={roles[player.id] ?? "OUT"}>
              <option value="OUT">Fora</option><option value="STARTER">Titular</option><option value="RESERVE">Reserva</option>
            </select></td>
          </tr>)}</tbody></table>
      </div>
      <div className={styles.controls}>
        <select aria-label="Formação" onChange={(e) => setFormation(e.target.value)} value={formation}>{["4-4-2", "4-3-3", "3-5-2"].map((value) => <option key={value}>{value}</option>)}</select>
        <select aria-label="Estilo" onChange={(e) => setStyle(e.target.value)} value={style}>{["BALANCED", "ATTACKING", "DEFENSIVE", "COUNTER_ATTACK"].map((value) => <option key={value}>{value}</option>)}</select>
        <button onClick={() => void saveTactic()} type="button">Salvar escalação e tática</button>
      </div>
    </div>
  );
}
