import { seededRandom } from "../simulation/random";

type Score = { home: number; away: number };
export type KnockoutDecision = {
  winnerClubId: string;
  aggregate: Score;
  extraTime?: Score;
  penalties?: Score;
};

export function decideKnockout(
  homeClubId: string,
  awayClubId: string,
  score: Score,
  hasExtraTime: boolean,
  seed: string,
): KnockoutDecision {
  const random = seededRandom(`${seed}:knockout`);
  const aggregate = { ...score };
  const decision: Omit<KnockoutDecision, "winnerClubId"> = { aggregate };
  if (aggregate.home === aggregate.away && hasExtraTime) {
    const extraTime = { home: 0, away: 0 };
    for (let shot = 0; shot < 4; shot += 1) {
      extraTime.home += Number(random() < 0.11);
      extraTime.away += Number(random() < 0.10);
    }
    decision.extraTime = extraTime;
    aggregate.home += extraTime.home;
    aggregate.away += extraTime.away;
  }
  if (aggregate.home !== aggregate.away) {
    return { ...decision, winnerClubId: aggregate.home > aggregate.away ? homeClubId : awayClubId };
  }

  const penalties = { home: 0, away: 0 };
  for (let kick = 0; kick < 15; kick += 1) {
    penalties.home += Number(random() < 0.76);
    penalties.away += Number(random() < 0.76);
    if (kick >= 4 && penalties.home !== penalties.away) break;
  }
  if (penalties.home === penalties.away) penalties[random() < 0.5 ? "home" : "away"] += 1;
  return { ...decision, penalties, winnerClubId: penalties.home > penalties.away ? homeClubId : awayClubId };
}
