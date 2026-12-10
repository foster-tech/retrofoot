import "server-only";

import { notFound } from "next/navigation";
import { cache } from "react";

import { getCurrentUser } from "@/features/auth/current-user";
import { getDatabaseClient } from "@/infrastructure/database/client";

import { readCareerContext } from "./dashboard";

export const getCurrentCareer = cache(async (id: string) => {
  const user = await getCurrentUser();
  const career = await readCareerContext(getDatabaseClient(), user.id, id);
  if (!career) notFound();
  return career;
});
