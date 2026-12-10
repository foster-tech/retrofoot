import { PlayerPosition } from "@/generated/prisma/client";
import { seededRandom } from "@/domain/simulation/random";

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

export function buildInitialSquad(gameId: string, clubId: string, year = 2027) {
  return templates.map(([firstName, lastName, position], index) => ({
    birthDate: new Date(Date.UTC(year - 29 + (index % 8), index % 12, (index % 25) + 1)),
    clubId,
    contractEndsYear: year + 1 + (index % 3),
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

export function buildRivalSquad(gameId: string, clubId: string, year: number) {
  const random = seededRandom(`${clubId}:${year}`);
  const players = buildInitialSquad(gameId, clubId, year);
  const offset = 1 + Math.floor(random() * (players.length - 1));
  const strength = Math.floor(random() * 13) - 6;
  return players.map((player, index) => ({
    ...player,
    lastName: players[(index + offset) % players.length].lastName,
    overall: player.overall + strength + Math.floor(random() * 7) - 3,
  }));
}
