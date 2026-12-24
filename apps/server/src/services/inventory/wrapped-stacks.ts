// The presents (#1351) a player wrapped and still has, for the inventory list
// (./queries.ts). A wrapped copy never stands in the stack of the plain ones,
// as an Unusual or Shiny one does not (./unusual-stacks.ts): presents share a
// tile only when the same item, with the same marks, is inside (#1778). Only the wrapper
// gets these stacks; presents from others are listed one by one, without a word
// on what is inside (./present-view.ts).
import type { ItemWrapView } from "@hype/contracts/gift-wrap";
import type { mongoose } from "@hype/db";

import type { CatalogItem } from "./catalog-cache";
import { type CopyRow, classCopies, copyRows, type PageRow } from "./copy-rows";
import type { HistoryViewer } from "./history-players";
import { shownLevel } from "./levels";
import type { PageFilters } from "./page-filters";
import { isPresentFilter } from "./present-view";
import { shinyMark } from "./shiny";
import {
	askedCopies,
	fitsMarks,
	stackKey,
	type UnusualStack,
	withoutStacks,
} from "./unusual-stacks";

type ObjectId = mongoose.Types.ObjectId;

export interface WrappedStack {
	count: number;
	/** TF2's effect id, when the item inside is Unusual. */
	effect?: number;
	/** One of them is a favourite. */
	favourite: boolean;
	/** The oldest copy: it stands for the stack, as in a plain one. */
	first: CopyRow;
	ids: ObjectId[];
	itemId: string;
	/** The item inside is Shiny (#313). */
	shiny?: boolean;
}

/** The presents `match.userId` wrapped that `match` finds, one stack per inside. */
async function wrappedStacks(
	match: Record<string, unknown> & { userId: ObjectId }
): Promise<WrappedStack[]> {
	const copies = await classCopies(
		// `$type` lets the small index of presents answer.
		{ ...match, "wrap.by": { $eq: match.userId, $type: "objectId" } },
		null,
		1,
		0,
		0
	);
	const stacks = new Map<string, WrappedStack>();
	for (const copy of copies) {
		const key = stackKey(copy.itemId, copy.unusual, copy.shiny);
		const stack = stacks.get(key);
		if (stack) {
			stack.count += 1;
			stack.favourite ||= Boolean(copy.favourite);
			stack.ids.push(copy._id);
		} else {
			stacks.set(key, {
				count: 1,
				...(copy.unusual && copy.unusual > 0 ? { effect: copy.unusual } : {}),
				favourite: Boolean(copy.favourite),
				first: copy,
				ids: [copy._id],
				itemId: String(copy.itemId),
				...shinyMark(copy.shiny),
			});
		}
	}
	return [...stacks.values()];
}

/** The row of a stack in a grouped list; one present has its copy's marks. */
export function wrappedRow(stack: WrappedStack, item: CatalogItem): PageRow {
	const { count, effect, favourite, first, shiny } = stack;
	const [row] = copyRows([first], new Map([[item.id, item]]));
	const { id, userId, wrap } = row as PageRow;
	return count === 1 && row
		? { ...row, unseen: false }
		: {
				count,
				favourite,
				id,
				item,
				shiny,
				unusual: effect ?? null,
				userId,
				wrap,
			};
}

/** The level inside a present its wrapper looks at; a grouped row has no other. */
export const insideLevel = (
	{ item, level }: PageRow,
	wrap: ItemWrapView | null | undefined
) => (wrap?.self && level ? { level: shownLevel(level, item.type) } : {});

interface OwnPresents {
	/** Those the list has rows for. */
	listed: WrappedStack[];
	/** All of them: they never count as plain copies. */
	wrapped: WrappedStack[];
}

/**
 * The presents `viewer` wrapped, in their own backpack. Asked for one stack of
 * an item (its copies window), they are listed only with the filter for
 * presents: the stack of the plain copies does not have them.
 */
export async function ownPresents(
	match: Record<string, unknown> & { userId: ObjectId },
	input: PageFilters,
	viewer: HistoryViewer | null
): Promise<OwnPresents> {
	if (!viewer || String(viewer.id) !== String(match.userId)) {
		return { listed: [], wrapped: [] };
	}
	const wrapped = await wrappedStacks(match);
	const plainStack =
		input.item && (input.unusual || input.shiny) && !isPresentFilter(input);
	return { listed: plainStack ? [] : wrapped, wrapped };
}

/** `match` for a list copy by copy: the plain, Unusual and wrapped ones it asks for. */
export function listedCopies(
	match: Record<string, unknown>,
	input: PageFilters,
	unusual: readonly UnusualStack[],
	{ listed, wrapped }: OwnPresents
): Record<string, unknown> {
	if (isPresentFilter(input)) {
		const asked = listed.filter((stack) => fitsMarks(stack, input));
		return { ...match, _id: { $in: asked.flatMap(({ ids }) => ids) } };
	}
	const shown =
		listed.length < wrapped.length ? withoutStacks(match, wrapped) : match;
	const marked = listed.filter(({ effect, shiny }) => effect || shiny);
	return askedCopies(shown, [...unusual, ...marked], input);
}
