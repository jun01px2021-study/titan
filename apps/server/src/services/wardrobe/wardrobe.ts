// The Wardrobe: avatar cosmetics bought with credits. The catalogue is code
// (`@hype/contracts/wardrobe-catalog`, the single source of ids and prices);
// this service owns what a player has unlocked and the item they pinned as
// their goal.
//
// An unlock runs in one transaction: the credit debit (`$gte`-guarded wallet
// op, the same one the shop uses, ledger ref = the unlock id) and the
// `wardrobe_unlocks` row, unique on (userId, itemId). An owned item is never
// charged again; a retry with the request's Idempotency-Key replays the
// stored unlock instead of failing. The unlock then becomes an inventory item
// (#933, ../inventory/site-unlocks.ts): from then on, holding a copy is what
// owning the cosmetic means.
import {
	CREDIT_CENTS_PER_HOUR,
	cleanWardrobe,
	HOURS,
	priceCents,
	WARDROBE,
	type WardrobeCatalog,
	type WardrobeItemDto,
	type WardrobeLoadout,
	type WardrobeResponse,
	type WardrobeUnlockResult,
	wardrobeKindOf,
} from "@hype/contracts/wardrobe";
import { tf2Wardrobe } from "@hype/contracts/wardrobe-tf2";
import {
	mongoose,
	ProfileModel,
	WardrobeGoalModel,
	WardrobeUnlockModel,
} from "@hype/db";
import { isDuplicateKeyError } from "@hype/db/lib/errors";
import { withTransaction } from "@hype/db/lib/tx";
import { debit } from "@hype/db/lib/wallet";

import { heldSiteItems } from "../inventory/site-items";
import { ensureTf2LookItem } from "../inventory/tf2-look-items";
import { Tf2CatalogUnavailable } from "../tf2/catalog/json-source";
import { alreadyOwned, itemNotFound, WardrobeError } from "./errors";
import { type LookItem, tf2Looks } from "./tf2-looks";

export type Id = string | mongoose.Types.ObjectId;

/** Ledger reason of an unlock: names the item (`wardrobe.unlock:stance-1`). */
export const unlockReason = (itemId: string) => `wardrobe.unlock:${itemId}`;

export function toWardrobeItemDto(item: LookItem): WardrobeItemDto {
	return {
		blurb: item.blurb,
		...(item.classes ? { classes: item.classes } : {}),
		clip: item.clip ?? null,
		...(item.group ? { group: item.group } : {}),
		hours: HOURS[item.kind],
		id: item.id,
		image: item.image,
		kind: item.kind,
		name: item.name,
		priceCents: priceCents(item),
	};
}

const itemOf = async (itemId: string): Promise<LookItem | undefined> =>
	WARDROBE.find(({ id }) => id === itemId) ?? (await tf2Looks().find(itemId));

async function requireItem(itemId: string): Promise<LookItem> {
	const item = await itemOf(itemId);
	if (!item) {
		throw itemNotFound(itemId);
	}
	return item;
}

const byNumber = new Intl.Collator("en", { numeric: true }).compare;

/**
 * Owned item ids of a player, in catalogue order: the copies they hold, and
 * unlocks not turned into a copy yet. TF2's own looks come last.
 */
export async function ownedItemIds(
	userId: Id,
	session?: mongoose.ClientSession
): Promise<string[]> {
	const owned = await heldSiteItems(userId, "wardrobe", { session });
	const rows = await WardrobeUnlockModel.find(
		{ itemisedAt: null, userId },
		{ itemId: 1 },
		{ session }
	).lean<{ itemId: string }[]>();
	for (const row of rows) {
		owned.add(row.itemId);
	}
	return [
		...WARDROBE.filter((i) => owned.has(i.id)).map((i) => i.id),
		...[...owned].filter(tf2Wardrobe).sort(byNumber),
	];
}

/** The pinned goal, or null (also when the stored id left the catalogue). */
export async function getGoal(userId: Id): Promise<string | null> {
	const doc = await WardrobeGoalModel.findOne({ userId }, { itemId: 1 }).lean<{
		itemId: string;
	}>();
	return doc && wardrobeKindOf(doc.itemId) ? doc.itemId : null;
}

/** What the player wears, as stored. */
export async function equippedWardrobe(
	userId: Id,
	session?: mongoose.ClientSession
): Promise<WardrobeLoadout> {
	const profile = await ProfileModel.findOne(
		{ userId },
		{ wardrobe: 1 },
		{ session }
	).lean<{ wardrobe?: unknown }>();
	return cleanWardrobe(profile?.wardrobe);
}

/**
 * The TF2 looks among these ids. One TF2 dropped is left out, and so is one
 * the item data can't name just now: nothing here waits for it.
 */
async function tf2LooksOf(ids: Iterable<string>): Promise<LookItem[]> {
	const found = await Promise.all(
		[...new Set(ids)].filter(tf2Wardrobe).map((id) =>
			tf2Looks()
				.find(id)
				.catch((error: unknown) => {
					if (error instanceof Tf2CatalogUnavailable) {
						return;
					}
					throw error;
				})
		)
	);
	return found.filter((item) => item !== undefined);
}

/** `GET /api/wardrobe/catalog`: the Wardrobe's own items and every TF2 look. */
export async function getCatalog(): Promise<WardrobeCatalog> {
	const items: LookItem[] = [
		...WARDROBE.map((item) =>
			item.kind === "unusual" ? { ...item, group: "hat" as const } : item
		),
		...(await tf2Looks().list()),
	];
	return {
		items: items.map(({ classes, group, id, image, kind, name }) => ({
			...(classes ? { classes } : {}),
			...(group ? { group } : {}),
			id,
			image,
			kind,
			name,
		})),
	};
}

/** `GET /api/wardrobe`: the Wardrobe's own items, plus what is owned, worn and pinned when signed in. */
export async function getWardrobe(
	userId: Id | null
): Promise<WardrobeResponse> {
	const items = WARDROBE.map(toWardrobeItemDto);
	if (!userId) {
		return {
			creditCentsPerHour: CREDIT_CENTS_PER_HOUR,
			equipped: {},
			goal: null,
			items,
			owned: null,
		};
	}
	const [owned, goal, equipped] = await Promise.all([
		ownedItemIds(userId),
		getGoal(userId),
		equippedWardrobe(userId),
	]);
	return {
		creditCentsPerHour: CREDIT_CENTS_PER_HOUR,
		equipped,
		goal,
		items: [
			...items,
			...(
				await tf2LooksOf([
					...owned,
					...Object.values(equipped),
					...(goal ? [goal] : []),
				])
			).map(toWardrobeItemDto),
		],
		owned,
	};
}

interface UnlockDoc {
	_id: mongoose.Types.ObjectId;
	itemId: string;
	priceCents: number;
	requestId?: string | null;
}

async function creditsOf(userId: Id): Promise<number> {
	const p = await ProfileModel.findOne({ userId }, { credits: 1 }).lean<{
		credits?: number;
	}>();
	return p?.credits ?? 0;
}

/** The stored unlock answered again for a retry of the same request. */
async function replayOf(
	userId: Id,
	doc: UnlockDoc
): Promise<WardrobeUnlockResult> {
	return {
		credits: await creditsOf(userId),
		itemId: doc.itemId,
		priceCents: doc.priceCents,
		replayed: true,
		unlockId: String(doc._id),
	};
}

/** A replay of this request, 409 ALREADY_OWNED, or null: not owned. */
async function settleExisting(
	userId: Id,
	itemId: string,
	requestId: string
): Promise<WardrobeUnlockResult | null> {
	const existing = await WardrobeUnlockModel.findOne({
		itemId,
		userId,
	}).lean<UnlockDoc>();
	if (existing?.requestId && existing.requestId === requestId) {
		return replayOf(userId, existing);
	}
	if ((await ownedItemIds(userId)).includes(itemId)) {
		throw alreadyOwned();
	}
	return null;
}

/**
 * Spend the item's price in credits and own it, in one transaction. Already
 * owned: `409 ALREADY_OWNED`, nothing spent (a retry of the same request
 * replays the unlock). Not enough credits: the wallet's `INSUFFICIENT_FUNDS`,
 * nothing written. Unlocking the pinned goal clears the goal.
 */
export async function unlockItem(
	userId: Id,
	itemId: string,
	requestId: string
): Promise<WardrobeUnlockResult> {
	const item = await requireItem(itemId);
	const price = priceCents(item);
	const settled = await settleExisting(userId, item.id, requestId);
	if (settled) {
		return settled;
	}
	try {
		return await withTransaction(async (session) => {
			if ((await ownedItemIds(userId, session)).includes(item.id)) {
				throw alreadyOwned();
			}
			// The unlock of a copy since sold or traded makes room for this one.
			await WardrobeUnlockModel.deleteOne(
				{ itemId: item.id, itemisedAt: { $ne: null }, userId },
				{ session }
			);
			const unlockId = new mongoose.Types.ObjectId();
			const credits = await debit(userId, "credits", price, {
				meta: { itemId: item.id, name: item.name, requestId },
				reason: unlockReason(item.id),
				ref: { id: unlockId, type: "WardrobeUnlock" },
				session,
			});
			await WardrobeUnlockModel.create(
				[
					{
						_id: unlockId,
						itemId: item.id,
						priceCents: price,
						requestId,
						userId,
					},
				],
				{ session }
			);
			if (tf2Wardrobe(item.id)) {
				await ensureTf2LookItem(item, session);
			}
			await WardrobeGoalModel.deleteOne(
				{ itemId: item.id, userId },
				{ session }
			);
			return {
				credits,
				itemId: item.id,
				priceCents: price,
				replayed: false,
				unlockId: String(unlockId),
			};
		});
	} catch (error) {
		// Lost a race: the other insert either hit the unique index or, when the
		// transaction was retried after a write conflict, was already committed
		// (ALREADY_OWNED). Either way the same request replays its unlock.
		const ownedNow =
			error instanceof WardrobeError && error.code === "ALREADY_OWNED";
		if (isDuplicateKeyError(error) || ownedNow) {
			const raced = await settleExisting(userId, item.id, requestId);
			if (raced) {
				return raced;
			}
		}
		throw error;
	}
}

/** Pin (or with null, clear) the item the player is saving for. */
export async function setGoal(
	userId: Id,
	itemId: string | null
): Promise<{ itemId: string | null }> {
	if (itemId === null) {
		await WardrobeGoalModel.deleteOne({ userId });
		return { itemId: null };
	}
	const item = await requireItem(itemId);
	await WardrobeGoalModel.updateOne(
		{ userId },
		{ $set: { itemId: item.id } },
		{ upsert: true }
	);
	return { itemId: item.id };
}
