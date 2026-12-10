export const DIVISIONS = ["A", "B", "C", "D"] as const;

export type DivisionCode = (typeof DIVISIONS)[number];

export type CatalogSource = "RETROFOOT_FICTIONAL";

export interface CatalogClub {
  readonly id: string;
  readonly slug: string;
  readonly name: string;
  readonly shortName: string;
  readonly stateCode: string;
  readonly year: number;
  readonly division: DivisionCode;
  readonly ranking: number;
  readonly source: CatalogSource;
  readonly catalogVersion: string;
}

export interface LeaguePhaseRules {
  readonly id: string;
  readonly format:
    | "DOUBLE_ROUND_ROBIN"
    | "SINGLE_ROUND_ROBIN"
    | "GROUPS"
    | "KNOCKOUT";
  readonly participants: number;
  readonly groups?: number;
  readonly clubsPerGroup?: number;
  readonly legs: 1 | 2;
  readonly qualify?: number;
}

export interface LeagueRules {
  readonly division: DivisionCode;
  readonly participants: number;
  readonly pointsForWin: number;
  readonly pointsForDraw: number;
  readonly promotionSlots: number;
  readonly relegationSlots: number;
  readonly phases: readonly LeaguePhaseRules[];
  readonly tiebreakers: readonly string[];
}

export interface CupRules {
  readonly participants: number;
  readonly phases: number;
  readonly format: "SEEDED_KNOCKOUT";
  readonly legsByPhase: readonly (1 | 2)[];
  readonly extraTimeFromPhase: number;
  readonly qualificationSlots: Readonly<Record<DivisionCode, number>>;
}

export interface SeasonRules {
  readonly year: number;
  readonly version: string;
  readonly official: false;
  readonly leagues: Readonly<Record<DivisionCode, LeagueRules>>;
  readonly cup: CupRules;
}
