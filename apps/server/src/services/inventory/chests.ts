// use_chest.php and craft_set.php: open a chest (one random drop, 3% chance of
// the next rarity; two rolls with a Golden Key; a title or building title can
// come out Unusual, ./unusual.ts; a paintable item
// painted, ./found-paint.ts; a plain chest can give a weapon with random
// stats instead, ./random-weapons) and craft a full trading-card series into
// supply crates.
import type { ChestResult, CraftReward } from "@hype/contracts/inventory";
import { qualityRankOf } from "@hype/contracts/item-history";
import type { ItemPaint } from "@hype/contracts/item-paint";
import { ITEM_QUALITIES, type ItemQuality } from "@hype/contracts/items";
import { type StoreItem, StoreItemModel } from "@hype/db";
import { randomInt } from "@hype/db/lib/fair";
import { withTransaction } from "@hype/db/lib/tx";
import type { KeptWeapon } from "@hype/game-contract";
import { maybeDropSet } from "../chemistry/sources";
import { type HoldCopy, latestHold } from "../market/item-hold";
import { shareCardSet } from "../social/moment-events-more";
import {
	CARD_SERIES,
	CHEST_UPGRADE_THRESHOLD,
	DROP_EXCLUDED_FUNCTION_RE,
	legacyIdFilter,
	nextRarity,
	SEASONAL_CHESTS,
	SUPPLY_CRATE_ROLLS,
	SUPPLY_EXCLUSIVE_RANGE,
	toItemDefView,
} from "./catalog";
import { assertNotCollectable } from "./collectables";
import { InventoryError } from "./errors";
import { itemRefs, recordUnboxed } from "./found";
import { rollPaint } from "./found-paint";
import { takeGoldenKey } from "./golden-key";
import { inventoryCopies, withCopy } from "./item-copies";
import { endCopy } from "./item-gateway";
import {
	type ClientSession,
	consumeAndRelease,
	grantItems,
	type Id,
	loadOwned,
	type Owner,
	pickRandomItem,
	type StoreItemDoc,
} from "./items";
import { ensureKeptWeaponDef } from "./kept-weapon-def";
import { pruneLoadout } from "./loadout";
import { chestWeapons } from "./random-weapons/chest";
import { chance, rollRandomWeapon } from "./random-weapons/roll";
import { getRandomWeaponSettings } from "./random-weapons/settings";
import { sortSpec } from "./sort";
import { rollUnusual } from "./unusual";
import type { UseOrigin } from "./use";
import { droppableFilter } from "./variants";
import { assertNotWrapped, NOT_WRAPPED } from "./wrapped";

/* --------------------------------- chests --------------------------------- */

/** Base drop filter: no gift cards / EXP packs / fragments, nothing `isNeverDropped`. */
const dropBase = () => ({
	function: { $not: DROP_EXCLUDED_FUNCTION_RE },
	...droppableFilter(),
});

/** Candidate filter for a chest (use_chest.php), or null if it cannot be opened. */
export function chestDropFilter(
	chest: { function?: string | null; quality?: string | null },
	upgrade: boolean
): Record<string, unknown> | null {
	const fn = chest.function ?? "";
	if (fn === "Chest") {
		const quality = upgrade
			? nextRarity(chest.quality ?? "Common")
			: (chest.quality ?? "Common");
		return {
			...dropBase(),
			price: { $ne: 0 },
			quality: quality === "Titanium" ? "__none__" : quality,
		};
	}
	const seasonal = SEASONAL_CHESTS[fn];
	if (seasonal) {
		return { $and: [dropBase(), legacyIdFilter(seasonal)] };
	}
	return null;
}

/** Higher rarity first, then the higher price (Golden Key, #1050). */
export function betterDrop<T extends Pick<StoreItem, "price" | "quality">>(
	a: T,
	b: T
): T {
	const rank = (i: T) => ITEM_QUALITIES.indexOf(i.quality as ItemQuality);
	if (rank(a) !== rank(b)) {
		return rank(b) > rank(a) ? b : a;
	}
	return (b.price ?? 0) > (a.price ?? 0) ? b : a;
}

/** What one roll of a chest gave. */
export interface ChestRoll {
	reward: Pick<StoreItem, "price" | "quality">;
	/** Effect id of a title that came out Unusual (#1449). */
	unusual?: number;
}

/**
 * The roll a Golden Key keeps: the rarer item (`betterDrop`); of two items of
 * one rarity an Unusual title goes before the higher price.
 */
export function betterRoll<T extends ChestRoll>(a: T, b: T): T {
	const unusualDiffers =
		(a.unusual === undefined) !== (b.unusual === undefined);
	if (a.reward.quality === b.reward.quality && unusualDiffers) {
		return b.unusual === undefined ? a : b;
	}
	return betterDrop(a.reward, b.reward) === a.reward ? a : b;
}

/** What `openChest` grants for a roll. */
interface GrantedRoll {
	/** The paint a paintable item came out with (#309). */
	paint?: ItemPaint;
	reward: StoreItemDoc;
	unusual?: number;
	upgraded: boolean;
	/** The weapon with random stats it gave (#1838); `reward` is its definition. */
	weapon?: KeptWeapon;
}

/** The weapon with random stats this roll gives instead of an item, or null (#1838). */
async function rollWeapon(
	chest: Pick<StoreItem, "function" | "quality">,
	session: ClientSession
): Promise<GrantedRoll | null> {
	if (chest.function !== "Chest") {
		return null;
	}
	const settings = await getRandomWeaponSettings(session);
	const odds = chestWeapons(chest, settings);
	if (!(odds && chance(odds.chancePct))) {
		return null;
	}
	const weapon = rollRandomWeapon({
		settings,
		source: "chest",
		tiers: odds.tiers,
	});
	const def = await ensureKeptWeaponDef(weapon, session);
	const reward = await StoreItemModel.findById(def._id, null, {
		session,
	}).lean<StoreItemDoc>();
	return reward && { reward, upgraded: false, weapon };
}

/**
 * One roll of a chest: its own upgrade chance, one random item, and for a
 * title or building title the chance that it is Unusual. A weapon with random
 * stats takes the place of the item, so the items keep their share between
 * each other.
 */
async function rollChest(
	chest: Pick<StoreItem, "function" | "quality">,
	session: ClientSession
): Promise<GrantedRoll> {
	// rand(1, 100) > 97
	const upgraded =
		chest.function === "Chest" && randomInt(1, 101) > CHEST_UPGRADE_THRESHOLD;
	const filter = chestDropFilter(chest, upgraded);
	if (!filter) {
		throw new InventoryError(400, "NOT_A_CHEST", "This item cannot be opened.");
	}
	const reward = await pickRandomItem(filter, session);
	if (!reward) {
		throw new InventoryError(
			400,
			"CHEST_EMPTY",
			"This chest has no possible contents right now. It was not consumed."
		);
	}
	const weapon = await rollWeapon(chest, session);
	return (
		weapon ?? {
			paint: rollPaint(reward),
			reward,
			unusual: rollUnusual(reward),
			upgraded,
		}
	);
}

/**
 * use_chest.php: consume the chest and grant one random item (3% chance of
 * next rarity). A waiting Golden Key is used up in the same transaction: the
 * chest rolls twice and the better item is granted. `origin.surface`: where
 * the player watches it open. `joined`: the transaction it is part of.
 */
export function openChest(
	owner: Owner,
	inventoryId: Id,
	origin: UseOrigin = {},
	joined?: ClientSession
): Promise<ChestResult> {
	const open = async (session: ClientSession): Promise<ChestResult> => {
		const { item: chest, row } = await loadOwned(owner, inventoryId, session);
		assertNotCollectable(chest, "chest");
		assertNotWrapped(row, "opened");
		let roll = await rollChest(chest, session);
		let goldenKey: ChestResult["goldenKey"] = null;
		if (await takeGoldenKey(owner, session)) {
			const second = await rollChest(chest, session);
			const kept = betterRoll(roll, second);
			goldenKey = {
				other: toItemDefView((kept === roll ? second : roll).reward),
			};
			roll = kept;
		}
		const { paint, reward, unusual, upgraded, weapon } = roll;
		const used = await consumeAndRelease(
			owner,
			inventoryId,
			chest._id,
			session,
			{ event: "used", via: "opened" }
		);
		const heldUntil = latestHold([used]);
		const newIds = await grantItems(owner, reward._id, 1, session, {
			cause: {
				origin: "chest",
				ref: { id: inventoryId, type: "InventoryItem" },
				server: origin.server,
				sourceItemId: chest._id,
			},
			heldUntil,
			paint,
			unusual,
			weapon,
		});
		// The player watches it open there, so the found-items entry is seen.
		await recordUnboxed(
			owner,
			itemRefs(newIds, reward._id),
			origin.surface ?? "web",
			session
		);
		const [newId] = newIds;
		// The new copy: its level (#852), effect, serial and styles.
		const copies = await inventoryCopies(newIds, owner.userId, session);
		const copy = copies.get(String(newId));
		// Rare bonus Chemistry Set (CHEMISTRY_RULES.chestDrop), same transaction.
		const chemistrySet = await maybeDropSet(owner, chest, session, heldUntil);
		return {
			chemistrySet,
			chestId: String(inventoryId),
			goldenKey,
			inventoryId: String(newId),
			item: withCopy(toItemDefView(reward), copy),
			level: copy?.level ?? null,
			unusual: copy?.unusual ?? null,
			upgraded,
		};
	};
	return withTransaction(open, { session: joined });
}

/** Chests that share one transaction, so one wait for the disk (#1467). */
const CHESTS_PER_COMMIT = 10;

interface OpenedChests {
	errors: { code: string; id: string; message: string }[];
	results: ChestResult[];
}

/**
 * Opens `ids` in order. Each commit waits for the disk, up to seconds while it
 * is busy, so CHESTS_PER_COMMIT chests share one. When one of them is refused,
 * nothing of that group is kept and its chests are opened one by one: the
 * refused one is reported and the others still open.
 */
export async function openChests(
	owner: Owner,
	ids: string[]
): Promise<OpenedChests> {
	const opened: OpenedChests = { errors: [], results: [] };
	for (let i = 0; i < ids.length; i += CHESTS_PER_COMMIT) {
		const group = ids.slice(i, i + CHESTS_PER_COMMIT);
		// biome-ignore lint/performance/noAwaitInLoops: groups are opened in order
		const results = await openTogether(owner, group);
		if (results) {
			opened.results.push(...results);
		} else {
			await openOneByOne(owner, group, opened);
		}
	}
	return opened;
}

/** The whole group in one transaction, or null (nothing opened) when a chest is refused. */
async function openTogether(
	owner: Owner,
	ids: string[]
): Promise<ChestResult[] | null> {
	try {
		return await withTransaction(async (session) => {
			const results: ChestResult[] = [];
			for (const id of ids) {
				// biome-ignore lint/performance/noAwaitInLoops: one transaction runs one query at a time
				results.push(await openChest(owner, id, {}, session));
			}
			return results;
		});
	} catch (error) {
		if (error instanceof InventoryError) {
			return null;
		}
		throw error;
	}
}

async function openOneByOne(
	owner: Owner,
	ids: string[],
	opened: OpenedChests
): Promise<void> {
	for (const id of ids) {
		try {
			// biome-ignore lint/performance/noAwaitInLoops: each chest is its own transaction, opened in order
			opened.results.push(await openChest(owner, id));
		} catch (error) {
			if (!(error instanceof InventoryError)) {
				throw error;
			}
			opened.errors.push({ code: error.code, id, message: error.message });
		}
	}
}

/* ------------------------------ trading cards ----------------------------- */

export type CardSeriesDef = (typeof CARD_SERIES)[number];

/** The set `seriesId`, or SERIES_NOT_FOUND. */
export function cardSeries(seriesId: number): CardSeriesDef {
	const series = CARD_SERIES.find((s) => s.id === seriesId);
	if (!series) {
		throw new InventoryError(
			404,
			"SERIES_NOT_FOUND",
			"This set does not exist."
		);
	}
	return series;
}

/** Every card of a set (catalog rows), or SERIES_NOT_FOUND. */
export async function seriesCards(
	series: CardSeriesDef,
	session: ClientSession
): Promise<StoreItemDoc[]> {
	const cards = await StoreItemModel.find(legacyIdFilter(series.set), null, {
		session,
	})
		.sort({ legacyId: 1 })
		.lean<StoreItemDoc[]>();
	if (cards.length === 0) {
		throw new InventoryError(
			404,
			"SERIES_NOT_FOUND",
			"This set does not exist."
		);
	}
	return cards;
}

/**
 * Use up one copy of every card (unfavourited duplicates first, legacy
 * DELETE ... LIMIT 1), or INCOMPLETE_SET. Returns the hold of what is made
 * from them (#483).
 */
export async function consumeSet(
	owner: Owner,
	cards: readonly Pick<StoreItemDoc, "_id">[],
	session: ClientSession
): Promise<Date | undefined> {
	const used: HoldCopy[] = [];
	for (const card of cards) {
		// biome-ignore lint/performance/noAwaitInLoops: sequential writes on one transaction session
		const removed = await endCopy(
			// Never a wrapped present (#1351).
			{ itemId: card._id, userId: owner.userId, ...NOT_WRAPPED },
			{ event: "used", via: "craft" },
			session,
			sortSpec(["favourite", 1], ["shiny", 1], ["_id", 1])
		);
		if (!removed) {
			throw new InventoryError(
				400,
				"INCOMPLETE_SET",
				"You do not have every card of this set."
			);
		}
		used.push(removed);
	}
	return latestHold(used);
}

/** One supply crate: SUPPLY_CRATE_ROLLS random rewards granted to the owner. */
export async function openSupplyCrate(
	owner: Owner,
	session: ClientSession,
	heldUntil?: Date
): Promise<CraftReward[]> {
	const rewards: CraftReward[] = [];
	// Slot -> the copy of a slot that gave one copy.
	const single = new Map<number, string>();
	for (const [index, [rarity, min, max]] of SUPPLY_CRATE_ROLLS.entries()) {
		// biome-ignore lint/performance/noAwaitInLoops: sequential writes on one transaction session
		const reward = await pickRandomItem(
			{
				$or: [
					{
						function: { $not: DROP_EXCLUDED_FUNCTION_RE },
						price: { $gt: 0 },
					},
					{
						legacyId: {
							$gte: SUPPLY_EXCLUSIVE_RANGE[0],
							$lte: SUPPLY_EXCLUSIVE_RANGE[1],
						},
					},
				],
				quality: rarity,
				...droppableFilter(),
			},
			session
		);
		if (!reward) {
			throw new InventoryError(
				400,
				"CRATE_EMPTY",
				"The supply crate has no possible contents right now. Nothing was consumed."
			);
		}
		const quantity = randomInt(min, max + 1);
		const ids = await grantItems(owner, reward._id, quantity, session, {
			cause: { activity: "card-set", origin: "craft" },
			heldUntil,
		});
		await recordUnboxed(owner, itemRefs(ids, reward._id), "web", session);
		const slot = index + 1;
		if (ids.length === 1) {
			single.set(slot, String(ids[0]));
		}
		rewards.push({ item: toItemDefView(reward), quantity, slot });
	}
	const copies = await inventoryCopies(
		[...single.values()],
		owner.userId,
		session
	);
	return rewards.map((reward) => ({
		...reward,
		item: withCopy(reward.item, copies.get(single.get(reward.slot) ?? "")),
	}));
}

/** A finished set is a moment for the feed (#1739); its best card shows it. */
export async function shareSet(
	owner: Owner,
	series: CardSeriesDef,
	cards: readonly StoreItemDoc[],
	session: ClientSession
): Promise<void> {
	const [best] = cards.toSorted(
		(a, b) => qualityRankOf(b.quality) - qualityRankOf(a.quality)
	);
	await shareCardSet(owner.userId, series, best && String(best._id), {
		session,
	});
}

/** craft_set.php: consume one of each card of the series → 10 supply crate rewards. */
export async function craftSet(
	owner: Owner,
	seriesId: number
): Promise<CraftReward[]> {
	const series = cardSeries(seriesId);
	return await withTransaction(async (session) => {
		const cards = await seriesCards(series, session);
		const heldUntil = await consumeSet(owner, cards, session);
		await pruneLoadout(owner.userId, {
			itemIds: cards.map((card) => card._id),
			session,
		});
		await shareSet(owner, series, cards, session);
		return await openSupplyCrate(owner, session, heldUntil);
	});
}
