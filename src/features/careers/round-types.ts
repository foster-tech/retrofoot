import type { MatchEvent, MatchStatistics } from "@/domain/simulation/match";
import type { KnockoutDecision } from "@/domain/competitions/knockout";

type Club = { id: string; name: string };

export type PlayedMatch = {
  id: string;
  competition: string;
  homeClub: Club;
  awayClub: Club;
  attendance: number | null;
  gateRevenueCents: string | null;
  events: MatchEvent[];
  statistics: MatchStatistics;
  decider: KnockoutDecision | null;
};

export type RoundView = {
  managedClubId: string | null;
  resultingRound: number;
  seasonYear: number;
  activeYear: number;
  activeRound: number;
  matches: PlayedMatch[];
};
