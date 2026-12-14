import Link from "next/link";

import { formatGameMoney } from "@/features/management/presentation";

import type { CareerContext, readCareerDashboard } from "../dashboard";
import shell from "./career-shell.module.css";
import styles from "./career-dashboard.module.css";
import { QuickRound } from "./quick-round";

type Snapshot = NonNullable<Awaited<ReturnType<typeof readCareerDashboard>>>;

function badgeLetters(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
}

function TeamBadge({ away = false, position, shortName }: {
  away?: boolean;
  position: NonNullable<Snapshot["nextPositions"]>["home"];
  shortName: string;
}) {
  return (
    <div className={styles.teamIdentity}>
      <span className={`${styles.badge} ${away ? styles.awayBadge : ""}`} aria-hidden="true">{badgeLetters(shortName)}</span>
      {position && (
        <span
          aria-label={`${position.rank}ª posição${position.group ? ` no grupo ${position.group}` : ""}`}
          className={styles.teamPosition}
        >
          {position.rank}º{position.group ? ` · Gr. ${position.group}` : ""}
        </span>
      )}
    </div>
  );
}

export function CareerDashboard({ career, dashboard }: { career: CareerContext; dashboard: Snapshot | null }) {
  const root = `/carreiras/${career.id}`;
  const club = career.club;
  const next = dashboard?.next;
  return (
    <>
      <header className={styles.heading}>
        <h1 className={shell.title}>Visão geral</h1>
        {club && <p>{club.name}</p>}
      </header>
      {!club || !dashboard ? <p className={shell.panel}>Esta carreira está sem clube.</p> : (
        <div className={styles.dashboard}>
          <section className={styles.match} aria-labelledby="next-match">
            <div className={styles.matchHeader}>
              <h2 id="next-match">Próximo jogo</h2>
              {next && <p>{next.competition.name} <span aria-hidden="true">·</span> Rodada {next.round}</p>}
            </div>
            {next ? (
              <div className={styles.teams}>
                <div className={styles.team}>
                  <TeamBadge position={dashboard.nextPositions?.home ?? null} shortName={next.homeClub.shortName} />
                  <div className={styles.teamName}><span>Mandante</span><strong>{next.homeClub.name}</strong></div>
                </div>
                <span className={styles.versus} aria-hidden="true">×</span>
                <div className={styles.team}>
                  <TeamBadge away position={dashboard.nextPositions?.away ?? null} shortName={next.awayClub.shortName} />
                  <div className={styles.teamName}><span>Visitante</span><strong>{next.awayClub.name}</strong></div>
                </div>
              </div>
            ) : <p className={styles.emptyMatch}>{career.season.calendarStartRound === null ? "Jogue a primeira rodada para iniciar o calendário." : "Sem partidas agendadas para o clube."}</p>}
            <div className={styles.actions}>
              <Link className={shell.button} href={`${root}/partidas`}>Jogar rodada {career.season.currentRound + 1}</Link>
              <QuickRound gameId={career.id} year={career.season.year} round={career.season.currentRound} />
            </div>
          </section>

          <section className={`${shell.panel} ${styles.summary}`} aria-labelledby="club-standings">
            <div className={styles.cardHeader}><h2 id="club-standings">Classificação</h2><Link href={`${root}/competicoes`}>Ver tabela</Link></div>
            <p className={styles.details}>{dashboard.league}{dashboard.position?.group ? ` · Grupo ${dashboard.position.group}` : ""}</p>
            {dashboard.position ? (
              <dl className={styles.metrics}>
                <div><dt>Posição</dt><dd>{dashboard.position.rank}º</dd></div>
                <div><dt>Pontos</dt><dd>{dashboard.position.points}</dd></div>
                <div><dt>Jogos</dt><dd>{dashboard.position.played}</dd></div>
              </dl>
            ) : <p className={styles.placeholder}>Aguardando a estreia do clube.</p>}
          </section>

          <section className={`${shell.panel} ${styles.news}`} aria-labelledby="club-news">
            <div className={styles.cardHeader}><h2 id="club-news">Notícias do clube</h2></div>
            {dashboard.news.length ? (
              <ul className={styles.feed}>
                {dashboard.news.map((item) => (
                  <li key={item.id}>
                    <p><span>{item.category}</span><strong>{item.detail}</strong></p>
                    <span>{item.year} · Rodada {item.round}</span>
                  </li>
                ))}
              </ul>
            ) : <p className={styles.details}>Os resultados e as movimentações do clube aparecem aqui.</p>}
          </section>

          <section className={`${shell.panel} ${styles.summary}`} aria-labelledby="club-finances">
            <div className={styles.cardHeader}><h2 id="club-finances">Finanças</h2><Link href={`${root}/gestao?aba=financas`}>Ver extrato</Link></div>
            <dl className={styles.balance}>
              <div><dt>{dashboard.openingRecorded ? "Saldo disponível" : "Saldo inicial previsto"}</dt><dd>{formatGameMoney(dashboard.balance)}</dd></div>
              {dashboard.arrears > 0n && <div className={styles.arrears}><dt>Salários em atraso</dt><dd>{formatGameMoney(dashboard.arrears)}</dd></div>}
            </dl>
          </section>
        </div>
      )}
    </>
  );
}
