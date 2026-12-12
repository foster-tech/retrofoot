"use server";

import { redirect } from "next/navigation";

import { getCurrentUser } from "@/features/auth/current-user";
import { consumeGameWrite } from "@/features/careers/write-quota";
import { acceptCoachOffer } from "@/features/management/coach";
import { ManagementError } from "@/features/management/context";
import { proposeTransfer, renewContract } from "@/features/management/market";
import { expandStadium } from "@/features/management/stadium";
import { getDatabaseClient } from "@/infrastructure/database/client";

function cents(value: string) {
  if (!/^\d{1,10}(?:[.,]\d{1,2})?$/.test(value)) throw new ManagementError("invalid");
  const [whole, fraction = ""] = value.replace(",", ".").split(".");
  return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
}

async function applyManagement(form: FormData) {
  const user = await getCurrentUser();
  const field = (key: string) => String(form.get(key) ?? "");
  const id = field("gameId");
  if (!/^[a-z0-9-]{1,120}$/i.test(id)) redirect("/conta");
  const intent = field("intent");
  const tab = intent === "offer" ? "treinador" : intent === "renew" ? "contratos" : intent === "stadium" ? "estadio" : "mercado";
  const database = getDatabaseClient();
  if (!await consumeGameWrite(database, user.id)) return { id, tab, result: "limit" };
  let result = "saved";
  try {
    if (intent === "offer") await acceptCoachOffer(database, user.id, id, field("offerId"));
    else if (intent === "stadium") {
      const expectedCapacity = Number(field("expectedCapacity"));
      const expectedYear = Number(field("year"));
      if (!Number.isSafeInteger(expectedCapacity) || expectedCapacity < 1_000 || !Number.isSafeInteger(expectedYear)) throw new ManagementError("invalid");
      await expandStadium(database, user.id, id, {
        expectedCapacity, expectedClubId: field("clubId"), expectedYear,
      });
    }
    else {
      const terms = {
        salaryCents: cents(field("salary")), years: Number(field("years")),
        expectedClubId: field("clubId"), expectedYear: Number(field("year")),
      };
      if (!terms.expectedClubId || !Number.isSafeInteger(terms.expectedYear) || terms.expectedYear < 2000) throw new ManagementError("invalid");
      if (intent === "renew") await renewContract(database, user.id, id, field("playerId"), terms);
      else if (intent === "buy" || intent === "sell") {
        const deal = await proposeTransfer(database, user.id, id, {
          ...terms, kind: intent, requestKey: field("requestKey"), playerId: field("playerId"),
          partnerId: field("partnerId"), feeCents: cents(field("fee")),
        });
        if (!deal.accepted) result = "declined";
      } else throw new ManagementError("invalid");
    }
  } catch (error) {
    if (!(error instanceof ManagementError)) throw error;
    result = error.code;
  }
  return { id, tab, result };
}

export async function manageClub(form: FormData) {
  const { id, tab, result } = await applyManagement(form);
  redirect(`/carreiras/${id}/gestao?aba=${tab}&resultado=${result}`);
}

export async function negotiateTransfer(_previous: string, form: FormData) {
  const intent = form.get("intent");
  if (intent !== "buy" && intent !== "sell") return "invalid";
  const { id, tab, result } = await applyManagement(form);
  if (result === "saved" || result === "declined") redirect(`/carreiras/${id}/gestao?aba=${tab}&resultado=${result}`);
  return result;
}
