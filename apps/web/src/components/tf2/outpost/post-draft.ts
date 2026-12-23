// A trade while it is being written on the slot page: the items picked from
// the trader's backpack, what they want for them, their notes and their Steam
// trade offer link. No React here; the checks are the contract's own.

import type { SkinChoice } from "@hype/contracts/tf2-items/look";
import type { Wear } from "@hype/contracts/tf2-items/skin";
import {
	type CatalogItem,
	canHaveEffect,
	type DescribedItem,
	effectKindOf,
	type ItemSpec,
	type ListingInput,
	listingInputSchema,
	MAX_LISTING_HAVES,
	MAX_LISTING_WANTS,
	type OwnedItem,
	type Quality,
	specDisplayName,
	type Want,
	type WantInput,
} from "@hype/contracts/tf2-trading";
import { DEFAULT_ASSET_BASE, iconUrl } from "@hype/tf-stage";

/** So many of a catalog item; no quality, skin, wear or effect means any. */
export interface DraftItemWant {
	effect: { id: number; name: string } | null;
	item: CatalogItem;
	kind: "item";
	quality: Quality | null;
	quantity: number;
	skin: Pick<SkinChoice, "id" | "name" | "picture"> | null;
	wear: Wear | null;
}
export type DraftWant = DraftItemWant | { kind: "offers"; text: string };

/** One of an item, as it is picked. */
export const oneOf = (item: CatalogItem): DraftItemWant => ({
	effect: null,
	item,
	kind: "item",
	quality: null,
	quantity: 1,
	skin: null,
	wear: null,
});

/** The want in another quality, without an effect it can't have in it. */
export function withQuality(
	want: DraftItemWant,
	quality: Quality | null
): DraftItemWant {
	const keeps = canHaveEffect(want.item.kind, quality ?? undefined);
	return { ...want, effect: keeps ? want.effect : null, quality };
}

/**
 * The want with an unusual effect: a hat or a taunt with one is always
 * Unusual, a skinned weapon can be Strange or Decorated too.
 */
export function withEffect(
	want: DraftItemWant,
	effect: DraftItemWant["effect"]
): DraftItemWant {
	const { item, quality } = want;
	const open =
		effectKindOf(item.kind) === "weapon" &&
		canHaveEffect(item.kind, quality ?? undefined);
	return { ...want, effect, quality: effect && !open ? "unusual" : quality };
}

export interface TradeDraft {
	haves: readonly OwnedItem[];
	note: string;
	/** Tell the activity feed about it (#1369). */
	shareToFeed: boolean;
	tradeOfferUrl: string;
	wants: readonly DraftWant[];
}

export const EMPTY_DRAFT: TradeDraft = {
	haves: [],
	note: "",
	shareToFeed: true,
	tradeOfferUrl: "",
	wants: [],
};

export const DRAFT_FIELDS = [
	"haves",
	"wants",
	"note",
	"tradeOfferUrl",
] as const;
export type DraftField = (typeof DRAFT_FIELDS)[number];
export type DraftProblems = Partial<Record<DraftField, string>>;

/** Slots a side shows: Outpost's eight, and eight more each time they fill. */
const SLOTS_PER_ROW = 8;
export const SIDE_MAX = { haves: MAX_LISTING_HAVES, wants: MAX_LISTING_WANTS };

export function slotCount(filled: number, max: number): number {
	const rows = Math.floor(filled / SLOTS_PER_ROW) + 1;
	return Math.min(max, rows * SLOTS_PER_ROW);
}

function specOf({
	effect,
	item,
	quality,
	skin,
	wear,
}: DraftItemWant): ItemSpec {
	return {
		defindex: item.defindex,
		...(effect ? { effect: effect.id } : {}),
		...(quality ? { quality } : {}),
		...(skin ? { skin: skin.id } : {}),
		...(wear ? { wear } : {}),
	};
}

function wantInput(want: DraftWant): WantInput {
	return want.kind === "item"
		? { kind: "item", quantity: want.quantity, spec: specOf(want) }
		: want;
}

/** A wanted item with the name and picture the board will give it. */
export function wantedItem(want: DraftItemWant): DescribedItem {
	const { effect, item, skin } = want;
	const spec = specOf(want);
	// A war paint's own name holds its skin.
	const skinName = item.kind === "warpaint" ? undefined : skin?.name;
	return {
		classes: item.classes,
		iconUrl: skin?.picture
			? iconUrl(DEFAULT_ASSET_BASE, skin.picture)
			: item.iconUrl,
		name: specDisplayName(spec, item.name, effect?.name, skinName),
		spec,
	};
}

/** A draft's want as the board will show it once posted. */
export function shownWant(want: DraftWant): Want {
	return want.kind === "item"
		? { item: wantedItem(want), kind: "item", quantity: want.quantity }
		: want;
}

/** Puts a want in the slot `at`, or adds it after the others. */
export function withWant(
	wants: readonly DraftWant[],
	want: DraftWant,
	at: number = wants.length
): readonly DraftWant[] {
	return [...wants.slice(0, at), want, ...wants.slice(at + 1)].slice(
		0,
		MAX_LISTING_WANTS
	);
}

const WORDS: Readonly<Record<DraftField, string>> = {
	haves: "Pick at least one item you have.",
	note: "These notes can't be posted.",
	tradeOfferUrl:
		"Paste your Steam trade offer link, exactly as Steam shows it.",
	wants: "Pick at least one thing you want.",
};

/** The input the board takes, or what is wrong with each part of the draft. */
export function checkDraft(
	draft: TradeDraft
): { input: ListingInput } | { problems: DraftProblems } {
	const checked = listingInputSchema.safeParse({
		haves: draft.haves.map((item) => item.assetId),
		...(draft.note.trim() ? { note: draft.note } : {}),
		...(draft.shareToFeed ? {} : { shareToFeed: false }),
		tradeOfferUrl: draft.tradeOfferUrl,
		wants: draft.wants.map(wantInput),
	});
	if (checked.success) {
		return { input: checked.data };
	}
	const problems: DraftProblems = {};
	for (const issue of checked.error.issues) {
		const field = DRAFT_FIELDS.find((known) => known === issue.path[0]);
		if (!field || problems[field]) {
			continue;
		}
		// The offer rule says in its own words what it refused.
		problems[field] =
			issue.code === "custom" && field !== "tradeOfferUrl"
				? issue.message
				: WORDS[field];
	}
	return { problems };
}
