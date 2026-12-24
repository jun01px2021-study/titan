// The one rule for grouping copies (#1724): an Unusual copy (#1449) never
// stands in the stack of the plain ones. Copies of one item with the same
// effect are a stack of their own, so a list has one entry per item and
// effect, and what is done to a plain stack leaves the Unusual copies alone.
//
// A list that counts from an index (./queries.ts) reads the few Unusual copies
// first (`unusualStacks`) and leaves them out of the plain count by `_id`
// (`withoutStacks`), as it does with presents (./present-view.ts). A pipeline
// that reads its documents anyway groups by `UNUSUAL_KEY`.
import type { UnusualCopies } from "@hype/contracts/item-places";
import { unusualView } from "@hype/contracts/unusual-effect-list";
import { InventoryItemModel, type mongoose } from "@hype/db";

type ObjectId = mongoose.Types.ObjectId;

/** `$group` part next to the item: the copy's effect, null for a plain one. */
export const UNUSUAL_KEY = {
	$cond: [{ $gt: ["$unusual", 0] }, "$unusual", null],
};

/** Filter part: the copies in the same stack as one with this effect. */
export const sameStack = (effect: number | null | undefined) => ({
	unusual: effect && effect > 0 ? effect : { $not: { $gt: 0 } },
});

/** The key of a copy's stack, for copies grouped in memory. */
export const stackKey = (
	itemId: unknown,
	effect: number | null | undefined
): string => (effect && effect > 0 ? `${itemId}:${effect}` : String(itemId));

/** The copies of one item with one effect. */
export interface UnusualStack {
	count: number;
	/** TF2's effect id. */
	effect: number;
	/** One of them is a favourite. */
	favourite: boolean;
	/** The oldest copy: it stands for the stack, as in a plain one. */
	firstId: string;
	ids: ObjectId[];
	itemId: string;
}

/**
 * The Unusual copies of `match.userId` that `match` finds, one stack per item
 * and effect. A present (#1351) is in none of them, its effect would tell what
 * is inside, except the owner's own: `viewerId` is the owner and wrapped it.
 */
export async function unusualStacks(
	match: Record<string, unknown> & { userId: ObjectId },
	viewerId: ObjectId | string | null
): Promise<UnusualStack[]> {
	const owns = viewerId !== null && String(viewerId) === String(match.userId);
	const filter: Record<string, unknown> = {
		...match,
		unusual: { $gt: 0 },
		"wrap.by": { $in: owns ? [null, match.userId] : [null] },
	};
	const copies = await InventoryItemModel.find(filter, {
		favourite: 1,
		itemId: 1,
		unusual: 1,
	})
		.sort({ _id: 1 })
		.lean();
	const stacks = new Map<string, UnusualStack>();
	for (const copy of copies) {
		const effect = unusualView(copy.unusual)?.id;
		if (effect === undefined) {
			continue;
		}
		const key = stackKey(copy.itemId, effect);
		const stack = stacks.get(key);
		if (stack) {
			stack.count += 1;
			stack.favourite ||= Boolean(copy.favourite);
			stack.ids.push(copy._id);
		} else {
			stacks.set(key, {
				count: 1,
				effect,
				favourite: Boolean(copy.favourite),
				firstId: String(copy._id),
				ids: [copy._id],
				itemId: String(copy.itemId),
			});
		}
	}
	return [...stacks.values()];
}

/** `match` without the copies of these stacks: the plain ones. */
export function withoutStacks(
	match: Record<string, unknown>,
	stacks: readonly Pick<UnusualStack, "ids">[]
): Record<string, unknown> {
	if (stacks.length === 0) {
		return match;
	}
	const left = (match._id as { $nin?: ObjectId[] } | undefined)?.$nin ?? [];
	return {
		...match,
		_id: { $nin: [...left, ...stacks.flatMap((stack) => stack.ids)] },
	};
}

/** The Unusual filter: any effect, none, or one effect by its id. */
export const fitsUnusual = (
	effect: number | null | undefined,
	asked: string | undefined
): boolean => {
	if (!asked) {
		return true;
	}
	if (asked === "any") {
		return Boolean(effect);
	}
	return asked === "none" ? !effect : String(effect ?? "") === asked;
};

/** `match` narrowed to what the Unusual filter asks for, copy by copy. */
export function askedCopies(
	match: Record<string, unknown>,
	stacks: readonly Pick<UnusualStack, "effect" | "ids">[],
	asked: string | undefined
): Record<string, unknown> {
	if (!asked) {
		return match;
	}
	if (asked === "none") {
		return withoutStacks(match, stacks);
	}
	const fit = stacks.filter((stack) => fitsUnusual(stack.effect, asked));
	return { ...match, _id: { $in: fit.flatMap((stack) => stack.ids) } };
}

/** How many copies of one item are Unusual, by effect; most copies first. */
export async function unusualCopiesOf(
	userId: ObjectId,
	itemId: ObjectId,
	viewerId: ObjectId | string | null
): Promise<UnusualCopies[]> {
	const stacks = await unusualStacks({ itemId, userId }, viewerId);
	return stacks
		.flatMap(({ count, effect: id }) => {
			const effect = unusualView(id);
			return effect ? [{ count, effect }] : [];
		})
		.sort(
			(a, b) => b.count - a.count || a.effect.name.localeCompare(b.effect.name)
		);
}
