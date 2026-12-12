import type { DivisionCode } from "../catalog/types";

export const startingBudgets: Record<DivisionCode, bigint> = {
  A: 4_000_000_000n, B: 3_000_000_000n, C: 2_000_000_000n, D: 1_500_000_000n,
};

export const reputationForDivision: Record<DivisionCode, number> = { A: 75, B: 58, C: 42, D: 25 };
export const minimumSquad = 16;
export const maximumSquad = 26;
export const initialStadiumCapacity: Record<DivisionCode, number> = { A: 40_000, B: 28_000, C: 18_000, D: 10_000 };
export const stadiumExpansionSeats = 5_000;
export const maximumStadiumCapacity = 80_000;
export const ticketPriceCents = 3_000n;

export function nextMatchday(currentRound: number, calendarStartRound: number | null) {
  return Math.max(1, currentRound + 2 - (calendarStartRound ?? 1));
}

export function marketIsOpen(matchday: number) {
  return (matchday >= 1 && matchday <= 4) || (matchday >= 25 && matchday <= 28);
}

export function playerValue(overall: number) {
  return BigInt(overall * overall) * 20_000n;
}

export function nextStadiumExpansion(capacity: number) {
  if (!Number.isSafeInteger(capacity) || capacity < 1_000 || capacity >= maximumStadiumCapacity) return null;
  const nextCapacity = Math.min(maximumStadiumCapacity, capacity + stadiumExpansionSeats);
  const addedSeats = nextCapacity - capacity;
  const costPerSeatCents = 100_000n + BigInt(Math.floor(capacity / 10_000)) * 10_000n;
  return { addedSeats, costCents: BigInt(addedSeats) * costPerSeatCents, nextCapacity };
}

export function matchdayGate(capacity: number, homeReputation: number, awayReputation: number) {
  const safeCapacity = Math.max(0, Math.trunc(capacity));
  const occupancyPercent = Math.min(95, Math.max(50, 55 + Math.trunc(homeReputation / 4) + Math.trunc(awayReputation / 10)));
  const attendance = Math.trunc(safeCapacity * occupancyPercent / 100);
  return { attendance, revenueCents: BigInt(attendance) * ticketPriceCents };
}

export function payWages(balance: bigint, payroll: bigint, arrears: bigint) {
  const due = payroll + arrears;
  const paid = balance >= due ? due : balance;
  return { due, paid, arrears: due - paid };
}

export function evolvePlayer(overall: number, potential: number, age: number, morale: number) {
  const change = age < 25 && overall < potential ? (morale >= 65 ? 3 : 2) : age >= 31 ? -2 : 0;
  const updated = change > 0 ? Math.min(potential, overall + change) : overall + change;
  return Math.max(0, Math.min(100, updated));
}

export function seasonReputation(reputation: number, position: number, teams: number, promoted: boolean, relegated: boolean) {
  const change = (position === 1 ? 14 : position <= teams / 2 ? 5 : -2) + (promoted ? 10 : 0) - (relegated ? 12 : 0);
  return Math.min(100, Math.max(0, reputation + change));
}
