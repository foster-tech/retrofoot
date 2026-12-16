import type { MatchEvent } from "@/domain/simulation/match";
import type { PlayedMatch } from "@/features/careers/round-types";

export function scoreAt(match: PlayedMatch, minute: number, side: MatchEvent["side"]) {
  return match.events.filter((event) => event.minute <= minute && event.type === "GOAL" && event.side === side).length;
}

export function latestEventAt(match: PlayedMatch, minute: number) {
  for (let index = match.events.length - 1; index >= 0; index -= 1) {
    if (match.events[index].minute <= minute) return match.events[index];
  }
  return undefined;
}

export function possessionPercentages(statistics: PlayedMatch["statistics"]) {
  const home = statistics.home.possession;
  const away = statistics.away.possession;
  if (home === undefined && away === undefined) return null;
  const total = (home ?? 0) + (away ?? 0);
  if (total <= 0) return { home: 50, away: 50 };
  const homePercentage = Math.round(((home ?? 0) / total) * 100);
  return { home: homePercentage, away: 100 - homePercentage };
}

export function matchesForManagedCompetition(matches: PlayedMatch[], managedClubId: string | null) {
  const managed = matches.find(({ homeClub, awayClub }) =>
    homeClub.id === managedClubId || awayClub.id === managedClubId,
  );
  const competition = managed?.competition ?? matches[0]?.competition;
  return competition ? matches.filter((match) => match.competition === competition) : [];
}

export type PlaybackPause = { key: string; message: string; halftime: boolean };

export function pauseAtMinute(match: PlayedMatch, managedClubId: string | null, minute: number): PlaybackPause | null {
  if (minute === 45) {
    return { key: "HALFTIME:45", message: "Intervalo. Faça ajustes se quiser ou continue para o segundo tempo.", halftime: true };
  }
  const managedSide = match.homeClub.id === managedClubId ? "home" : match.awayClub.id === managedClubId ? "away" : null;
  const event = match.events.find((entry) => entry.minute === minute && (
    entry.type === "PENALTY" || entry.type === "RED_CARD" || (entry.type === "INJURY" && entry.side === managedSide)
  ));
  if (!event) return null;
  const club = event.side === "home" ? match.homeClub.name : match.awayClub.name;
  if (event.type === "PENALTY") {
    return { key: `PENALTY:${minute}:${event.playerId}`, message: `Pênalti para ${club}.`, halftime: false };
  }
  if (event.type === "RED_CARD") {
    return { key: `RED_CARD:${minute}:${event.playerId}`, message: `${event.playerName} foi expulso.`, halftime: false };
  }
  return { key: `INJURY:${minute}:${event.playerId}`, message: `${event.playerName} se lesionou no seu time.`, halftime: false };
}
