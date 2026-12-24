// Reading bundles (./mysteryboxes.ts makes, sells and withdraws them): the list
// of those for sale, each with its first items, and one bundle with all of them.
import {
	MYSTERYBOX_PREVIEW_ITEMS,
	type MysteryboxDetail,
	type Mysterybox as MysteryboxView,
} from "@hype/contracts/market";
import type { SearchedPage } from "@hype/contracts/pagination";
import { MysteryboxItemModel, MysteryboxModel } from "@hype/db";
import { createdIsoOf } from "@hype/db/lib/created-at";
import { cursorPage } from "@hype/db/lib/pagination";
import { Effect } from "effect";

import { fromPromise } from "../../lib/effect/promise";
import { runPromise } from "../../lib/effect/runtime";
import {
	LIST_SEARCH_MAX_TIME_MS,
	rowWordsFilter,
	searchWords,
	underSearchCap,
} from "../core/list-search";
import { peopleByWord } from "../core/list-search-people";
import { searchedRows } from "../core/list-search-total";

import {
	cursorFilterEffect,
	type Id,
	loadUserSummariesEffect,
	marketFail,
	type ObjectId,
	toObjectId,
	unknownUser,
} from "./common";
import { boxContents, boxesContents } from "./mysterybox-contents";

export interface BoxLean {
	_id: ObjectId;
	buyerId?: ObjectId | null;
	/** The seller agreed to show the items. Until then the bundle is paused. */
	contentsShown?: boolean | null;
	createdAt: Date;
	message?: string;
	name: string;
	price: number;
	sellerId: ObjectId;
	sellerSteamId?: string | null;
	status: string;
}

const isViewer = (id: Id | null | undefined, viewerId: Id | null): boolean =>
	Boolean(id) && viewerId !== null && String(id) === String(viewerId);

/**
 * Who sees what is in a bundle: everybody while it is for sale, then only its
 * seller and its buyer. A paused one is seen by its seller alone.
 */
const contentsVisible = (box: BoxLean, viewerId: Id | null): boolean =>
	(box.status === "active" && box.contentsShown === true) ||
	isViewer(box.sellerId, viewerId) ||
	isViewer(box.buyerId, viewerId);

const toBoxViews = Effect.fnUntraced(function* (
	docs: BoxLean[],
	viewerId: Id | null
) {
	const ids = docs.map((d) => d._id);
	const open = docs.filter((d) => contentsVisible(d, viewerId));
	const [users, counts, previews] = yield* Effect.all(
		[
			loadUserSummariesEffect(docs.map((d) => d.sellerId)),
			fromPromise(() =>
				MysteryboxItemModel.aggregate<{ _id: ObjectId; n: number }>([
					{ $match: { boxId: { $in: ids } } },
					{ $group: { _id: "$boxId", n: { $sum: 1 } } },
				])
			),
			boxesContents(
				open.map((d) => d._id),
				viewerId,
				MYSTERYBOX_PREVIEW_ITEMS
			),
		],
		{ concurrency: "unbounded" }
	);
	const countById = new Map(counts.map((c) => [String(c._id), c.n]));
	return docs.map(
		(d): MysteryboxView => ({
			contentsShown: d.contentsShown === true,
			createdAt: createdIsoOf(d),
			id: String(d._id),
			itemCount: countById.get(String(d._id)) ?? 0,
			message: d.message ?? "",
			name: d.name,
			preview: previews.get(String(d._id)) ?? [],
			price: d.price,
			seller: users.get(String(d.sellerId)) ?? unknownUser(d.sellerId),
			status: d.status,
		})
	);
});

/** Box fields a search reads (the seller's name and SteamID are matched apart). */
const BOX_SEARCH_FIELDS = ["name", "message"];

/**
 * load_mysteryboxes.php: bundles for sale, newest first (cursor on createdAt).
 * A paused bundle is in the list of its own seller only.
 * `q` keeps boxes with every word in the name, the message or the seller's
 * name or SteamID; the first page of a search also counts the matches.
 */
export const listMysteryboxesEffect = Effect.fn("market.listMysteryboxes")(
	function* (cursor?: string, limit = 24, q = "", viewerId: Id | null = null) {
		const after = yield* cursorFilterEffect(cursor, "createdAt", -1);
		const active: Record<string, unknown> = viewerId
			? {
					$or: [{ contentsShown: true }, { sellerId: toObjectId(viewerId) }],
					status: "active",
				}
			: { contentsShown: true, status: "active" };
		const words = searchWords(q);
		const { docs, total } = yield* fromPromise(() =>
			underSearchCap(words, async () => {
				// Unsold boxes are a small set: the regex and the sellers stay bounded.
				const sellers =
					words.length > 0
						? await MysteryboxModel.distinct("sellerId", active).maxTimeMS(
								LIST_SEARCH_MAX_TIME_MS
							)
						: [];
				const people = await peopleByWord(words, sellers, "userId");
				const match = {
					$and: [
						active,
						rowWordsFilter(words, {
							fields: BOX_SEARCH_FIELDS,
							people,
							peopleFields: ["sellerId"],
						}),
					],
				};
				return await searchedRows(words, cursor, {
					count: () =>
						MysteryboxModel.countDocuments(match).maxTimeMS(
							LIST_SEARCH_MAX_TIME_MS
						),
					rows: () =>
						MysteryboxModel.find({ $and: [match, after] })
							.sort([
								["createdAt", -1],
								["_id", -1],
							])
							.limit(limit + 1)
							.maxTimeMS(LIST_SEARCH_MAX_TIME_MS)
							.lean<BoxLean[]>(),
				});
			})
		);
		const page = cursorPage(docs, limit, (d) => ({
			id: d._id,
			v: d.createdAt,
		}));
		const boxes: SearchedPage<MysteryboxView> = {
			items: yield* toBoxViews(page.items, viewerId),
			nextCursor: page.nextCursor,
			...total,
		};
		return boxes;
	}
);

export const listMysteryboxes = (
	cursor?: string,
	limit = 24,
	q = "",
	viewerId: Id | null = null
): Promise<SearchedPage<MysteryboxView>> =>
	runPromise(listMysteryboxesEffect(cursor, limit, q, viewerId));

/** One bundle; `contents` is null for a viewer who may not see them. */
export const getMysteryboxEffect = Effect.fn("market.getMysterybox")(function* (
	boxId: Id,
	viewerId: Id | null
) {
	const box = yield* fromPromise(() =>
		MysteryboxModel.findById(toObjectId(boxId)).lean<BoxLean>()
	);
	if (!box) {
		return yield* marketFail(404, "NOT_FOUND", "Bundle not found.");
	}
	const [view] = yield* toBoxViews([box], viewerId);
	if (!view) {
		return yield* marketFail(404, "NOT_FOUND", "Bundle not found.");
	}
	const detail: MysteryboxDetail = {
		...view,
		contents: contentsVisible(box, viewerId)
			? yield* boxContents(box._id, viewerId)
			: null,
		isBuyer: isViewer(box.buyerId, viewerId),
	};
	return detail;
});

export const getMysterybox = (
	boxId: Id,
	viewerId: Id | null
): Promise<MysteryboxDetail> =>
	runPromise(getMysteryboxEffect(boxId, viewerId));
