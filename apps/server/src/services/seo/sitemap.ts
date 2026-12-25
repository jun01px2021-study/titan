// The sitemap listings (routes/seo.ts): which pages every collection has, and
// one page of one collection. Reads are shared per process for a while (the
// same for everybody), on top of the HTTP caching of the route.
import {
	type SeoSitemapChunk,
	type SeoSitemapIndex,
	type SeoSitemapPage,
	SITEMAP_COLLECTIONS,
	SITEMAP_PAGE_SIZE,
	type SitemapCollection,
} from "@hype/contracts/seo-sitemap";

import { cached } from "../stats/cache";
import { oneAtATime } from "./one-at-a-time";
import { newestDate } from "./sitemap-dates";
import {
	newestProfileChange,
	profilePage,
	profilePages,
} from "./sitemap-profiles";
import {
	SMALL_SOURCES,
	type SmallCollection,
	type SourceRow,
} from "./sitemap-sources";

/** How long a listing read is reused in this process. */
export const SITEMAP_TTL_MS = 10 * 60_000;
/** Profile pages cost a few reads over 10,000 profiles each: kept longer. */
export const PROFILE_PAGE_TTL_MS = 60 * 60_000;

const CACHE_PREFIX = "seo-sitemap:";

/** Profile pages are built one after the other, however many are asked for. */
const buildProfilePage = oneAtATime();

const small = (type: SmallCollection): Promise<SourceRow[]> =>
	cached(`${CACHE_PREFIX}${type}`, SITEMAP_TTL_MS, SMALL_SOURCES[type]);

function smallChunks(
	type: SmallCollection,
	rows: readonly SourceRow[]
): SeoSitemapChunk[] {
	const chunks: SeoSitemapChunk[] = [];
	for (let start = 0; start < rows.length; start += SITEMAP_PAGE_SIZE) {
		const slice = rows.slice(start, start + SITEMAP_PAGE_SIZE);
		const newest = newestDate(...slice.map((r) => r.lastModified));
		if (newest) {
			chunks.push({
				lastModified: newest.toISOString(),
				page: start / SITEMAP_PAGE_SIZE + 1,
				type,
			});
		}
	}
	return chunks;
}

async function profileChunks(): Promise<SeoSitemapChunk[]> {
	const [pages, newest] = await Promise.all([
		profilePages(),
		newestProfileChange(),
	]);
	if (!newest) {
		return [];
	}
	return Array.from({ length: pages }, (_, i) => ({
		lastModified: newest.toISOString(),
		page: i + 1,
		type: "profiles" as const,
	}));
}

/** Every non-empty page of every collection, in collection order. */
export function sitemapIndex(): Promise<SeoSitemapIndex> {
	return cached(`${CACHE_PREFIX}index`, SITEMAP_TTL_MS, async () => {
		const lists = await Promise.all(
			SITEMAP_COLLECTIONS.map(async (type) =>
				type === "profiles"
					? profileChunks()
					: smallChunks(type, await small(type))
			)
		);
		return { chunks: lists.flat() };
	});
}

/** Page `page` (from 1) of one collection; empty past the last page. */
export async function sitemapPage(
	type: SitemapCollection,
	page: number
): Promise<SeoSitemapPage> {
	if (type === "profiles") {
		const items = await cached(
			`${CACHE_PREFIX}profiles:${page}`,
			PROFILE_PAGE_TTL_MS,
			() => buildProfilePage(() => profilePage(page))
		);
		return { items };
	}
	const rows = await small(type);
	const start = (page - 1) * SITEMAP_PAGE_SIZE;
	return {
		items: rows.slice(start, start + SITEMAP_PAGE_SIZE).map((r) => ({
			id: r.id,
			lastModified: r.lastModified.toISOString(),
		})),
	};
}
