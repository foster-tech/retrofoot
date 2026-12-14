"use client";

import { useActionState, useId, useState } from "react";
import { useFormStatus } from "react-dom";

import shell from "@/features/careers/components/career-shell.module.css";
import { filterMarketPlayers, marketPositionOptions } from "@/features/management/market-filter";
import { managementMessages } from "@/features/management/presentation";

import { negotiateTransfer } from "./actions";
import styles from "./management.module.css";

type PlayerOption = {
  id: string; name: string; club?: string; value: string; salary: string; reference: string;
  age: number; overall: number; position: string; potential: number;
};

export function TransferForm({ gameId, clubId, year, kind, requestKey, players, partners = [] }: {
  gameId: string; clubId: string; year: number; kind: "buy" | "sell"; requestKey: string;
  players: PlayerOption[]; partners?: { id: string; name: string; currentDivision: string }[];
}) {
  const referenceId = useId();
  const [result, action, pending] = useActionState(negotiateTransfer, "");
  const [playerId, setPlayerId] = useState(players[0]?.id);
  const [position, setPosition] = useState("");
  const [fee, setFee] = useState(players[0]?.value ?? "");
  const [salary, setSalary] = useState(players[0]?.salary ?? "");
  const [years, setYears] = useState("3");
  const [partnerId, setPartnerId] = useState(partners[0]?.id);
  const buy = kind === "buy";
  const visiblePlayers = buy ? filterMarketPlayers(players, position) : players;
  const selectedPlayerId = visiblePlayers.some(({ id }) => id === playerId) ? playerId : visiblePlayers[0]?.id;
  const player = visiblePlayers.find(({ id }) => id === selectedPlayerId);
  if (!player) return null;

  function changePlayer(id: string) {
    const next = players.find((entry) => entry.id === id);
    if (!next) return;
    setPlayerId(id);
    setFee(next.value);
    setSalary(next.salary);
  }

  function changePosition(nextPosition: string) {
    setPosition(nextPosition);
    const filtered = filterMarketPlayers(players, nextPosition);
    const next = filtered.find(({ id }) => id === playerId) ?? filtered[0];
    if (next && next.id !== playerId) changePlayer(next.id);
  }

  return (
    <form action={action} className={styles.form} aria-busy={pending}>
      <h3>{buy ? "Propor compra" : "Propor venda"}</h3>
      <input name="gameId" type="hidden" value={gameId} />
      <input name="clubId" type="hidden" value={clubId} />
      <input name="year" type="hidden" value={year} />
      <input name="intent" type="hidden" value={kind} />
      <input name="requestKey" type="hidden" value={requestKey} />
      <fieldset disabled={pending} className={styles.fields}>
        <legend className={shell.statusText}>Dados da proposta</legend>
        {buy && <label>Filtrar por posição<select value={position} onChange={(event) => changePosition(event.target.value)}>
          <option value="">Todas as posições</option>
          {marketPositionOptions(players).map((option) => <option key={option} value={option}>{option}</option>)}
        </select></label>}
        <label>Jogador<select name="playerId" value={selectedPlayerId} onChange={(event) => changePlayer(event.target.value)}>
          {visiblePlayers.map((option) => <option key={option.id} value={option.id}>{option.name}{option.club ? ` · ${option.club}` : ""}</option>)}
        </select></label>
        {!buy && <label>Clube comprador<select name="partnerId" value={partnerId} onChange={(event) => setPartnerId(event.target.value)}>
          {partners.map((club) => <option key={club.id} value={club.id}>{club.name} · Série {club.currentDivision}</option>)}
        </select></label>}
        <dl className={styles.playerFacts} aria-label={`Informações de ${player.name}`}>
          <div><dt>Posição</dt><dd>{player.position}</dd></div>
          <div><dt>Força</dt><dd>{player.overall}</dd></div>
          <div><dt>Potencial</dt><dd>{player.potential}</dd></div>
          <div><dt>Idade</dt><dd>{player.age} anos</dd></div>
        </dl>
        <p id={referenceId} className={styles.reference}>Valor de referência · {player.reference}</p>
        <label>{buy ? "Oferta ao clube (R$)" : "Preço pedido (R$)"}<input name="fee" type="number" min="0" step="0.01" value={fee} onChange={(event) => setFee(event.target.value)} required aria-describedby={referenceId} /></label>
        <label>Salário mensal (R$)<input name="salary" type="number" min="0.01" step="0.01" value={salary} onChange={(event) => setSalary(event.target.value)} required /></label>
        <label>Temporadas de contrato<input name="years" type="number" min="1" max="5" value={years} onChange={(event) => setYears(event.target.value)} required /></label>
        <button className={shell.button} type="submit">{pending ? "Enviando…" : buy ? "Enviar proposta de compra" : "Enviar proposta de venda"}</button>
      </fieldset>
      {result && <p className={shell.notice} role="alert">{managementMessages[result] ?? "Não foi possível enviar. Revise a proposta e tente novamente."}</p>}
    </form>
  );
}

export function ManagementSubmit({ children, disabled }: { children: string; disabled?: boolean }) {
  const { pending } = useFormStatus();
  return <button className={shell.button} disabled={pending || disabled} type="submit">{pending ? "Salvando…" : children}</button>;
}
