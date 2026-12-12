import { seasonRules2027 } from "./rules-2027";
import { CATALOG_VERSION, season2027Catalog } from "./season-2027";
import type { SeasonRules } from "./types";

export const compactCatalogVersion = "retrofoot-fictional-2027.2";
export const compactSeasonRules: SeasonRules = {
  ...seasonRules2027,
  version: "retrofoot-2027.2",
  leagues: {
    ...seasonRules2027.leagues,
    D: {
      ...seasonRules2027.leagues.D,
      participants: 20,
      phases: seasonRules2027.leagues.A.phases,
    },
  },
};

export const compactSeasonCatalog = season2027Catalog.filter(({ ranking }) => ranking <= 20)
  .map((club) => ({ ...club, catalogVersion: compactCatalogVersion }));

export function rulesForCatalog(catalogVersion: string) {
  return catalogVersion === CATALOG_VERSION ? seasonRules2027 : compactSeasonRules;
}

export function newCareerCatalogVersion() {
  return process.env.RETROFOOT_CATALOG_VERSION?.trim() || compactCatalogVersion;
}

export function isReferenceCatalog(catalogVersion: string) {
  return catalogVersion.startsWith("retrofoot-real-");
}
