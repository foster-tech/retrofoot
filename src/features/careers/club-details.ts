import { SeasonStatus, type PrismaClient } from "@/generated/prisma/client";

import type { CareerClubDetails } from "./round-types";

export async function readCareerClubDetails(
  database: Pick<PrismaClient, "game">,
  userId: string,
  gameId: string,
  clubId: string,
): Promise<CareerClubDetails | null> {
  const game = await database.game.findFirst({
    where: { id: gameId, userId },
    select: {
      seasons: {
        where: { status: SeasonStatus.ACTIVE },
        orderBy: { sequence: "desc" },
        take: 1,
        select: { year: true },
      },
      clubs: {
        where: { id: clubId },
        take: 1,
        select: {
          id: true,
          name: true,
          shortName: true,
          currentDivision: true,
          stadiumCapacity: true,
          reputation: true,
          players: {
            where: { departureYear: null },
            orderBy: [{ overall: "desc" }, { firstName: "asc" }, { lastName: "asc" }],
            select: {
              id: true,
              firstName: true,
              lastName: true,
              birthDate: true,
              position: true,
              shirtNumber: true,
              overall: true,
              potential: true,
              fitness: true,
              morale: true,
              status: true,
            },
          },
        },
      },
    },
  });
  const club = game?.clubs[0];
  if (!game || !club) return null;
  const year = game.seasons[0]?.year ?? 2027;
  return {
    club: {
      id: club.id,
      name: club.name,
      shortName: club.shortName,
      currentDivision: club.currentDivision,
      stadiumCapacity: club.stadiumCapacity,
      reputation: club.reputation,
    },
    players: club.players.map((player) => ({
      id: player.id,
      name: `${player.firstName} ${player.lastName}`,
      age: year - player.birthDate.getUTCFullYear(),
      position: player.position,
      shirtNumber: player.shirtNumber,
      overall: player.overall,
      potential: player.potential,
      fitness: player.fitness,
      morale: player.morale,
      status: player.status,
    })),
  };
}
