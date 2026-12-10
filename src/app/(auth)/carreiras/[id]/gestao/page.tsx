import { randomUUID } from "node:crypto";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { playerValue } from "@/domain/management/rules";
import { getCurrentUser } from "@/features/auth/current-user";
import { readManagement } from "@/features/management/overview";
import { getDatabaseClient } from "@/infrastructure/database/client";

import layout from "../../../auth-layout.module.css";
import { manageClub } from "./actions";
import styles from "./management.module.css";

const tabs = { financas: "Finanças", mercado: "Mercado", contratos: "Contratos", treinador: "Treinador" };
const messages: Record<string, string> = {
  saved: "Alteração salva.", declined: "Proposta recusada pelo clube ou pelo atleta.",
  unavailable: "Clube, atleta ou proposta indisponível.", window: "A janela de transferências está fechada.",
  budget: "Saldo insuficiente para a proposta e a folha da próxima rodada.",
  squad: "A negociação deixaria um elenco fora dos limites de inscrição.",
  invalid: "Confira valor, salário e prazo. Uma renovação deve estender o contrato.",
  stale: "A carreira avançou ou a proposta expirou. Confira a tela atualizada.",
};
const kinds = { OPENING: "Saldo inicial", GATE: "Bilheteria", PRIZE: "Premiação", PAYROLL: "Salários", TRANSFER_IN: "Venda", TRANSFER_OUT: "Compra" };
const moves = { STARTED: "Primeiro clube", HIRED: "Proposta aceita", DISMISSED: "Novo clube após demissão" };
const pt = new Intl.NumberFormat("pt-BR");

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ aba?: string; pagina?: string; resultado?: string }> };
type View = NonNullable<Awaited<ReturnType<typeof readManagement>>>;

function money(cents: bigint) {
  const amount = cents < 0n ? -cents : cents;
  return `${cents < 0n ? "−" : ""}R$ ${pt.format(amount / 100n)},${String(amount % 100n).padStart(2, "0")}`;
}

function inputMoney(cents: bigint) {
  return `${cents / 100n}.${String(cents % 100n).padStart(2, "0")}`;
}

function ContractTerms({ salary, years }: { salary: bigint; years: number }) {
  return (
    <>
      <label>Salário mensal (R$)<input name="salary" type="number" min="0.01" step="0.01" defaultValue={inputMoney(salary > 0n ? salary : 750_000n)} required /></label>
      <label>Temporadas de contrato<input name="years" type="number" min="1" max="5" defaultValue={years} required /></label>
    </>
  );
}

function ManagementFields({ view, intent }: { view: View; intent: string }) {
  return (
    <>
      <input name="gameId" type="hidden" value={view.club.gameId} />
      <input name="clubId" type="hidden" value={view.club.id} />
      <input name="year" type="hidden" value={view.season.year} />
      <input name="intent" type="hidden" value={intent} />
      {(intent === "buy" || intent === "sell") && <input name="requestKey" type="hidden" value={randomUUID()} />}
    </>
  );
}

function Market({ view }: { view: View }) {
  const available = view.roster.filter(({ status }) => status === "AVAILABLE");
  const first = view.players[0];
  const sale = available[0];
  return (
    <div className={styles.screen}>
      <p>{view.marketOpen ? "Janela aberta" : "Janela fechada"} · Rodadas 1 a 4 e 25 a 28</p>
      {view.marketOpen && first && (
        <form action={manageClub} className={styles.form}>
          <h3>Propor compra</h3>
          <ManagementFields view={view} intent="buy" />
          <label>Jogador e valor de referência<select name="playerId">
            {view.players.map((player) => <option value={player.id} key={player.id}>{player.firstName} {player.lastName} · {player.club.name} · {money(playerValue(player.overall))} · Salário {money(player.salaryCents)}</option>)}
          </select></label>
          <label>Oferta ao clube (R$)<input name="fee" type="number" min="0" step="0.01" defaultValue={inputMoney(playerValue(first.overall))} required /></label>
          <ContractTerms salary={first.salaryCents} years={3} />
          <button type="submit">Enviar proposta de compra</button>
        </form>
      )}
      {view.marketOpen && sale && view.partners.length > 0 && (
        <form action={manageClub} className={styles.form}>
          <h3>Propor venda</h3>
          <ManagementFields view={view} intent="sell" />
          <label>Jogador e valor de referência<select name="playerId">
            {available.map((player) => <option value={player.id} key={player.id}>{player.firstName} {player.lastName} · {money(playerValue(player.overall))} · Salário {money(player.salaryCents)}</option>)}
          </select></label>
          <label>Clube interessado<select name="partnerId">
            {view.partners.map((club) => <option value={club.id} key={club.id}>{club.name} · Série {club.currentDivision}</option>)}
          </select></label>
          <label>Preço pedido (R$)<input name="fee" type="number" min="0" step="0.01" defaultValue={inputMoney(playerValue(sale.overall))} required /></label>
          <ContractTerms salary={sale.salaryCents} years={3} />
          <button type="submit">Enviar proposta de venda</button>
        </form>
      )}
      {view.marketOpen && !first && <p>O mercado lista jogadores de outros clubes assim que seus elencos são iniciados.</p>}
      {view.deals.length > 0 && <ul className={styles.list} aria-label="Propostas registradas">
        {view.deals.map((deal) => <li key={deal.id}>{deal.player.firstName} {deal.player.lastName} · {deal.seller.name} → {deal.buyer.name} · {money(deal.feeCents)} · {deal.accepted ? "Aceita" : "Recusada"}</li>)}
      </ul>}
    </div>
  );
}

function Contracts({ view }: { view: View }) {
  return (
    <div className={styles.screen}>
      {view.roster.map((player) => (
        <form action={manageClub} className={styles.form} key={player.id}>
          <strong>{player.firstName} {player.lastName} · Contrato até {player.contractEndsYear}</strong>
          <ManagementFields view={view} intent="renew" />
          <input name="playerId" type="hidden" value={player.id} />
          <ContractTerms salary={player.salaryCents} years={Math.min(5, Math.max(2, 2 + player.contractEndsYear - view.season.year))} />
          <button type="submit">Renovar contrato</button>
        </form>
      ))}
    </div>
  );
}

async function Management({ params, searchParams }: Props) {
  const [{ id }, query, user] = await Promise.all([params, searchParams, getCurrentUser()]);
  const tab = Object.keys(tabs).find((entry) => entry === query.aba) ?? "financas";
  const page = /^\d{1,4}$/.test(query.pagina ?? "") ? Number(query.pagina) : 0;
  const view = await readManagement(getDatabaseClient(), user.id, id, page);
  if (!view) notFound();
  const root = `/carreiras/${id}/gestao`;
  const notice = Object.entries(messages).find(([key]) => key === query.resultado)?.[1];

  return (
    <div className={styles.screen}>
      <nav className={styles.links} aria-label="Carreira">
        <Link href="/conta">Carreiras</Link><Link href={`/carreiras/${id}/partidas`}>Jogar rodada</Link>
      </nav>
      <h2>{view.club.name} · {view.season.year}</h2>
      <p>Saldo do clube · {money(view.balance)}</p>
      {notice && <p role="status">{notice}</p>}
      <nav className={styles.links} aria-label="Gestão do clube">
        {Object.entries(tabs).map(([key, label]) => <Link key={key} href={`${root}?aba=${key}`} aria-current={tab === key ? "page" : undefined}>{label}</Link>)}
      </nav>
      {tab === "mercado" && <Market view={view} />}
      {tab === "contratos" && <Contracts view={view} />}
      {tab === "financas" && (
        <>
          <p>Salários em atraso · {money(view.club.wageArrearsCents)}</p>
          <div className={styles.tableWrap}>
            <table>
              <caption>Extrato</caption>
              <thead><tr><th scope="col">Ano e rodada</th><th scope="col">Lançamento</th><th scope="col">Movimentação</th><th scope="col">Salários devidos</th></tr></thead>
              <tbody>{view.ledger.map((entry) => <tr key={entry.id}>
                <td>{entry.year} · {entry.round}</td><th scope="row">{kinds[entry.kind]}</th><td>{money(entry.amountCents)}</td>
                <td>{entry.obligationCents === null ? "—" : money(entry.obligationCents)}</td>
              </tr>)}</tbody>
            </table>
          </div>
          {view.ledger.length === 0 && <p>O saldo inicial será lançado na próxima rodada ou negociação.</p>}
          <nav className={styles.links} aria-label="Páginas do extrato">
            {page > 0 && <Link href={`${root}?aba=financas&pagina=${page - 1}`}>Anterior</Link>}
            {view.hasMore && <Link href={`${root}?aba=financas&pagina=${page + 1}`}>Lançamentos anteriores</Link>}
          </nav>
        </>
      )}
      {tab === "treinador" && (
        <>
          <p>Reputação · {view.coachReputation}/100</p>
          <h3>Propostas de clubes</h3>
          {view.offers.length === 0 && <p>Nenhuma proposta nesta temporada.</p>}
          {view.offers.map((offer) => (
            <form action={manageClub} className={styles.form} key={offer.id}>
              <ManagementFields view={view} intent="offer" />
              <input name="offerId" type="hidden" value={offer.id} />
              <strong>{offer.club.name} · Série {offer.club.currentDivision}</strong>
              <span>Reputação exigida · {offer.requiredReputation}</span>
              {offer.acceptedAt ? <span>Aceita</span> : <button disabled={view.matchday > 4 || view.offers.some((entry) => entry.acceptedAt)} type="submit">Aceitar e assumir clube</button>}
            </form>
          ))}
          {view.history.length > 0 && <>
            <h3>Histórico</h3>
            <ul className={styles.list}>{view.history.map((move) => <li key={move.id}>{move.year} · {move.club.name} · {moves[move.kind]}</li>)}</ul>
          </>}
        </>
      )}
    </div>
  );
}

export default function ManagementPage(props: Props) {
  return (
    <main className={`${layout.page} ${styles.page}`}>
      <section className={layout.card} aria-labelledby="management-title">
        <header className={layout.heading}><h1 id="management-title">Gestão do clube</h1></header>
        <div className={layout.content}>
          <Suspense fallback={<p>Carregando gestão do clube…</p>}><Management {...props} /></Suspense>
        </div>
      </section>
    </main>
  );
}
