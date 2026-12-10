import type { MatchEvent, MatchStatistics } from "@/domain/simulation/match";

type Club = { id: string; name: string };

export type PlayedMatch = {
  id: string;
  competition: string;
  homeClub: Club;
  awayClub: Club;
  events: MatchEvent[];
  statistics: MatchStatistics;
};

export type RoundView = {
  managedClubId: string | null;
  resultingRound: number;
  matches: PlayedMatch[];
};
