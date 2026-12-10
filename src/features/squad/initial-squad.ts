import { PlayerPosition } from "@/generated/prisma/client";

const templates = [
  ["Caio", "Mendes", PlayerPosition.GOALKEEPER], ["Ivo", "Ramos", PlayerPosition.GOALKEEPER],
  ["Luan", "Pires", PlayerPosition.RIGHT_BACK], ["Noah", "Freitas", PlayerPosition.LEFT_BACK],
  ["Breno", "Duarte", PlayerPosition.CENTER_BACK], ["Enzo", "Lima", PlayerPosition.CENTER_BACK],
  ["Rael", "Moura", PlayerPosition.CENTER_BACK], ["Yuri", "Nunes", PlayerPosition.RIGHT_BACK],
  ["Davi", "Rocha", PlayerPosition.DEFENSIVE_MIDFIELDER], ["Theo", "Sales", PlayerPosition.MIDFIELDER],
  ["Ravi", "Costa", PlayerPosition.MIDFIELDER], ["Levi", "Barros", PlayerPosition.ATTACKING_MIDFIELDER],
  ["Otto", "Viana", PlayerPosition.WINGER], ["Nilo", "Azevedo", PlayerPosition.MIDFIELDER],
  ["Gael", "Torres", PlayerPosition.FORWARD], ["Ian", "Farias", PlayerPosition.FORWARD],
  ["Ari", "Teles", PlayerPosition.WINGER], ["Ciro", "Braga", PlayerPosition.FORWARD],
] as const;

export function buildInitialSquad(gameId: string, clubId: string) {
  return templates.map(([firstName, lastName, position], index) => ({
    birthDate: new Date(Date.UTC(1998 + (index % 8), index % 12, (index % 25) + 1)),
    clubId,
    contractEndsYear: 2028 + (index % 3),
    firstName,
    fitness: 90 + (index % 11),
    gameId,
    lastName,
    morale: 48 + (index % 20),
    overall: 52 + (index % 16),
    position,
    potential: 62 + (index % 18),
    salaryCents: BigInt(1_500_000 + index * 125_000),
    shirtNumber: index + 1,
  }));
}
