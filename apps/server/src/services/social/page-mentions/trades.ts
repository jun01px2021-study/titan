// Trade posts, Outpost listings and loadouts in a text (#1757): what is given
// for what, and until when. A card never has a player's trade offer link, and
// a loadout is only there while its owner shares it with everybody.
import { plainPlayerName, plainText } from "@hype/contracts/colour-codes";
import type { TradePost } from "@hype/contracts/trade-posts";
import {
	Tf2CreationModel,
	type Tf2ListingDoc,
	Tf2ListingModel,
	TradePostModel,
} from "@hype/db";
import { isObjectIdString } from "@hype/db/lib/text";

import { nameSearch } from "../../core/search-names";
import { loadUserCards } from "../../core/user-cards";
import { hasSummary, wantsSummary } from "../../market/trade-post-text";
import { type PostLean, toPostViews } from "../../market/trade-post-views";
import {
	asFilter,
	isLive,
	LIVE_FILTER,
} from "../../tf2/trading/posts/post-store";
import {
	cardOf,
	count,
	type PageBody,
	type PageSource,
	searchIn,
	toFind,
} from "./source";

const HAS_LENGTH = 60;

const by = (name: string | null | undefined) => {
	const plain = plainPlayerName(name);
	return plain ? [{ label: "By", value: plain }] : [];
};

/* ------------------------------- trade posts ------------------------------ */

const TRADE_WORDS: Readonly<Record<TradePost["status"], string>> = {
	closed: "Closed",
	open: "",
	traded: "Traded",
};

function tradeBody(post: TradePost): PageBody {
	const items = post.has.items.flatMap(({ item }) => (item ? [item] : []));
	const given = hasSummary(
		items.map((item) => item.name),
		post.has.credits,
		post.has.gems,
		HAS_LENGTH
	);
	const asked = wantsSummary(
		post.wants.map(({ amount, item, kind }) => ({
			amount,
			kind,
			name: item?.name ?? null,
		}))
	);
	const [top] = items;
	const status = TRADE_WORDS[post.status];
	return cardOf({
		facts: [
			...(status ? [{ label: "Status", value: status }] : []),
			...by(post.user.name),
		],
		item: top
			? {
					fn: top.effect ?? "",
					id: top.id,
					image: top.image,
					name: top.name,
					quality: top.quality,
					type: top.type,
				}
			: null,
		time: post.status === "open" ? { at: post.expiresAt, label: "Ends" } : null,
		title: `${given} for ${asked}`,
	});
}

export const tradePages: PageSource = {
	cards: async (refs, { userId }) => {
		const rows = await TradePostModel.find({
			$or: [
				{ _id: { $in: refs.filter((ref) => isObjectIdString(ref)) } },
				{ code: { $in: refs } },
			],
			// What staff took off the board is not shown around either.
			closedReason: { $ne: "staff" },
		}).lean<PostLean[]>();
		const posts = await toPostViews(rows, userId);
		return new Map(
			posts.flatMap((post): [string, PageBody][] => {
				const body = tradeBody(post);
				return [
					[post.id, body],
					[post.code, body],
				];
			})
		);
	},
	search: searchIn("trade", "trades"),
};

/* ----------------------------- Outpost listings --------------------------- */

type ListingRow = Pick<
	Tf2ListingDoc,
	"_id" | "haves" | "ownerId" | "status" | "wants"
>;

const LISTING_FIELDS = "haves ownerId status wants";
/** Listings the picker looks through, the last bumped first. */
const LISTINGS_MAX = 500;

const listingWants = ({ wants }: ListingRow) =>
	wants.map((want) => ({
		kind: want.kind,
		name: want.kind === "item" ? want.item.name : null,
	}));

const listingTitle = (row: ListingRow): string =>
	`${hasSummary(
		row.haves.map((item) => item.name),
		0,
		0,
		HAS_LENGTH
	)} for ${wantsSummary(listingWants(row))}`;

const findListings = nameSearch({
	cost: 0,
	key: "outpost",
	load: async () => {
		const rows = await Tf2ListingModel.find(
			asFilter<Tf2ListingDoc>({
				hidden: false,
				kind: "listing",
				status: LIVE_FILTER,
			})
		)
			.sort({ bumpedAt: -1 })
			.limit(LISTINGS_MAX)
			.select(LISTING_FIELDS)
			.lean<ListingRow[]>();
		return rows.map((row) => ({
			href: `/outpost/${String(row._id)}`,
			id: String(row._id),
			image: row.haves[0]?.iconUrl,
			keywords: [
				...row.haves.map((item) => item.name),
				...listingWants(row).flatMap(({ name }) => name ?? []),
			],
			name: listingTitle(row),
		}));
	},
	ttlMs: 60_000,
});

export const outpostPages: PageSource = {
	cards: async (refs) => {
		const rows = await Tf2ListingModel.find(
			asFilter<Tf2ListingDoc>({
				_id: { $in: [...refs] },
				hidden: false,
				kind: "listing",
			})
		)
			.select(LISTING_FIELDS)
			.lean<ListingRow[]>();
		const owners = await loadUserCards(rows.map((row) => row.ownerId));
		return new Map(
			rows.map((row): [string, PageBody] => [
				String(row._id),
				cardOf({
					facts: [
						{ label: "Status", value: isLive(row) ? "Open" : "Closed" },
						...by(owners.get(String(row.ownerId))?.name),
					],
					image: row.haves[0]?.iconUrl || null,
					title: listingTitle(row),
				}),
			])
		);
	},
	search: async (q, _viewer, limit) =>
		(await findListings(q, limit)).map(toFind),
};

/* --------------------------------- loadouts ------------------------------- */

interface LoadoutRow {
	name: string;
	payload?: { class?: string } | null;
	saveCount?: number | null;
	slug: string;
	userId: Tf2ListingDoc["ownerId"];
}

const LOADOUT_FIELDS = {
	name: 1,
	"payload.class": 1,
	saveCount: 1,
	slug: 1,
	userId: 1,
} as const;
/** Loadouts the picker looks through, the most saved first. */
const LOADOUTS_MAX = 2000;

const className = ({ payload }: LoadoutRow): string => {
	const id = payload?.class ?? "";
	return id.charAt(0).toUpperCase() + id.slice(1);
};

const findLoadouts = nameSearch({
	cost: 0,
	key: "loadouts",
	load: async () => {
		const rows = await Tf2CreationModel.find({
			kind: "loadout",
			visibility: "public",
		})
			.sort({ saveCount: -1 })
			.limit(LOADOUTS_MAX)
			.select(LOADOUT_FIELDS)
			.lean<LoadoutRow[]>();
		return rows.map((row) => ({
			description: className(row),
			href: `/loadout/builder?l=${row.slug}`,
			id: row.slug,
			keywords: [className(row)],
			name: plainText(row.name),
		}));
	},
	ttlMs: 60_000,
});

export const loadoutPages: PageSource = {
	cards: async (refs) => {
		const rows = await Tf2CreationModel.find({
			kind: "loadout",
			slug: { $in: refs },
			visibility: "public",
		})
			.select(LOADOUT_FIELDS)
			.lean<LoadoutRow[]>();
		const owners = await loadUserCards(rows.map((row) => row.userId));
		return new Map(
			rows.map((row): [string, PageBody] => {
				const wears = className(row);
				return [
					row.slug,
					cardOf({
						facts: [
							...(wears ? [{ label: "Class", value: wears }] : []),
							...by(owners.get(String(row.userId))?.name),
							{ label: "Saves", value: count(row.saveCount ?? 0) },
						],
						title: plainText(row.name),
					}),
				];
			})
		);
	},
	search: async (q, _viewer, limit) =>
		(await findLoadouts(q, limit)).map(toFind),
};
