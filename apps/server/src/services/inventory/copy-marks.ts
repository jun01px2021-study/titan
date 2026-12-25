// What the inventory list and the inspect view show on one copy besides its
// definition: its gift origin ("Gifted by <player>", ./item-gifts.ts) and,
// for a Gift Wrap present (#1351), who wrapped it; and the serial that links
// it to its history page (#1402); the paint of a painted name tag or title
// (#1357); the size of a resized title (#1676); the effect of an Unusual title
// or pet (#1449, #1949); the wear of a kept MvM weapon (#1599); whose head a Bounty Head is
// (#52, ../bounty-heads/view.ts); its styles (#1678, ./style-view.ts); and the
// name and the line its owner wrote on it (#1358, ./item-tags.ts), and the
// kills of a Strange copy (#316, ./strange.ts), what pet it is (#1608) and
// whether it is Shiny (#313, ./shiny.ts).
// Read side only; wrapping and unwrapping are in ./gift-wrap.ts, painting in
// ./paint.ts, resizing in ./title-size.ts, picking a style in ./item-styles.ts.
import {
	GIFT_WRAP_FUNCTION,
	type ItemWrapView,
} from "@hype/contracts/gift-wrap";
import type { ItemCopyView } from "@hype/contracts/item-copy";
import type { ItemPaintView } from "@hype/contracts/item-paint";
import type { ItemStylesView } from "@hype/contracts/item-styles";
import type { PetCopy } from "@hype/contracts/pets";
import { petCopyView } from "@hype/contracts/pets/copy-view";
import type { StrangeView } from "@hype/contracts/strange";
import {
	shownTitleSize,
	TITLE_SIZE_NORMAL,
	type TitleSizeView,
} from "@hype/contracts/title-size";
import { unusualView } from "@hype/contracts/unusual-effect-list";
import { weaponWear } from "@hype/contracts/weapon-wear";
import type { mongoose } from "@hype/db";

import { bountyHeadViews, type StoredBountyHead } from "../bounty-heads/view";
import type { HistoryViewer } from "./history-players";
import { giftViews, type OriginRead } from "./item-gifts";
import { shownLevel } from "./levels";
import { isRandomWeapon } from "./random-weapons/source";
import { shinyMark } from "./shiny";
import { copyStyles, type StyledItem } from "./style-view";

type Id = string | mongoose.Types.ObjectId;

/** `InventoryItem.wrap` as read back. */
export interface WrapRead {
	at: Date | string;
	by: Id;
}

/** `InventoryItem.paint` as read back. */
export interface PaintRead {
	at?: Date | string | null;
	key: string;
	spec: string;
}

/** `InventoryItem.titleSize` as read back. */
export interface TitleSizeRead {
	at?: Date | string | null;
	percent: number;
}

/** `InventoryItem.customName` and `customText` as read back (#1358). */
export interface ItemTagRead {
	at?: Date | string | null;
	text: string;
}

/** `InventoryItem.strange` as read back (#316). */
export interface StrangeRead {
	at?: Date | string | null;
	kills?: number | null;
}

/** The part of `InventoryItem.weapon` its wear and rolled name are read from. */
export interface WeaponRead {
	durability?: number | null;
	maxDurability?: number | null;
	source: string;
	title?: string | null;
}

/** The per-copy fields a mark is read from. */
export interface MarkRead {
	bountyHead?: StoredBountyHead | null;
	customName?: ItemTagRead | null;
	customText?: ItemTagRead | null;
	level?: number | null;
	opensAt?: Date | string | null;
	origin?: OriginRead | null;
	paint?: PaintRead | null;
	/** The pet it is (#1608). */
	pet?: PetCopy | null;
	serial?: number | null;
	/** A Shiny copy (#313). */
	shiny?: boolean | null;
	/** The count of a Strange copy (#316). */
	strange?: StrangeRead | null;
	/** The styles that are on (#1678). */
	styles?: string[] | null;
	/** A Title Resizer's size (#1676). */
	titleSize?: TitleSizeRead | null;
	/** Unusual effect id (#1449). */
	unusual?: number | null;
	/** Who has the copy now: without it a present hides what is inside. */
	userId?: Id;
	/** A kept MvM weapon (#1348). */
	weapon?: WeaponRead | null;
	wrap?: WrapRead | null;
}

/** The stored fields a mark is read from, as a query's projection. */
export const MARK_FIELDS = {
	bountyHead: 1,
	customName: 1,
	customText: 1,
	level: 1,
	opensAt: 1,
	origin: 1,
	paint: 1,
	pet: 1,
	serial: 1,
	shiny: 1,
	strange: 1,
	styles: 1,
	titleSize: 1,
	unusual: 1,
	userId: 1,
	"weapon.durability": 1,
	"weapon.maxDurability": 1,
	"weapon.source": 1,
	"weapon.title": 1,
	wrap: 1,
} as const;

/** The marks of one copy as the API sends them. */
export type CopyMarks = ItemCopyView;

/**
 * The API view of each copy's wrap, in order (null where it is no present).
 * The wrapper is named like a gift giver (./item-gifts.ts): hidden when their
 * profile or inventory is private. `self` is true only for the player who
 * wrapped it and still has it: everyone else, the owner's visitors and the
 * wrapper once it is sent (#1778) too, sees the present.
 */
export async function wrapViews(
	rows: readonly Pick<MarkRead, "userId" | "wrap">[],
	viewer: HistoryViewer | null
): Promise<(ItemWrapView | null)[]> {
	if (!rows.some((r) => r.wrap)) {
		return rows.map(() => null);
	}
	const givers = await giftViews(
		rows.map((r) =>
			r.wrap
				? { at: r.wrap.at, giverId: String(r.wrap.by), kind: "gift" }
				: null
		),
		viewer
	);
	return rows.map((r, i) =>
		r.wrap
			? {
					at: new Date(r.wrap.at).toISOString(),
					by: givers[i]?.giver ?? null,
					self:
						viewer !== null &&
						String(r.wrap.by) === String(viewer.id) &&
						String(r.userId) === String(viewer.id),
				}
			: null
	);
}

/** The API view of a copy's paint (null when it is not painted). */
export const paintView = (
	paint: PaintRead | null | undefined
): ItemPaintView | null =>
	paint?.key && paint.spec
		? {
				at: new Date(paint.at ?? 0).toISOString(),
				key: paint.key,
				spec: paint.spec,
			}
		: null;

/** The API view of a title copy's size (null at the normal size). */
export const titleSizeView = (
	size: TitleSizeRead | null | undefined
): TitleSizeView | null => {
	const percent = shownTitleSize(size?.percent);
	return size && percent !== TITLE_SIZE_NORMAL
		? { at: new Date(size.at ?? 0).toISOString(), percent }
		: null;
};

/** The text its owner wrote on a copy (null when there is none). */
export const tagText = (tag: ItemTagRead | null | undefined): string | null =>
	tag?.text || null;

/** The count of a Strange copy (null when it is not Strange). */
export const strangeView = (
	strange: StrangeRead | null | undefined
): StrangeView | null => (strange ? { kills: strange.kills ?? 0 } : null);

/** The name a weapon with random stats was rolled (#1838); null for any other copy. */
export const rolledName = (
	weapon: Pick<WeaponRead, "source" | "title"> | null | undefined
): string | null =>
	weapon && isRandomWeapon(weapon) ? weapon.title || null : null;

/**
 * `item` under the name its copy was rolled. Only the fields it has are
 * replaced, so its shape stays.
 */
export function withRolledName<T extends object>(
	item: T,
	marks: Pick<CopyMarks, "weaponName"> | null | undefined
): T {
	if (!(marks?.weaponName && "name" in item)) {
		return item;
	}
	return {
		...item,
		...("colouredName" in item ? { colouredName: undefined } : {}),
		name: marks.weaponName,
	};
}

/**
 * What its owner put on one copy, the name it was rolled, Shiny and the pet it is,
 * all named: null when there is nothing.
 */
export const ownWords = (marks: CopyMarks | undefined) => ({
	customName: marks?.customName ?? null,
	customText: marks?.customText ?? null,
	opensAt: marks?.opensAt ?? null,
	pet: marks?.pet ?? null,
	...shinyMark(marks?.shiny),
	strange: marks?.strange ?? null,
	weaponName: marks?.weaponName ?? null,
});

/** Whose copies `copyMarks` reads and what each is a copy of: its styles. */
export interface StyledRows {
	/** The definition of each row, in the order of the rows. */
	items: readonly StyledItem[];
	/** The owner of all rows, or of each row. */
	ownerId: Id | readonly Id[];
}

/** The styles of each copy; a wrapped present has none until it is opened. */
async function rowStyles(
	rows: readonly MarkRead[],
	styled: StyledRows,
	viewer: HistoryViewer | null
): Promise<(ItemStylesView | null)[]> {
	const { ownerId } = styled;
	// A list may hold the copies of several players (a market page).
	const byOwner = new Map<string, number[]>();
	rows.forEach((_, i) => {
		const owner = String(Array.isArray(ownerId) ? ownerId[i] : ownerId);
		const places = byOwner.get(owner) ?? [];
		places.push(i);
		byOwner.set(owner, places);
	});
	const views: (ItemStylesView | null)[] = rows.map(() => null);
	await Promise.all(
		[...byOwner].map(async ([owner, places]) => {
			const styles = await copyStyles(
				places.map((i) => {
					const copy = rows[i] ?? {};
					return {
						copy: copy.wrap ? {} : copy,
						item: copy.wrap ? {} : (styled.items[i] ?? {}),
					};
				}),
				owner,
				viewer !== null && String(viewer.id) === owner
			);
			places.forEach((place, i) => {
				views[place] = styles[i] ?? null;
			});
		})
	);
	return views;
}

/** The styles of a copy, and the key of the title it is a copy of. */
const styleMarks = (
	item: StyledItem | undefined,
	styles: ItemStylesView | null | undefined
): Pick<CopyMarks, "styles" | "titleKey"> => ({
	styles: styles ?? null,
	...(item?.titleKey ? { titleKey: item.titleKey } : {}),
});

/** A present hides what is inside, its paint, size, effect, pet and own words too. */
const HIDDEN = {
	customName: null,
	customText: null,
	gift: null,
	head: null,
	level: null,
	opensAt: null,
	paint: null,
	pet: null,
	serial: null,
	strange: null,
	titleSize: null,
	unusual: null,
	weaponName: null,
	wear: null,
} satisfies CopyMarks;

/**
 * Gift origin, level, paint, serial, styles, title size, Unusual effect, weapon
 * wear and Gift Wrap of each copy, in order, as `viewer` sees them. A present
 * someone else wrapped has no serial: its history page names the item inside.
 * `styled` is left out when a row stands for several copies: styles are of one
 * copy.
 */
export async function copyMarks(
	rows: readonly MarkRead[],
	viewer: HistoryViewer | null,
	styled: StyledRows | null = null
): Promise<CopyMarks[]> {
	const [gifts, wraps, heads, styles] = await Promise.all([
		giftViews(
			rows.map((r) => r.origin),
			viewer
		),
		wrapViews(rows, viewer),
		bountyHeadViews(rows.map((r) => r.bountyHead)),
		styled ? rowStyles(rows, styled, viewer) : [],
	]);
	return rows.map((row, i) => {
		const wrap = wraps[i] ?? null;
		if (wrap !== null && !wrap.self) {
			return { ...HIDDEN, ...styleMarks(undefined, styles[i]), wrap };
		}
		return {
			customName: tagText(row.customName),
			customText: tagText(row.customText),
			gift: gifts[i] ?? null,
			head: heads[i] ?? null,
			level: shownLevel(row.level, styled?.items[i]?.type),
			opensAt:
				styled && row.opensAt ? new Date(row.opensAt).toISOString() : null,
			paint: paintView(row.paint),
			// A row that stands for several copies is no one pet.
			pet: styled ? petCopyView(row.pet, Boolean(row.unusual)) : null,
			serial: row.serial ?? null,
			...shinyMark(row.shiny),
			strange: strangeView(row.strange),
			...styleMarks(styled?.items[i], styles[i]),
			titleSize: titleSizeView(row.titleSize),
			unusual: unusualView(row.unusual),
			// A row that stands for several copies has the name of the item.
			weaponName: styled ? rolledName(row.weapon) : null,
			wear: row.weapon ? weaponWear(row.weapon) : null,
			wrap,
		};
	});
}

/** Only the marks a copy has: the list leaves the others out. */
export const shownMarks = (marks: CopyMarks | undefined): CopyMarks => ({
	...(marks?.customName ? { customName: marks.customName } : {}),
	...(marks?.customText ? { customText: marks.customText } : {}),
	...(marks?.gift ? { gift: marks.gift } : {}),
	...(marks?.head ? { head: marks.head } : {}),
	...(marks?.level ? { level: marks.level } : {}),
	...(marks?.opensAt ? { opensAt: marks.opensAt } : {}),
	...(marks?.paint ? { paint: marks.paint } : {}),
	...(marks?.pet ? { pet: marks.pet } : {}),
	...(marks?.serial ? { serial: marks.serial } : {}),
	...shinyMark(marks?.shiny),
	...(marks?.strange ? { strange: marks.strange } : {}),
	...(marks?.styles ? { styles: marks.styles } : {}),
	...(marks?.titleKey ? { titleKey: marks.titleKey } : {}),
	...(marks?.titleSize ? { titleSize: marks.titleSize } : {}),
	...(marks?.unusual ? { unusual: marks.unusual } : {}),
	...(marks?.weaponName ? { weaponName: marks.weaponName } : {}),
	...(marks?.wear ? { wear: marks.wear } : {}),
	...(marks?.wrap ? { wrap: marks.wrap } : {}),
});

/**
 * The Gift Wrap is used on another item: from that item's window, or from its
 * own (#2060), where a card picks the item. So its inspect view has no main
 * button.
 */
export const isGiftWrap = (view: { function: string }): boolean =>
	view.function === GIFT_WRAP_FUNCTION;
