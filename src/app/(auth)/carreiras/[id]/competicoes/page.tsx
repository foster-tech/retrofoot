import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { getCurrentUser } from "@/features/auth/current-user";
import { individualAwardPrizeCents } from "@/features/competitions/individual-awards";
import { getCompetitionOverview } from "@/features/competitions/overview";
import { formatGameMoney as money } from "@/features/management/presentation";
import { getDatabaseClient } from "@/infrastructure/database/client";

import shell from "@/features/careers/components/career-shell.module.css";
import styles from "./competitions.module.css";

type Options = { ano?: string; torneio?: string; fase?: string; rodada?: string; grupo?: string; aba?: string };
type Props = { params: Promise<{ id: string }>; searchParams: Promise<Options> };
const decimal = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

async function Competitions({ params, searchParams }: Props) {
  const [{ id }, options, user] = await Promise.all([params, searchParams, getCurrentUser()]);
  const view = await getCompetitionOverview(getDatabaseClient(), user.id, id, options);
  if (!view) notFound();
  const path = `/carreiras/${id}/competicoes`;
  function href(options: Record<string, string>) {
    return `${path}?${new URLSearchParams(options)}`;
  }
  const tables = view.tables ?? [];
  const table = tables.find(({ number }) => String(number) === options.grupo) ??
    tables.find(({ rows }) => rows.some(({ clubId }) => clubId === view.managedClubId)) ?? tables[0];
  const section = options.aba === "premiacoes" ? "premiacoes" : "visao-geral";

  return (
    <div className={styles.screen}>
      {view.competition && view.season ? (
        <>
          <form className={`${shell.panel} ${styles.filters}`} method="get" aria-label="Filtrar competições">
            <label>Temporada<select name="ano" defaultValue={view.season.year}>{view.seasons.map((year) => <option key={year}>{year}</option>)}</select></label>
            <label>Competição<select name="torneio" defaultValue={view.competition.division ?? "copa"}>
              {view.tournaments.map(({ key, name }) => <option key={key} value={key}>{name}</option>)}
            </select></label>
            <button className={shell.button} type="submit">Aplicar filtros</button>
          </form>
          <h2>{view.competition.name} · {view.season.year}</h2>
          {view.outcome?.champion && <p className={styles.champion}>Campeão · {view.clubs.get(view.outcome.champion)}</p>}
          {view.outcome && view.outcome.promoted.length > 0 && <p>Acesso · {view.outcome.promoted.map((club) => view.clubs.get(club)).join(", ")}</p>}
          {view.outcome && view.outcome.relegated.length > 0 && <p>Rebaixamento · {view.outcome.relegated.map((club) => view.clubs.get(club)).join(", ")}</p>}
          <nav className={styles.links} aria-label="Seções da competição">
            <Link href={href({ ano: String(view.season.year), torneio: view.competition.division ?? "copa" })}
              aria-current={section === "visao-geral" ? "page" : undefined}>Visão geral</Link>
            <Link href={href({ ano: String(view.season.year), torneio: view.competition.division ?? "copa", aba: "premiacoes" })}
              aria-current={section === "premiacoes" ? "page" : undefined}>Premiações</Link>
          </nav>
          {section === "premiacoes" ? (
            <section className={styles.awards} aria-labelledby="awards-title">
              <header>
                <h3 id="awards-title">Destaques individuais</h3>
                <p>{view.outcome?.champion ? "Premiações registradas no encerramento da competição." : "Os líderes recebem a premiação quando a competição terminar."}</p>
                <p>Prêmio ao clube de cada vencedor · <strong>{money(individualAwardPrizeCents)}</strong></p>
              </header>
              <div className={styles.awardGrid}>
                <section className={shell.panel} aria-labelledby="scorers-title">
                  <h4 id="scorers-title">Artilharia</h4>
                  {view.awards && view.awards.scorers.length > 0 ? <div className={styles.tableWrap} role="region" tabIndex={0} aria-label="Ranking de artilheiros">
                    <table>
                      <caption>Gols na competição</caption>
                      <thead><tr><th scope="col">Pos.</th><th scope="col">Jogador</th><th scope="col">Clube</th><th scope="col">Gols</th></tr></thead>
                      <tbody>{view.awards.scorers.map((player, index) => <tr key={player.playerId} className={player.clubId === view.managedClubId ? styles.managed : undefined}>
                        <td>{index + 1}</td><th scope="row">{player.playerName}</th><td>{view.clubs.get(player.clubId)}</td><td>{player.goals}</td>
                      </tr>)}</tbody>
                    </table>
                  </div> : <p>A artilharia aparecerá após os primeiros gols.</p>}
                </section>
                <section className={shell.panel} aria-labelledby="goalkeepers-title">
                  <h4 id="goalkeepers-title">Goleiros menos vazados</h4>
                  {view.awards && view.awards.goalkeepers.length > 0 ? <div className={styles.tableWrap} role="region" tabIndex={0} aria-label="Ranking de goleiros menos vazados">
                    <table>
                      <caption>Menor média de gols sofridos</caption>
                      <thead><tr><th scope="col">Pos.</th><th scope="col">Goleiro</th><th scope="col">Clube</th><th scope="col">J</th><th scope="col">GS</th><th scope="col">Média</th></tr></thead>
                      <tbody>{view.awards.goalkeepers.map((player, index) => <tr key={player.playerId} className={player.clubId === view.managedClubId ? styles.managed : undefined}>
                        <td>{index + 1}</td><th scope="row">{player.playerName}</th><td>{view.clubs.get(player.clubId)}</td>
                        <td>{player.appearances}</td><td>{player.goalsAgainst}</td><td>{decimal.format(player.goalsAgainst / player.appearances)}</td>
                      </tr>)}</tbody>
                    </table>
                  </div> : <p>O ranking aparecerá após as primeiras partidas.</p>}
                </section>
              </div>
              {view.awards && <p className={styles.rule}>Elegibilidade dos goleiros: pelo menos {view.awards.minimumGoalkeeperAppearances} {view.awards.minimumGoalkeeperAppearances === 1 ? "jogo" : "jogos"}, metade da maior campanha atual. Empates usam nome e identificador como desempate determinístico.</p>}
            </section>
          ) : <>
          {view.phases.length > 1 && (
            <nav className={styles.links} aria-label="Fases">
              {view.phases.map(({ index, name }) => (
                <Link key={index} href={href({ ano: String(view.season.year), torneio: view.competition.division ?? "copa", fase: String(index) })}
                  aria-current={index === view.phase?.index ? "page" : undefined}>{name}</Link>
              ))}
            </nav>
          )}
          {table && <section className={shell.panel} aria-label="Classificação">
            {view.tables.length > 1 && <nav className={styles.links} aria-label="Grupos da competição">
              {view.tables.map(({ number }) => <Link key={number} href={href({
                ano: String(view.season.year), torneio: view.competition.division ?? "copa", fase: String(view.phase?.index ?? 0), grupo: String(number),
              })} aria-current={number === table.number ? "page" : undefined}>Grupo {number}</Link>)}
            </nav>}
            <div className={styles.tableWrap} role="region" tabIndex={0} aria-label="Tabela da competição">
              <table>
                <caption>{view.tables.length > 1 ? `Classificação · Grupo ${table.number}` : "Classificação"}</caption>
                <thead><tr><th scope="col">Pos.</th><th scope="col">Clube</th><th scope="col">Pts</th><th scope="col">J</th><th scope="col">V</th><th scope="col">E</th><th scope="col">D</th><th scope="col">SG</th></tr></thead>
                <tbody>
                  {table.rows.map((row, index) => (
                    <tr key={row.clubId} className={row.clubId === view.managedClubId ? styles.managed : undefined}>
                      <td>{index + 1}</td><th scope="row">{view.clubs.get(row.clubId)}</th><td>{row.points}</td>
                      <td>{row.played}</td><td>{row.wins}</td><td>{row.draws}</td><td>{row.losses}</td><td>{row.goalDifference}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>}
          {view.bracket.length ? (
            <section className={shell.panel} aria-labelledby="bracket-title">
              <h3 id="bracket-title">Chaves · {view.phase?.name}</h3>
              <ul className={styles.bracket}>
                {view.bracket.map((tie) => (
                  <li key={tie.number}>
                    <h4>Chave {tie.number}</h4>
                    {tie.legs.map((fixture, index) => <div className={styles.leg} key={fixture.id}>
                      <p>{tie.legs.length === 1 ? "Jogo único" : index === 0 ? "Ida" : "Volta"} · Rodada {fixture.round}</p>
                      <div><span>{view.clubs.get(fixture.homeClubId)}</span><strong>{fixture.homeScore ?? "–"}</strong></div>
                      <div><span>{view.clubs.get(fixture.awayClubId)}</span><strong>{fixture.awayScore ?? "–"}</strong></div>
                    </div>)}
                    {tie.decider && <p className={styles.winner}>
                      Vencedor · {view.clubs.get(tie.decider.winnerClubId)}
                      {tie.decider.penalties && <small>Pênaltis {tie.decider.penalties.home} × {tie.decider.penalties.away}</small>}
                    </p>}
                  </li>
                ))}
              </ul>
            </section>
          ) : <section className={shell.panel} aria-labelledby="fixtures-title">
            <h3 id="fixtures-title">Calendário · {view.phase?.name}</h3>
            <form className={styles.filters} method="get">
              <input type="hidden" name="ano" value={view.season.year} />
              <input type="hidden" name="torneio" value={view.competition.division ?? "copa"} />
              <input type="hidden" name="fase" value={view.phase?.index ?? 0} />
              {table && view.tables.length > 1 && <input type="hidden" name="grupo" value={table.number} />}
              <label>Rodada<select name="rodada" defaultValue={view.round}>{view.rounds.map((round) => <option key={round}>{round}</option>)}</select></label>
              <button className={`${shell.button} ${shell.secondary}`} type="submit">Ver jogos</button>
            </form>
            <ul className={styles.games}>
              {view.games.filter((game) => !table || game.groupNumber === table.number).map((game) => (
                <li key={game.id}>
                  <span>{game.tieNumber && `Chave ${game.tieNumber} · `}{view.clubs.get(game.homeClubId)} {game.homeScore ?? ""} × {game.awayScore ?? ""} {view.clubs.get(game.awayClubId)}</span>
                  {game.decider && <small>Vencedor · {view.clubs.get(game.decider.winnerClubId)}{game.decider.penalties && ` · Pênaltis ${game.decider.penalties.home} – ${game.decider.penalties.away}`}</small>}
                </li>
              ))}
            </ul>
          </section>}
          </>}
        </>
      ) : <p>Abra a tela de rodada para iniciar o calendário desta carreira.</p>}
    </div>
  );
}

export default function CompetitionsPage(props: Props) {
  return (
    <>
      <h1 className={shell.title}>Competições</h1>
      <Suspense fallback={<p className={shell.loading} role="status">Carregando competições…</p>}><Competitions {...props} /></Suspense>
    </>
  );
}
