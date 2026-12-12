import { rulesForCatalog } from "../../src/domain/catalog";
import { seasonDates } from "../../src/domain/competitions/calendar";
import { advanceCareerRound } from "../../src/features/careers/service";
import { createDatabaseClient } from "../../src/infrastructure/database/client";

const url = process.env.E2E_DATABASE_URL;
const [gameId, userId] = process.argv.slice(2);
if (!url || !gameId || !userId) throw new Error("O cenário precisa de um banco e uma carreira de teste.");
const database = createDatabaseClient(url);

async function prepare() {
  const season = await database.season.findFirstOrThrow({
    where: { gameId, game: { userId }, status: "ACTIVE" },
    include: { game: { select: { catalogVersion: true } } },
  });
  if (season.calendarStartRound === null) throw new Error("A carreira de teste precisa de um calendário ativo.");
  const { finalRound } = seasonDates(rulesForCatalog(season.game.catalogVersion), season.calendarStartRound);
  for (let round = season.currentRound + 1; round < finalRound; round += 1) {
    await advanceCareerRound(database, userId, gameId, `e2e-season-${round}`, round - 1, season.year);
  }
}

void prepare().catch(() => {
  console.error("Não foi possível preparar a temporada de homologação.");
  process.exitCode = 1;
}).finally(() => database.$disconnect());
