// A trade while it is being written on the slot page: the items picked from
// the trader's backpack, what they want for them, their notes and their Steam
// trade offer link. No React here; the checks are the contract's own.

import {
	type CatalogItem,
	type DescribedItem,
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

/** So many of a catalog item; no quality or effect means any. */
export interface DraftItemWant {
	effect: { id: number; name: string } | null;
	item: CatalogItem;
	kind: "item";
	quality: Quality | null;
	quantity: number;
}
export type DraftWant = DraftItemWant | { kind: "offers"; text: string };

/** One of an item, as it is picked. */
export const oneOf = (item: CatalogItem): DraftItemWant => ({
	effect: null,
	item,
	kind: "item",
	quality: null,
	quantity: 1,
});

export interface TradeDraft {
	haves: readonly OwnedItem[];
	note: string;
	tradeOfferUrl: string;
	wants: readonly DraftWant[];
}

export const EMPTY_DRAFT: TradeDraft = {
	haves: [],
	note: "",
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

function specOf({ effect, item, quality }: DraftItemWant): ItemSpec {
	return {
		defindex: item.defindex,
		...(effect ? { effect: effect.id } : {}),
		...(quality ? { quality } : {}),
	};
}

function wantInput(want: DraftWant): WantInput {
	return want.kind === "item"
		? { kind: "item", quantity: want.quantity, spec: specOf(want) }
		: want;
}

/** A wanted item with the name and picture the board will give it. */
export function wantedItem(want: DraftItemWant): DescribedItem {
	const spec = specOf(want);
	return {
		classes: want.item.classes,
		iconUrl: want.item.iconUrl,
		name: specDisplayName(spec, want.item.name, want.effect?.name),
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
