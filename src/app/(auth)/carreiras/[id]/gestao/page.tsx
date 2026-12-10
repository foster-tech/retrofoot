import { randomUUID } from "node:crypto";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { playerValue } from "@/domain/management/rules";
import { getCurrentUser } from "@/features/auth/current-user";
import { readManagement } from "@/features/management/overview";
import { formatGameMoney as money, managementMessages, moneyInputValue as inputMoney } from "@/features/management/presentation";
import { getDatabaseClient } from "@/infrastructure/database/client";

import shell from "@/features/careers/components/career-shell.module.css";
import { manageClub } from "./actions";
import { ManagementSubmit, TransferForm } from "./forms";
import styles from "./management.module.css";

const tabs = { financas: "Finanças", mercado: "Mercado", contratos: "Contratos", treinador: "Treinador" };
const kinds = { OPENING: "Saldo inicial", GATE: "Bilheteria", PRIZE: "Premiação", PAYROLL: "Salários", TRANSFER_IN: "Venda", TRANSFER_OUT: "Compra" };
const moves = { STARTED: "Primeiro clube", HIRED: "Proposta aceita", DISMISSED: "Novo clube após demissão" };

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ aba?: string; pagina?: string; resultado?: string }> };
type View = NonNullable<Awaited<ReturnType<typeof readManagement>>>;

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
    </>
  );
}

function Market({ view }: { view: View }) {
  const available = view.roster.filter(({ status }) => status === "AVAILABLE");
  const props = { gameId: view.club.gameId, clubId: view.club.id, year: view.season.year };
  const offerOptions = (players: View["roster"], selectClub?: (playerId: string) => string | undefined) => players.map((player) => ({
    id: player.id, name: `${player.firstName} ${player.lastName}`, club: selectClub?.(player.id),
    value: inputMoney(playerValue(player.overall)), salary: inputMoney(player.salaryCents > 0n ? player.salaryCents : 750_000n), reference: money(playerValue(player.overall)),
  }));
  const buyRequest = randomUUID();
  const sellRequest = randomUUID();
  return (
    <div className={styles.screen}>
      <p>{view.marketOpen ? "Janela aberta" : "Janela fechada"} · Rodadas 1 a 4 e 25 a 28</p>
      {view.marketOpen && <div className={styles.marketGrid}>
        {view.players.length > 0 && <TransferForm key={buyRequest} {...props} requestKey={buyRequest} kind="buy"
          players={offerOptions(view.players, (id) => view.players.find((player) => player.id === id)?.club.name)} />}
        {available.length > 0 && view.partners.length > 0 && <TransferForm key={sellRequest} {...props} requestKey={sellRequest}
          kind="sell" players={offerOptions(available)} partners={view.partners} />}
      </div>}
      {view.marketOpen && view.players.length === 0 && <p>O mercado lista jogadores de outros clubes assim que seus elencos são iniciados.</p>}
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
        <details className={styles.contract} key={player.id}>
          <summary><strong>{player.firstName} {player.lastName}</strong><span>Até {player.contractEndsYear} · {money(player.salaryCents)}/mês</span></summary>
          <form action={manageClub} className={styles.form}>
            <ManagementFields view={view} intent="renew" />
            <input name="playerId" type="hidden" value={player.id} />
            <ContractTerms salary={player.salaryCents} years={Math.min(5, Math.max(2, 2 + player.contractEndsYear - view.season.year))} />
            <ManagementSubmit>Renovar contrato</ManagementSubmit>
          </form>
        </details>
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
  const notice = Object.entries(managementMessages).find(([key]) => key === query.resultado)?.[1];

  return (
    <div className={styles.screen}>
      <nav className={styles.links} aria-label="Gestão do clube">
        {Object.entries(tabs).map(([key, label]) => <Link key={key} href={`${root}?aba=${key}`} aria-current={tab === key ? "page" : undefined}>{label}</Link>)}
      </nav>
      <section className={`${shell.panel} ${styles.balance}`} aria-label="Saldo do clube">
        <h2>{view.club.name}</h2><p>Saldo do clube <strong>{money(view.balance)}</strong></p>
      </section>
      {notice && <p role={query.resultado === "saved" ? "status" : "alert"} className={query.resultado === "saved" ? undefined : shell.notice}>{notice}</p>}
      {tab === "mercado" && <Market view={view} />}
      {tab === "contratos" && <Contracts view={view} />}
      {tab === "financas" && (
        <>
          <p>Salários em atraso · {money(view.club.wageArrearsCents)}</p>
          <div className={styles.tableWrap} role="region" aria-label="Extrato do clube" tabIndex={0}>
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
              {offer.acceptedAt ? <span>Aceita</span> : <ManagementSubmit disabled={view.matchday > 4 || view.offers.some((entry) => entry.acceptedAt)}>Aceitar e assumir clube</ManagementSubmit>}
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
    <>
      <h1 className={shell.title}>Gestão do clube</h1>
      <Suspense fallback={<p className={shell.loading} role="status">Carregando gestão do clube…</p>}><Management {...props} /></Suspense>
    </>
  );
}
