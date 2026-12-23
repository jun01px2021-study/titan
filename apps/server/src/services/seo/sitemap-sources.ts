// The sitemap's smaller collections, each read whole (ids and dates only, in
// `_id` order) and paged in memory: every one is far below 10,000 rows, and
// the page count, the page and its newest date then come from one read.
// Each listing keeps out what its page hides or marks noindex, and builds the
// id the page's canonical URL is made of.
import type { SitemapCollection } from "@hype/contracts/seo-sitemap";
import {
	CalendarPostModel,
	CampaignModel,
	EventModel,
	ForumCategoryModel,
	ForumThreadModel,
	GameServerModel,
	GuildModel,
	HelpArticleModel,
	HelpCategoryModel,
	MapEntryModel,
	PlayerContractModel,
	StoreItemModel,
	VoteModel,
	WorkshopCollectionModel,
	WorkshopSubmissionModel,
} from "@hype/db";
import type { Types } from "mongoose";

import { mapKey } from "../maps/keys";
import { loadLibrary } from "../maps/list-sources";
import { LISTED_SERVERS } from "../servers/servers-live";
import { newestDate } from "./sitemap-dates";

/** One listed page before paging: its URL id and last change. */
export interface SourceRow {
	id: string;
	lastModified: Date;
}

export type SmallCollection = Exclude<SitemapCollection, "profiles">;

interface Dated {
	_id: Types.ObjectId;
	createdAt?: Date | null;
	updatedAt?: Date | null;
}

/** Soft-deleted rows read `deleted: true`; old rows may lack the field. */
const NOT_DELETED = { $in: [false, null] };

/** Last change of a row from the given dates, else its timestamps. */
const changed = (row: Dated, ...dates: (Date | null | undefined)[]): Date =>
	newestDate(...dates, row.updatedAt) ??
	row.createdAt ??
	row._id.getTimestamp();

const byId = (row: Dated): SourceRow => ({
	id: String(row._id),
	lastModified: changed(row),
});

const TIMESTAMPS = { createdAt: 1, updatedAt: 1 } as const;

async function forumThreads(): Promise<SourceRow[]> {
	const rows = await ForumThreadModel.find(
		{ deleted: 0 },
		{ createdAt: 1, editedAt: 1, lastActivityAt: 1 }
	)
		.sort({ _id: 1 })
		.lean<(Dated & { editedAt?: Date; lastActivityAt?: Date })[]>();
	return rows.map((r) => ({
		id: String(r._id),
		lastModified:
			newestDate(r.lastActivityAt, r.editedAt) ??
			r.createdAt ??
			r._id.getTimestamp(),
	}));
}

/** Categories that tag a visible thread; the newest activity among them. */
async function forumCategories(): Promise<SourceRow[]> {
	const [categories, activity] = await Promise.all([
		ForumCategoryModel.find({}, { _id: 1 })
			.sort({ _id: 1 })
			.lean<{ _id: Types.ObjectId }[]>(),
		ForumThreadModel.aggregate<{ _id: Types.ObjectId; at: Date }>([
			{ $match: { deleted: 0 } },
			{ $project: { at: "$lastActivityAt", tagIds: 1 } },
			{ $unwind: "$tagIds" },
			{ $group: { _id: "$tagIds", at: { $max: "$at" } } },
		]),
	]);
	const newest = new Map(activity.map((a) => [String(a._id), a.at]));
	return categories.flatMap((c) => {
		const at = newest.get(String(c._id));
		return at ? [{ id: String(c._id), lastModified: at }] : [];
	});
}

/** Store items the market lists (unmarketable ones are not for sale). */
async function items(): Promise<SourceRow[]> {
	const rows = await StoreItemModel.find(
		{ isMarketable: { $ne: false } },
		TIMESTAMPS
	)
		.sort({ _id: 1 })
		.lean<Dated[]>();
	return rows.map(byId);
}

/** Servers the browser shows (a disabled one is hidden). */
async function servers(): Promise<SourceRow[]> {
	const rows = await GameServerModel.find(LISTED_SERVERS, {
		...TIMESTAMPS,
		lastHeartbeatAt: 1,
	})
		.sort({ _id: 1 })
		.lean<(Dated & { lastHeartbeatAt?: Date | null })[]>();
	return rows.map((r) => ({
		id: String(r._id),
		lastModified: changed(r, r.lastHeartbeatAt),
	}));
}

/** Enabled battle passes by slug; one changes again when it starts. */
async function battlepasses(): Promise<SourceRow[]> {
	const now = new Date();
	const rows = await CampaignModel.find(
		{ enabled: true },
		{ ...TIMESTAMPS, slug: 1, startsAt: 1 }
	)
		.sort({ _id: 1 })
		.lean<(Dated & { slug?: string | null; startsAt?: Date | null })[]>();
	return rows.flatMap((r) =>
		r.slug
			? [
					{
						id: r.slug,
						lastModified: changed(
							r,
							r.startsAt && r.startsAt <= now ? r.startsAt : null
						),
					},
				]
			: []
	);
}

/**
 * Every map with a page: the library (one per name, the newest row) and
 * the map database's records, by the name the map cards link to.
 */
async function maps(): Promise<SourceRow[]> {
	const [library, entries] = await Promise.all([
		loadLibrary(),
		MapEntryModel.find({}, { ...TIMESTAMPS, name: 1 })
			.sort({ _id: 1 })
			.lean<(Dated & { name: string })[]>(),
	]);
	const byKey = new Map<string, SourceRow>();
	for (const map of library) {
		byKey.set(mapKey(map.name), { id: map.name, lastModified: map.addedAt });
	}
	for (const entry of entries) {
		const key = mapKey(entry.name);
		const known = byKey.get(key);
		const at = changed(entry);
		if (known) {
			known.lastModified = newestDate(known.lastModified, at) ?? at;
		} else if (key) {
			byKey.set(key, { id: entry.name, lastModified: at });
		}
	}
	return [...byKey.values()].sort((a, b) => (a.id < b.id ? -1 : 1));
}

/** Guilds by tag. */
async function guilds(): Promise<SourceRow[]> {
	const rows = await GuildModel.find({}, { ...TIMESTAMPS, tag: 1 })
		.sort({ _id: 1 })
		.lean<(Dated & { tag: string })[]>();
	return rows.map((r) => ({ id: r.tag, lastModified: changed(r) }));
}

async function workshop(): Promise<SourceRow[]> {
	const rows = await WorkshopSubmissionModel.find(
		{ deleted: NOT_DELETED },
		TIMESTAMPS
	)
		.sort({ _id: 1 })
		.lean<Dated[]>();
	return rows.map(byId);
}

/** Public collections (an unlisted one is noindex). */
async function workshopCollections(): Promise<SourceRow[]> {
	const rows = await WorkshopCollectionModel.find(
		{ deleted: NOT_DELETED, visibility: "public" },
		TIMESTAMPS
	)
		.sort({ _id: 1 })
		.lean<Dated[]>();
	return rows.map(byId);
}

/** Player contracts past review (pending ones are their author's alone). */
async function workshopContracts(): Promise<SourceRow[]> {
	const rows = await PlayerContractModel.find(
		{ status: { $in: ["live", "ended"] } },
		TIMESTAMPS
	)
		.sort({ _id: 1 })
		.lean<Dated[]>();
	return rows.map(byId);
}

async function votes(): Promise<SourceRow[]> {
	const rows = await VoteModel.find({ deleted: NOT_DELETED }, TIMESTAMPS)
		.sort({ _id: 1 })
		.lean<Dated[]>();
	return rows.map(byId);
}

/** Published articles by number, changed when last edited. */
async function helpArticles(): Promise<SourceRow[]> {
	const rows = await HelpArticleModel.find(
		{ status: "published" },
		{ editedAt: 1, number: 1 }
	)
		.sort({ number: 1 })
		.lean<{ _id: Types.ObjectId; editedAt?: Date | null; number: number }[]>();
	return rows.map((r) => ({
		id: String(r.number),
		lastModified: r.editedAt ?? r._id.getTimestamp(),
	}));
}

/**
 * Help topics with a published article: each category by id, and "general"
 * for articles in none; changed with their newest article.
 */
async function helpTopics(): Promise<SourceRow[]> {
	const [categories, newest] = await Promise.all([
		HelpCategoryModel.find({}, { _id: 1 }).lean<{ _id: Types.ObjectId }[]>(),
		HelpArticleModel.aggregate<{ _id: Types.ObjectId | null; at: Date }>([
			{ $match: { status: "published" } },
			{ $group: { _id: "$categoryId", at: { $max: "$editedAt" } } },
		]),
	]);
	const known = new Set(categories.map((c) => String(c._id)));
	const rows: SourceRow[] = [];
	for (const topic of newest) {
		if (topic._id === null) {
			rows.push({ id: "general", lastModified: topic.at });
		} else if (known.has(String(topic._id))) {
			rows.push({ id: String(topic._id), lastModified: topic.at });
		}
	}
	return rows.sort((a, b) => (a.id < b.id ? -1 : 1));
}

/**
 * Approved events, the root of each series only: an occurrence's page shows
 * the same event as its root.
 */
async function events(): Promise<SourceRow[]> {
	const rows = await EventModel.find(
		{ deleted: NOT_DELETED, parentId: null, pending: NOT_DELETED },
		TIMESTAMPS
	)
		.sort({ _id: 1 })
		.lean<Dated[]>();
	return rows.map(byId);
}

async function calendar(): Promise<SourceRow[]> {
	const rows = await CalendarPostModel.find(
		{ visible: true },
		{ ...TIMESTAMPS, publishedAt: 1 }
	)
		.sort({ _id: 1 })
		.lean<(Dated & { publishedAt?: Date | null })[]>();
	return rows.map((r) => ({
		id: String(r._id),
		lastModified: changed(r, r.publishedAt),
	}));
}

/** The reader of every collection but the profiles (./sitemap-profiles). */
export const SMALL_SOURCES: Readonly<
	Record<SmallCollection, () => Promise<SourceRow[]>>
> = {
	battlepasses,
	calendar,
	events,
	"forum-categories": forumCategories,
	"forum-threads": forumThreads,
	guilds,
	"help-articles": helpArticles,
	"help-topics": helpTopics,
	items,
	maps,
	servers,
	votes,
	workshop,
	"workshop-collections": workshopCollections,
	"workshop-contracts": workshopContracts,
};
