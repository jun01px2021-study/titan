// The name tags a player shows on the site: the two name tag slots of the
// active loadout preset (slot 3 before the name, slot 60 after it), resolved
// to the text and colour titan-chat prints (@hype/contracts/name-tags). A
// "random" slot shows the tag its last in-game roll picked (GameLoadoutRoll).
// One batched read per list of players; item names come from the in-memory
// catalog. A worn tag shows the paint (#1357, `paintedTag`) of the copy that
// was picked or rolled, else of the one ./worn-copy.ts chooses. The "still"
// style (#1678) leaves its one plain colour.
import { type ItemPaint, paintedTag } from "@hype/contracts/item-paint";
import { PRESET_ID_MAX } from "@hype/contracts/loadout-presets";
import {
	NAME_TAG_SLOT,
	NAME_TAG_SLOT_KEY,
	type NameSlot,
	type NameTag,
	type NameTags,
	tagFromItem,
} from "@hype/contracts/name-tags";
import {
	GameLoadoutRollModel,
	InventoryItemModel,
	LoadoutSlotModel,
	mongoose,
} from "@hype/db";

import { storeCatalog } from "./catalog-cache";
import { hasStyle } from "./style-view";
import { type WornCandidate, wornCopyOf } from "./worn-copy";
import { NOT_WRAPPED } from "./wrapped";

type Id = string | mongoose.Types.ObjectId;

export interface NameTagOwner {
	/** Active loadout preset (`Profile.gameSettings.loadoutPreset`). */
	preset?: number | null;
	userId: Id;
}

const SIDES: NameSlot[] = ["front", "back"];
const SIDE_BY_SLOT = new Map<number, NameSlot>(
	SIDES.map((side) => [NAME_TAG_SLOT[side], side])
);

const presetOf = (value: number | null | undefined): number =>
	typeof value === "number" &&
	Number.isInteger(value) &&
	value >= 0 &&
	value <= PRESET_ID_MAX
		? value
		: 0;

/** Active preset from a lean profile's `gameSettings` (0 when unset). */
export const activeLoadoutPreset = (gameSettings: unknown): number =>
	presetOf(
		(gameSettings as { loadoutPreset?: number } | null | undefined)
			?.loadoutPreset
	);

/** Profile projection `loadNameTags` needs next to `userId`. */
export const NAME_TAG_PROFILE_FIELD = "gameSettings.loadoutPreset";

const rollId = (preset: number, side: NameSlot) =>
	`${preset}:${NAME_TAG_SLOT_KEY[side]}`;

/** What a side holds: the item, and which copy was picked or rolled. */
interface WornTag {
	copyId: unknown;
	itemId: string;
}

type Worn = Map<string, Partial<Record<NameSlot, WornTag>>>;

/** A copy of a worn tag, with what its owner did to it. */
interface TagCopy extends WornCandidate {
	_id: mongoose.Types.ObjectId;
	itemId: mongoose.Types.ObjectId;
	userId: mongoose.Types.ObjectId;
}

/** What a copy adds to its tag: its paint, and whether its colours stand still. */
interface TagLook {
	paint: ItemPaint | null;
	still: boolean;
}

const lookOf = (copy: WornCandidate): TagLook => ({
	paint:
		copy.paint?.key && copy.paint.spec
			? { key: copy.paint.key, spec: copy.paint.spec }
			: null,
	still: hasStyle(copy, "still"),
});

/** A worn tag with the look of its copy: painted, and still when it says so. */
function lookedTag(tag: NameTag, look: TagLook | undefined): NameTag {
	const { gradient, ...plain } = paintedTag(tag, look?.paint);
	return gradient && !look?.still ? { ...plain, gradient } : plain;
}

/**
 * What each player's two slots hold: an item id, per side. `rolled` holds
 * "<user>:<side>" for the sides a "random" slot filled from its last roll.
 */
async function wornItems(
	players: { preset: number; userId: mongoose.Types.ObjectId }[]
): Promise<{ rolled: Set<string>; worn: Worn }> {
	const worn: Worn = new Map();
	const rolled = new Set<string>();
	const slots = Object.values(NAME_TAG_SLOT);
	const rows = await LoadoutSlotModel.find(
		{
			$or: players.map((p) => ({
				preset: p.preset,
				slot: { $in: slots },
				userId: p.userId,
			})),
		},
		{ inventoryId: 1, itemId: 1, preset: 1, slot: 1, userId: 1 }
	).lean();
	const randoms: { side: NameSlot; slot: string; userId: string }[] = [];
	for (const row of rows) {
		const side = SIDE_BY_SLOT.get(row.slot);
		if (!side) {
			continue;
		}
		const user = String(row.userId);
		if (row.itemId) {
			const tag = { copyId: row.inventoryId, itemId: String(row.itemId) };
			worn.set(user, { ...worn.get(user), [side]: tag });
		} else {
			randoms.push({ side, slot: rollId(row.preset ?? 0, side), userId: user });
		}
	}
	if (randoms.length === 0) {
		return { rolled, worn };
	}
	const rolls = await GameLoadoutRollModel.find(
		{
			$or: randoms.map((r) => ({
				slot: r.slot,
				userId: new mongoose.Types.ObjectId(r.userId),
			})),
		},
		{ inventoryId: 1, slot: 1, userId: 1 }
	).lean();
	const rowIds = rolls.map((r) => r.inventoryId).filter(Boolean);
	// As the game's loadout section: a roll counts while its copy is a favourite.
	const copies = await InventoryItemModel.find(
		{ _id: { $in: rowIds }, favourite: true },
		{ itemId: 1, userId: 1 }
	).lean();
	const copyById = new Map(copies.map((c) => [String(c._id), c]));
	for (const roll of rolls) {
		const copy = roll.inventoryId
			? copyById.get(String(roll.inventoryId))
			: undefined;
		const user = String(roll.userId);
		const side = randoms.find(
			(r) => r.userId === user && r.slot === roll.slot
		)?.side;
		// The rolled copy must still belong to the player.
		if (side && copy && String(copy.userId) === user) {
			const tag = { copyId: copy._id, itemId: String(copy.itemId) };
			worn.set(user, { ...worn.get(user), [side]: tag });
			rolled.add(`${user}:${side}`);
		}
	}
	return { rolled, worn };
}

/**
 * "<user>:<side>" → the look of the copy worn there, for the sides whose item
 * the user still owns: the picked or rolled copy, else ./worn-copy.ts chooses.
 */
async function shownLooks(worn: Worn): Promise<Map<string, TagLook>> {
	const looks = new Map<string, TagLook>();
	const sides = [...worn].flatMap(([user, tags]) =>
		SIDES.flatMap((side) => {
			const tag = tags[side];
			return tag ? [{ side, tag, user }] : [];
		})
	);
	if (sides.length === 0) {
		return looks;
	}
	const rows = await InventoryItemModel.find(
		{
			$or: sides.map(({ tag, user }) => ({
				itemId: new mongoose.Types.ObjectId(tag.itemId),
				userId: new mongoose.Types.ObjectId(user),
			})),
			...NOT_WRAPPED,
		},
		{ itemId: 1, paint: 1, styles: 1, userId: 1 }
	)
		.sort({ _id: 1 })
		.lean<TagCopy[]>();
	const held = Map.groupBy(
		rows,
		(row) => `${String(row.userId)}:${String(row.itemId)}`
	);
	for (const { side, tag, user } of sides) {
		const copy = wornCopyOf(
			held.get(`${user}:${tag.itemId}`) ?? [],
			tag.copyId
		);
		if (copy) {
			looks.set(`${user}:${side}`, lookOf(copy));
		}
	}
	return looks;
}

/**
 * Name tags of each player's active preset, keyed by user id string. Players
 * who wear none are absent. A tag shows only while the player owns the item
 * and it is still a name tag. The same item never shows on both sides: when
 * a "random" slot rolled the tag the other slot holds, the rolled side gives
 * way (titan-chat does the same, nametags.sp).
 */
export async function loadNameTags(
	owners: Iterable<NameTagOwner>
): Promise<Map<string, NameTags>> {
	const players = [...owners]
		.filter((o) => mongoose.Types.ObjectId.isValid(String(o.userId)))
		.map((o) => ({
			preset: presetOf(o.preset),
			userId: new mongoose.Types.ObjectId(String(o.userId)),
		}));
	const result = new Map<string, NameTags>();
	if (players.length === 0) {
		return result;
	}
	const { rolled, worn } = await wornItems(players);
	if (worn.size === 0) {
		return result;
	}
	const [looks, catalog] = await Promise.all([
		shownLooks(worn),
		storeCatalog(
			[...worn.values()].flatMap((sides) =>
				Object.values(sides).map((tag) => tag.itemId)
			)
		),
	]);
	for (const [user, sides] of worn) {
		const tag = (side: NameSlot): NameTag | null => {
			const item = catalog.get(sides[side]?.itemId ?? "");
			const look = looks.get(`${user}:${side}`);
			if (!(look && item?.type.includes("Name Tag"))) {
				return null;
			}
			const shown = lookedTag(tagFromItem(item), look);
			return shown.text ? shown : null;
		};
		let front = tag("front");
		let back = tag("back");
		if (front && back && sides.front?.itemId === sides.back?.itemId) {
			if (rolled.has(`${user}:front`)) {
				front = null;
			} else {
				back = null;
			}
		}
		if (front || back) {
			result.set(user, { back, front });
		}
	}
	return result;
}
