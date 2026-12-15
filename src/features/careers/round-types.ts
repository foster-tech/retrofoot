import type { MatchEvent, MatchStatistics } from "@/domain/simulation/match";
import type { KnockoutDecision } from "@/domain/competitions/knockout";
import type { LivePause, MatchSide } from "@/domain/simulation/live-match";
import type { Formation, MatchPlayer } from "@/domain/simulation/lineups";
import type { TacticalInput } from "@/domain/simulation/tactics";

type Club = { id: string; name: string };
export type LiveMatchPlayer = MatchPlayer & { stamina: number };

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
  live: {
    minute: number;
    pause: LivePause | null;
    managedFixtureId: string;
    managedSide: MatchSide;
    managedTeam: {
      active: LiveMatchPlayer[];
      reserves: LiveMatchPlayer[];
      formation: Formation;
      tactic: TacticalInput;
      substitutions: number;
      maxSubstitutions: number;
    };
  } | null;
};
