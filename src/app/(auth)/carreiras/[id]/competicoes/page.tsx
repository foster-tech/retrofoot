import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { getCurrentUser } from "@/features/auth/current-user";
import { getCompetitionOverview } from "@/features/competitions/overview";
import { getDatabaseClient } from "@/infrastructure/database/client";

import layout from "../../../auth-layout.module.css";
import styles from "./competitions.module.css";

type Options = { ano?: string; torneio?: string; fase?: string; rodada?: string };
type Props = { params: Promise<{ id: string }>; searchParams: Promise<Options> };

async function Competitions({ params, searchParams }: Props) {
  const [{ id }, options, user] = await Promise.all([params, searchParams, getCurrentUser()]);
  const view = await getCompetitionOverview(getDatabaseClient(), user.id, id, options);
  if (!view) notFound();
  const path = `/carreiras/${id}/competicoes`;
  function href(options: Record<string, string>) {
    return `${path}?${new URLSearchParams(options)}`;
  }

  return (
    <div className={styles.screen}>
      <nav className={styles.links} aria-label="Navegação da carreira">
        <Link href={`/carreiras/${id}/partidas`}>Jogar rodada</Link>
        <Link href="/conta">Voltar às carreiras</Link>
      </nav>
      {view.seasons.length > 1 && (
        <nav className={styles.links} aria-label="Temporadas">
          {view.seasons.map((year) => (
            <Link key={year} href={href({ ano: String(year) })} aria-current={year === view.season?.year ? "page" : undefined}>{year}</Link>
          ))}
        </nav>
      )}
      {view.competition && view.season ? (
        <>
          <nav className={styles.links} aria-label="Competições">
            {view.tournaments.map(({ key, name }) => (
              <Link key={key} href={href({ ano: String(view.season.year), torneio: key })}
                aria-current={key === (view.competition.division ?? "copa") ? "page" : undefined}>{name}</Link>
            ))}
          </nav>
          <h2>{view.competition.name} · {view.season.year}</h2>
          {view.outcome?.champion && <p className={styles.champion}>Campeão · {view.clubs.get(view.outcome.champion)}</p>}
          {view.outcome && view.outcome.promoted.length > 0 && <p>Acesso · {view.outcome.promoted.map((club) => view.clubs.get(club)).join(", ")}</p>}
          {view.outcome && view.outcome.relegated.length > 0 && <p>Rebaixamento · {view.outcome.relegated.map((club) => view.clubs.get(club)).join(", ")}</p>}
          {view.phases.length > 1 && (
            <nav className={styles.links} aria-label="Fases">
              {view.phases.map(({ index, name }) => (
                <Link key={index} href={href({ ano: String(view.season.year), torneio: view.competition.division ?? "copa", fase: String(index) })}
                  aria-current={index === view.phase?.index ? "page" : undefined}>{name}</Link>
              ))}
            </nav>
          )}
          {view.tables.map(({ number, rows }) => (
            <div className={styles.tableWrap} key={number}>
              <table>
                <caption>{view.tables.length > 1 ? `Grupo ${number}` : "Classificação"}</caption>
                <thead><tr><th scope="col">Pos.</th><th scope="col">Clube</th><th scope="col">Pts</th><th scope="col">J</th><th scope="col">V</th><th scope="col">E</th><th scope="col">D</th><th scope="col">SG</th></tr></thead>
                <tbody>
                  {rows.map((row, index) => (
                    <tr key={row.clubId} className={row.clubId === view.managedClubId ? styles.managed : undefined}>
                      <td>{index + 1}</td><th scope="row">{view.clubs.get(row.clubId)}</th><td>{row.points}</td>
                      <td>{row.played}</td><td>{row.wins}</td><td>{row.draws}</td><td>{row.losses}</td><td>{row.goalDifference}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
          <section className={styles.screen} aria-labelledby="fixtures-title">
            <h3 id="fixtures-title">Calendário · {view.phase?.name}</h3>
            <form className={styles.links} method="get">
              <input type="hidden" name="ano" value={view.season.year} />
              <input type="hidden" name="torneio" value={view.competition.division ?? "copa"} />
              <input type="hidden" name="fase" value={view.phase?.index ?? 0} />
              <label>Rodada <select name="rodada" defaultValue={view.round}>{view.rounds.map((round) => <option key={round}>{round}</option>)}</select></label>
              <button type="submit">Ver jogos</button>
            </form>
            <ul className={styles.games}>
              {view.games.map((game) => (
                <li key={game.id}>
                  <span>{game.tieNumber && `Chave ${game.tieNumber} · `}{view.clubs.get(game.homeClubId)} {game.homeScore ?? ""} × {game.awayScore ?? ""} {view.clubs.get(game.awayClubId)}</span>
                  {game.decider && <small>Vencedor · {view.clubs.get(game.decider.winnerClubId)}{game.decider.penalties && ` · Pênaltis ${game.decider.penalties.home} – ${game.decider.penalties.away}`}</small>}
                </li>
              ))}
            </ul>
          </section>
        </>
      ) : <p>Abra a tela de rodada para iniciar o calendário desta carreira.</p>}
    </div>
  );
}

export default function CompetitionsPage(props: Props) {
  return (
    <main className={`${layout.page} ${styles.page}`}>
      <section className={layout.card} aria-labelledby="competitions-title">
        <header className={layout.heading}><h1 id="competitions-title">Competições</h1></header>
        <div className={layout.content}>
          <Suspense fallback={<p>Carregando competições…</p>}><Competitions {...props} /></Suspense>
        </div>
      </section>
    </main>
  );
}
