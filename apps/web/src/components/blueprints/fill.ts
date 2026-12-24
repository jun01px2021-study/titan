// "Fill for me" as pure functions: the order it takes items in, the picks
// it makes, how many times a blueprint can be crafted and what is missing.
import {
	freeableLock,
	lockOf,
	matches,
	type Picks,
	qualityRank,
	type Slot,
	slotsOf,
} from "@hype/contracts/blueprint-rules";
import type {
	Blueprint,
	BlueprintInput,
	OwnedItem,
} from "@hype/contracts/blueprints";

const newestFirst = (a: OwnedItem, b: OwnedItem) =>
	b.acquiredAt.localeCompare(a.acquiredAt) || a.id.localeCompare(b.id);

/** Plain copies first: a Shiny one (#313) is the last to be used up. */
const plainFirst = (a: OwnedItem, b: OwnedItem) =>
	Number(Boolean(a.shiny)) - Number(Boolean(b.shiny));

/**
 * The usable items in the order "Fill for me" takes them. A Shiny copy (#313)
 * goes after every plain one. Then:
 * 1. tradable before untradable (one untradable input makes the result
 *    untradable, so it is the last resort),
 * 2. spare copies before the last copy of an item (a locked copy counts as
 *    the one you keep),
 * 3. the lowest quality first,
 * 4. the item you own most copies of, then the newest copy.
 * A copy with stats of its own (`single`, a custom weapon) has no spare: after
 * the quality the most worn one goes first.
 * Locked items (worn, favourite, listed, in a trade, uncraftable) are never
 * in the list.
 */
export function fillOrder(inventory: readonly OwnedItem[]): OwnedItem[] {
	const owned = new Map<string, number>();
	const keptByLock = new Set<string>();
	for (const item of inventory) {
		owned.set(item.itemId, (owned.get(item.itemId) ?? 0) + 1);
		if (lockOf(item)) {
			keptByLock.add(item.itemId);
		}
	}
	const usable = inventory
		.filter((item) => !lockOf(item))
		.sort(
			(a, b) =>
				plainFirst(a, b) ||
				Number(b.tradable) - Number(a.tradable) ||
				newestFirst(a, b)
		);
	// The copy that would go last is the one a player keeps.
	const lastCopy = new Map<string, string>();
	for (const item of usable) {
		lastCopy.set(item.itemId, item.id);
	}
	const keeper = (item: OwnedItem) =>
		!(item.single || keptByLock.has(item.itemId)) &&
		lastCopy.get(item.itemId) === item.id;
	const left = (item: OwnedItem) => item.wear?.percent ?? 100;
	return usable.sort(
		(a, b) =>
			plainFirst(a, b) ||
			Number(b.tradable) - Number(a.tradable) ||
			Number(keeper(a)) - Number(keeper(b)) ||
			qualityRank(a.quality) - qualityRank(b.quality) ||
			left(a) - left(b) ||
			(owned.get(b.itemId) ?? 0) - (owned.get(a.itemId) ?? 0) ||
			newestFirst(a, b)
	);
}

/** Exact items first, then type and quality, then the loosest rows. */
function specificity(input: BlueprintInput): number {
	if (input.match.itemId) {
		return 0;
	}
	const loose = input.match.type && input.match.quality ? 2 : 3;
	return input.same ? loose - 1.5 : loose;
}

/** Copies of one item for a `same` row: the best group that fills it. */
function pickCopies(
	free: OwnedItem[],
	need: number,
	inventory: readonly OwnedItem[]
): OwnedItem[] {
	const groups = new Map<string, OwnedItem[]>();
	for (const item of free) {
		groups.set(item.itemId, [...(groups.get(item.itemId) ?? []), item]);
	}
	const owned = (itemId: string) =>
		inventory.filter((item) => item.itemId === itemId).length;
	const ranked = [...groups.values()]
		.map((items, order) => ({
			clean: items.filter((item) => item.tradable).length >= need,
			enough: items.length >= need,
			items,
			order,
			plain: items.filter((item) => !item.shiny).length >= need,
			spare: owned(items[0]?.itemId ?? "") > need,
		}))
		.sort(
			(a, b) =>
				Number(b.enough) - Number(a.enough) ||
				(a.enough
					? Number(b.plain) - Number(a.plain) ||
						Number(b.clean) - Number(a.clean) ||
						Number(b.spare) - Number(a.spare) ||
						qualityRank(a.items[0]?.quality) - qualityRank(b.items[0]?.quality)
					: 0) ||
				b.items.length - a.items.length ||
				a.order - b.order
		);
	return (ranked[0]?.items ?? []).slice(0, need);
}

/** The hand picks that are still valid: owned, unlocked, fitting, used once. */
function keptPicks(
	slots: Slot[],
	keep: Picks,
	inventory: readonly OwnedItem[]
): { picks: Picks; rowItem: Map<string, string>; used: Set<string> } {
	const current = new Map(inventory.map((item) => [item.id, item]));
	const picks: Picks = {};
	const used = new Set<string>();
	const rowItem = new Map<string, string>();
	for (const slot of slots) {
		const now = current.get(keep[slot.key]?.id ?? "");
		if (!now || lockOf(now) || used.has(now.id) || !matches(slot.input, now)) {
			continue;
		}
		const first = rowItem.get(slot.input.id) ?? now.itemId;
		if (slot.input.same && first !== now.itemId) {
			continue;
		}
		rowItem.set(slot.input.id, first);
		picks[slot.key] = now;
		used.add(now.id);
	}
	return { picks, rowItem, used };
}

/**
 * "Fill for me": keeps the picks in `keep` that are still valid and fills
 * every other slot it can, in `fillOrder`. It never adds a `byHand` item: only
 * the player puts those in. `complete` is false when a slot stayed empty; the
 * picks it could make are still returned.
 */
export function autoFill(
	blueprint: Blueprint,
	inventory: readonly OwnedItem[],
	keep: Picks = {}
): { complete: boolean; picks: Picks } {
	const slots = slotsOf(blueprint);
	const { picks, rowItem, used } = keptPicks(slots, keep, inventory);
	const ranked = fillOrder(inventory).filter((item) => !item.byHand);
	const rows = blueprint.inputs.toSorted(
		(a, b) => specificity(a) - specificity(b)
	);
	for (const input of rows) {
		const open = slots.filter((s) => s.input === input && !picks[s.key]);
		const started = input.same ? rowItem.get(input.id) : undefined;
		const free = ranked.filter(
			(item) =>
				!used.has(item.id) &&
				matches(input, item) &&
				(!started || item.itemId === started)
		);
		const chosen =
			input.same && !started
				? pickCopies(free, open.length, inventory)
				: free.slice(0, open.length);
		for (const [i, slot] of open.entries()) {
			const item = chosen[i];
			if (item) {
				picks[slot.key] = item;
				used.add(item.id);
			}
		}
	}
	return { complete: slots.every((slot) => picks[slot.key]), picks };
}

/** No page needs a bigger number than this, and it bounds the loop. */
const MAX_TIMES = 999;

/**
 * How many times in a row "Fill for me" could fill the blueprint from this
 * inventory, capped by what is left of the daily limit.
 */
export function craftableTimes(
	blueprint: Blueprint,
	inventory: readonly OwnedItem[],
	left: number = MAX_TIMES
): number {
	const cap = Math.max(0, Math.min(left, MAX_TIMES));
	let pool = inventory;
	let times = 0;
	while (times < cap) {
		const { complete, picks } = autoFill(blueprint, pool);
		if (!complete) {
			break;
		}
		const gone = new Set(Object.values(picks).map((item) => item.id));
		pool = pool.filter((item) => !gone.has(item.id));
		times += 1;
	}
	return times;
}

export interface InputNeed {
	/** Usable items that fit, but go in only when the player picks them. */
	byHand: number;
	/** Usable items that fit, at most `need`. */
	have: number;
	input: BlueprintInput;
	/** Items that fit but are worn, favourite, listed or in a trade. */
	locked: number;
	need: number;
}

/** Per row: how many items it needs, has, and has locked away. */
export function needsOf(
	blueprint: Blueprint,
	inventory: readonly OwnedItem[]
): InputNeed[] {
	const { picks } = autoFill(blueprint, inventory);
	const slots = slotsOf(blueprint);
	return blueprint.inputs.map((input) => ({
		byHand: inventory.filter(
			(item) => item.byHand && !lockOf(item) && matches(input, item)
		).length,
		have: slots.filter((s) => s.input === input && picks[s.key]).length,
		input,
		locked: inventory.filter(
			(item) => freeableLock(item) && matches(input, item)
		).length,
		need: input.count,
	}));
}

/** Nothing is missing once the player adds items of their own by hand. */
export const enoughByHand = (needs: readonly InputNeed[]): boolean =>
	needs.every((need) => need.have + need.byHand >= need.need);

/** The locked items that would fit a row that is short, once they are free. */
export const freeableFor = (
	needs: readonly InputNeed[],
	inventory: readonly OwnedItem[]
): OwnedItem[] =>
	inventory.filter(
		(item) =>
			freeableLock(item) &&
			needs.some((need) => need.have < need.need && matches(need.input, item))
	);
