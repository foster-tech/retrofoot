import { evolvePlayer } from "@/domain/management/rules";
import { positionGroup } from "@/domain/simulation/lineups";
import type { Game, Prisma, Season } from "@/generated/prisma/client";
import { participatingClubIds } from "@/features/management/context";

import { buildRivalSquad } from "./initial-squad";

async function insertSquads(database: Prisma.TransactionClient, players: Prisma.PlayerCreateManyInput[]) {
  const size = 1_000;
  for (let offset = 0; offset < players.length; offset += size) {
    await database.player.createMany({ data: players.slice(offset, offset + size) });
  }
}

export async function prepareWorldSquads(database: Prisma.TransactionClient, season: Season) {
  const missing = await database.gameClub.findMany({
    where: { gameId: season.gameId, players: { none: {} } }, select: { id: true },
  });
  await insertSquads(database, missing.flatMap(({ id }) => buildRivalSquad(season.gameId, id, season.year)));
}

export async function renewSeasonSquads(database: Prisma.TransactionClient, game: Game, next: Season) {
  const clubs = await participatingClubIds(database, game.id, next.id);
  const players = await database.player.findMany({
    where: { gameId: game.id, clubId: { in: clubs }, departureYear: null },
    select: { id: true, clubId: true, birthDate: true, contractEndsYear: true, position: true, overall: true, potential: true, morale: true },
  });
  const available = new Map<string, { GK: number; DEF: number; MID: number; ATT: number }>();
  const changes = players.map((player) => {
    const age = next.year - player.birthDate.getUTCFullYear();
    const retirementAge = player.position === "GOALKEEPER" ? 38 : 36;
    const expires = player.contractEndsYear < next.year;
    const reason = age >= retirementAge ? "RETIRED" : expires && player.clubId === game.managedClubId ? "CONTRACT_ENDED" : null;
    if (!reason) {
      const counts = available.get(player.clubId) ?? { GK: 0, DEF: 0, MID: 0, ATT: 0 };
      counts[positionGroup[player.position]] += 1;
      available.set(player.clubId, counts);
    }
    return {
      id: player.id, reason, overall: reason ? player.overall : evolvePlayer(player.overall, player.potential, age, player.morale),
      contract: expires && !reason ? next.year + 1 : player.contractEndsYear,
    };
  });
  if (changes.length) {
    await database.$executeRaw`
      UPDATE players AS p SET overall = d.overall, contract_ends_year = d.contract,
        departure_year = CASE WHEN d.reason IS NOT NULL THEN ${next.year}::integer ELSE NULL END,
        departure_reason = d.reason::"DepartureReason", updated_at = CURRENT_TIMESTAMP
      FROM jsonb_to_recordset(${JSON.stringify(changes)}::jsonb) AS d(id text, reason text, overall int, contract int)
      WHERE p.game_id = ${game.id} AND p.id = d.id
    `;
  }
  const target = { GK: 2, DEF: 6, MID: 5, ATT: 5 };
  await insertSquads(database, clubs.flatMap((clubId) => {
    const counts = available.get(clubId) ?? { GK: 0, DEF: 0, MID: 0, ATT: 0 };
    return buildRivalSquad(game.id, clubId, next.year).flatMap((player, index) => {
      const group = positionGroup[player.position];
      if (counts[group] >= target[group]) return [];
      counts[group] += 1;
      return [{
        ...player, birthDate: new Date(Date.UTC(next.year - 17 - (index % 4), index % 12, index + 1)),
        contractEndsYear: next.year + 2, overall: 42 + (index % 13), potential: 64 + (index % 17),
        salaryCents: 750_000n, shirtNumber: null,
      }];
    });
  }));
}
