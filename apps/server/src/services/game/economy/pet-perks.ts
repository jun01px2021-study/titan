// What the worn pet of a player gives right now (#1608), asked wherever a
// reward it raises is given: XP (./index.ts), credits (../core/play-credits.ts),
// contract progress, the play timer (./pet-luck.ts) and presents
// (./pet-present.ts). `cash` is done by the game itself.
//
// Never while AFK: ./pet-playtime.ts notes when a player last played with a
// pet and takes the note away once they are AFK. No fresh note, no perk. The
// game sends playtime about every 15 seconds. The note names the pet, so one
// put on just before a reward gives nothing until it was played with.
import { petHunger } from "@hype/contracts/pets/care";
import type { PetPerk } from "@hype/contracts/pets/genes";
import { petLevel, petPerks } from "@hype/contracts/pets/perks";
import {
	GamePlayerStateModel,
	InventoryItemModel,
	ProfileModel,
} from "@hype/db";
import { randomInt } from "@hype/db/lib/fair";

import { PET_ROW_FIELDS, type PetRow } from "../../inventory/pets/views";
import { activePet, livePets } from "../../inventory/pets/worn";
import type { EventCtx } from "../core/registry";
import type { ObjectId } from "../core/types";

/** How long one report of active play counts. */
export const PET_ACTIVE_MS = 60_000;

/** Tenths of a percent in the whole. */
const WHOLE = 1000;

/** The pet `userId` wears, or null. */
export async function wornPet(
	ctx: Pick<EventCtx, "session">,
	userId: ObjectId
): Promise<PetRow | null> {
	const id = await activePet(userId, ctx.session);
	return id
		? await InventoryItemModel.findOne(
				livePets({ _id: id, userId }),
				PET_ROW_FIELDS,
				{ session: ctx.session }
			).lean<PetRow>()
		: null;
}

/** A perk of this pet at its level and hunger, in tenths of a percent. */
export const perkOf = (
	pet: Pick<PetRow["pet"], "food" | "genes" | "xp">,
	perk: PetPerk
): number =>
	petPerks(pet.genes, petLevel(pet.xp), petHunger(pet.food))[perk] ?? 0;

async function steamIdOf(
	ctx: EventCtx,
	userId: ObjectId
): Promise<string | null> {
	if (ctx.steamId && String(ctx.userId) === String(userId)) {
		return ctx.steamId;
	}
	const profile = await ProfileModel.findOne(
		{ userId },
		{ steamId: 1 },
		{ session: ctx.session }
	).lean<{ steamId?: string }>();
	return profile?.steamId ?? null;
}

/** The pet this player played with, not AFK, when the event happened. */
async function playedWith(
	ctx: EventCtx,
	userId: ObjectId
): Promise<string | null> {
	const steamId = await steamIdOf(ctx, userId);
	if (!steamId) {
		return null;
	}
	const state = await GamePlayerStateModel.findOne(
		{ steamId },
		{ "accrual.petActiveAt": 1, "accrual.petActiveId": 1 },
		{ session: ctx.session }
	).lean<{ accrual?: { petActiveAt?: number; petActiveId?: string } }>();
	const { petActiveAt: at, petActiveId = null } = state?.accrual ?? {};
	return at !== undefined &&
		Math.abs(ctx.occurredAt.getTime() - at) <= PET_ACTIVE_MS
		? petActiveId
		: null;
}

/**
 * What the worn pet of `userId` adds to one kind of reward, in tenths of a
 * percent. 0 without a pet, while AFK, and for what is claimed on the website.
 */
export async function petTenths(
	ctx: EventCtx,
	userId: ObjectId | null,
	perk: PetPerk
): Promise<number> {
	if (!userId || ctx.origin === "site") {
		return 0;
	}
	const petId = await playedWith(ctx, userId);
	const row = petId ? await wornPet(ctx, userId) : null;
	return row && String(row._id) === petId ? perkOf(row.pet, perk) : 0;
}

/**
 * The extra of a small whole number: its share, and for the part that is less
 * than one, that chance of one more. So 1 with 5 % gives 1 more in 1 of 20.
 */
export function petExtra(n: number, tenths: number, roll = randomInt): number {
	if (!(n > 0 && tenths > 0)) {
		return 0;
	}
	const share = n * tenths;
	const part = share % WHOLE;
	const more = part > 0 && roll(0, WHOLE) < part ? 1 : 0;
	return Math.floor(share / WHOLE) + more;
}
