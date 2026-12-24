// The posts about items a player found (#755, #163): Unusuals, the weapons
// kept from giant robots and Legends, and other finds of Legendary quality or
// better. A find is in one of them only.
import { plainText } from "@hype/contracts/colour-codes";
import {
	GUILD_DROP_HOWS,
	GUILD_DROP_MIN_QUALITY,
} from "@hype/contracts/guild-social";
import { type DropHow, qualityRankOf } from "@hype/contracts/item-history";
import { unusualView } from "@hype/contracts/unusual-effect-list";
import { type mongoose, StoreItemModel } from "@hype/db";
import type { KeptWeapon } from "@hype/game-contract";

import { isRandomWeapon } from "../inventory/random-weapons/source";
import { type FoundItem, mergeFinds, POST_ITEMS_KEPT } from "./item-refs";
import { type MomentOptions, shareMoment } from "./moment-posts";

type Id = string | mongoose.Types.ObjectId;

export interface Find {
	itemId: Id;
	quality: string;
	quantity: number;
	/** Serials of the copies: a find of one copy opens that copy (#840). */
	serials?: readonly number[];
	/** The copies are Shiny (#313). */
	shiny?: boolean | undefined;
	/** The Unusual effect the copies carry. */
	unusual?: number | undefined;
	userId: Id;
	/** The weapon as it was dropped, for one a player kept. */
	weapon?: KeptWeapon | undefined;
}

type FindKind = "rare_drop" | "unusual_drop" | "weapon_kept";

/** The post a find belongs in, or null for one that is not news. */
function postOf({ quality, unusual, weapon }: Find): FindKind | null {
	if (unusualView(unusual)) {
		return "unusual_drop";
	}
	// A weapon with random stats (#1838) is news by its rarity, as an item is.
	if (weapon && weapon.source !== "robot" && !isRandomWeapon(weapon)) {
		return "weapon_kept";
	}
	return qualityRankOf(quality) >= qualityRankOf(GUILD_DROP_MIN_QUALITY)
		? "rare_drop"
		: null;
}

/** What a post stores of a find of an item with this name. */
function foundItem(
	{ itemId, quality, quantity, serials, shiny }: Find,
	name: string
): FoundItem {
	const serial = quantity === 1 && serials?.[0];
	return {
		...(quantity > 1 && { count: quantity }),
		itemId: String(itemId),
		name,
		quality,
		...(serial && { serial }),
		...(shiny && { shiny: true }),
	};
}

const totalOf = (finds: readonly Find[]) =>
	finds.reduce((sum, { quantity }) => sum + quantity, 0);

/** Found and unboxed together read as found. */
const howOf = (previous: string | undefined, how: string) =>
	previous === how ? how : "drop";

/** The copies of a find one by one, each with its serial, where it has them. */
function eachCopy({ quantity, serials }: Find, item: FoundItem): FoundItem[] {
	if (quantity === 1 || serials?.length !== quantity) {
		return [item];
	}
	const { count: _, ...copy } = item;
	return serials.map((serial) => ({ ...copy, serial }));
}

type Named = (find: Find) => FoundItem[];

function shareRare(
	how: DropHow,
	userId: string,
	finds: readonly Find[],
	named: Named,
	opts: MomentOptions
): Promise<void> {
	const items = mergeFinds(finds.flatMap(named));
	const total = totalOf(finds);
	return shareMoment(
		"rare_drop",
		userId,
		{ how, items, total },
		(previous) => ({
			how: howOf(previous.how, how),
			items: mergeFinds([...items, ...(previous.items ?? [])]),
			total: (previous.total ?? 0) + total,
		}),
		opts
	);
}

function shareUnusual(
	how: DropHow,
	userId: string,
	finds: readonly Find[],
	named: Named,
	opts: MomentOptions
): Promise<void> {
	const items = finds.flatMap((find) =>
		named(find)
			.flatMap((item) => eachCopy(find, item))
			.map((item) => ({
				...item,
				effect: unusualView(find.unusual)?.name ?? "",
			}))
	);
	const total = totalOf(finds);
	return shareMoment(
		"unusual_drop",
		userId,
		{ how, items: items.slice(0, POST_ITEMS_KEPT), total },
		(previous) => ({
			how: howOf(previous.how, how),
			items: [...items, ...(previous.items ?? [])].slice(0, POST_ITEMS_KEPT),
			total: (previous.total ?? 0) + total,
		}),
		opts
	);
}

function shareWeapons(
	userId: string,
	finds: readonly Find[],
	named: Named,
	opts: MomentOptions
): Promise<void> {
	const items = finds.flatMap((find) =>
		named(find).map((item) => ({
			...item,
			name: plainText(find.weapon?.title) || item.name,
			source: find.weapon?.source ?? "",
		}))
	);
	const total = totalOf(finds);
	return shareMoment(
		"weapon_kept",
		userId,
		{ items: items.slice(0, POST_ITEMS_KEPT), total },
		(previous) => ({
			items: [...items, ...(previous.items ?? [])].slice(0, POST_ITEMS_KEPT),
			total: (previous.total ?? 0) + total,
		}),
		opts
	);
}

/** The news among the finds of one grant, for each player it went to. */
export async function shareFinds(
	how: DropHow,
	drops: readonly Find[],
	{ session, ...rest }: MomentOptions
): Promise<void> {
	if (!(GUILD_DROP_HOWS as readonly DropHow[]).includes(how)) {
		return;
	}
	const news = drops.filter((find) => postOf(find) !== null);
	if (news.length === 0) {
		return;
	}
	const defs = await StoreItemModel.find(
		{ _id: { $in: news.map(({ itemId }) => itemId) } },
		{ name: 1 },
		{ session: session ?? undefined }
	).lean<{ _id: mongoose.Types.ObjectId; name: string }[]>();
	const nameOf = new Map(
		defs.map(({ _id, name }) => [String(_id), plainText(name)])
	);
	const named: Named = (find) => {
		const name = nameOf.get(String(find.itemId));
		const rolled = find.weapon && isRandomWeapon(find.weapon);
		return name
			? [foundItem(find, (rolled && plainText(find.weapon?.title)) || name)]
			: [];
	};
	const known = news.filter((find) => named(find).length > 0);
	const opts = { ...rest, session };
	const groups = Map.groupBy(known, (find) => `${find.userId} ${postOf(find)}`);
	for (const finds of groups.values()) {
		const [first] = finds;
		if (!first) {
			continue;
		}
		const userId = String(first.userId);
		const kind = postOf(first);
		if (kind === "unusual_drop") {
			// biome-ignore lint/performance/noAwaitInLoops: one transaction runs its statements in turn.
			await shareUnusual(how, userId, finds, named, opts);
		} else if (kind === "weapon_kept") {
			await shareWeapons(userId, finds, named, opts);
		} else {
			await shareRare(how, userId, finds, named, opts);
		}
	}
}
