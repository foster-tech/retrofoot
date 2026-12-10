import type { CatalogClub, DivisionCode } from "./types";

export const CATALOG_YEAR = 2027;
export const CATALOG_VERSION = "retrofoot-fictional-2027.1";

const stateCodes = [
  "AC",
  "AL",
  "AP",
  "AM",
  "BA",
  "CE",
  "DF",
  "ES",
  "GO",
  "MA",
  "MT",
  "MS",
  "MG",
  "PA",
  "PB",
  "PR",
  "PE",
  "PI",
  "RJ",
  "RN",
  "RS",
  "RO",
  "RR",
  "SC",
  "SP",
  "SE",
  "TO",
] as const;

const fictionalLocalities = [
  "Auroramar",
  "Bela Fronteira",
  "Campo Solar",
  "Colina Verde",
  "Costa Dourada",
  "Estrela do Norte",
  "Fortaleza do Vale",
  "Horizonte Azul",
  "Jardim Imperial",
  "Lagoa Rubra",
  "Monte Celeste",
  "Nova Alvorada",
  "Pedra Branca",
  "Pinhal Dourado",
  "Pontal Verde",
  "Porto da Lua",
  "Riacho Real",
  "Rio do Cedro",
  "Santa Aurora",
  "Serra Clara",
  "Sol Nascente",
  "Vale das Flores",
  "Vila Horizonte",
  "Bosque Alto",
  "Campina Celeste",
  "Ilha Serena",
  "Morro Dourado",
  "Praia Nova",
  "Quatro Ventos",
  "Recanto Azul",
  "Vereda Real",
] as const;

const clubStyles = [
  { prefix: "Atlético", code: "ATL" },
  { prefix: "União", code: "UNI" },
  { prefix: "Esporte", code: "ESP" },
  { prefix: "Grêmio", code: "GRE" },
] as const;

const divisionCounts: Readonly<Record<DivisionCode, number>> = {
  A: 20,
  B: 20,
  C: 20,
  D: 64,
};

function slugify(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

function getDivision(index: number): { division: DivisionCode; ranking: number } {
  let offset = index;

  for (const division of ["A", "B", "C", "D"] as const) {
    const count = divisionCounts[division];

    if (offset < count) {
      return { division, ranking: offset + 1 };
    }

    offset -= count;
  }

  throw new RangeError(`Club index ${index} is outside the 2027 catalog.`);
}

const combinations = fictionalLocalities.flatMap((locality, localityIndex) =>
  clubStyles.map((style) => ({
    locality,
    localityIndex,
    style,
  })),
);

export const season2027Catalog: readonly CatalogClub[] = combinations.map(
  (_, index) => {
    const combination = combinations[(index * 37) % combinations.length];
    const { division, ranking } = getDivision(index);
    const name = `${combination.style.prefix} ${combination.locality}`;

    return {
      id: `fictional-club-${String(index + 1).padStart(3, "0")}`,
      slug: slugify(name),
      name,
      shortName: `${combination.locality} ${combination.style.code}`,
      stateCode: stateCodes[combination.localityIndex % stateCodes.length],
      year: CATALOG_YEAR,
      division,
      ranking,
      source: "RETROFOOT_FICTIONAL",
      catalogVersion: CATALOG_VERSION,
    };
  },
);
