/**
 * Cover cards: a blog post, patch note, event or update with a banner shares
 * that banner, cropped to 1200x630 so the share tags carry its size and alt
 * text. No banner, a host the cards may not fetch, a picture too small to
 * fill the card or a failed read: the default card (public/og/titan.png).
 * Records are read like load.ts reads them: without a session, so a draft
 * or a hidden event shares as the site.
 */
import type { Contest } from "@hype/contracts/art-contests-schemas";
import type { UpdateEntry } from "@hype/contracts/updates";
import {
	UPDATE_SLUG_MAX,
	UPDATE_SLUG_RE,
} from "@hype/contracts/updates-limits";

import { apiGetPublic } from "@/lib/api";
import { DEFAULT_OG_IMAGE } from "@/lib/seo";

import { picture } from "./images";
import { defaultCard } from "./render";
import {
	CARD_CACHE,
	cardCacheControl,
	FAILED_CARD_CACHE,
	OG_CONTENT_TYPE,
	OG_REVALIDATE,
	OG_SIZE,
} from "./theme";

/** A banner and the words that describe it. */
export interface CoverModel {
	alt: string;
	src: string;
}

const COVER_CONTENT_TYPE = "image/jpeg";
const OBJECT_ID_RE = /^[a-f0-9]{24}$/i;
/** Blog ids as the page takes them (an ObjectId, or an old numeric id). */
const BLOG_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
/** A banner smaller than this share of the card looks blurred: default card. */
const MAX_UPSCALE = 2.5;
const DATA_URI = /^data:image\/jpeg;base64,/;

const read = <T>(path: string): Promise<T | null> =>
	apiGetPublic<T>(path, {}, { revalidate: OG_REVALIDATE }).catch(() => null);

const cover = (
	src: string | null | undefined,
	alt: string | null | undefined
): CoverModel | null =>
	src ? { alt: alt?.trim() || DEFAULT_OG_IMAGE.alt, src } : null;

/** A published blog post (`/blog/<id>`). */
export async function loadBlogCover(
	id: string | undefined
): Promise<CoverModel | null> {
	if (!(id && BLOG_ID_RE.test(id))) {
		return null;
	}
	const data = await read<{ blog?: { banner?: string | null; title: string } }>(
		`/api/social/blog/${id}`
	);
	return cover(data?.blog?.banner, data?.blog?.title);
}

/** A published patch note (`/patches/<number>`). */
export async function loadPatchCover(
	segment: string | undefined
): Promise<CoverModel | null> {
	let number = segment ?? "";
	try {
		number = decodeURIComponent(number);
	} catch {
		return null;
	}
	if (!number) {
		return null;
	}
	const data = await read<{
		patch?: { banner?: string | null; number: string; title?: string | null };
	}>(`/api/social/patches/${encodeURIComponent(number)}`);
	const patch = data?.patch;
	return patch
		? cover(
				patch.banner,
				`Patch ${patch.number}${patch.title ? ` (${patch.title})` : ""}`
			)
		: null;
}

/** A public event (`/events/<id>`). */
export async function loadEventCover(
	id: string | undefined
): Promise<CoverModel | null> {
	if (!(id && OBJECT_ID_RE.test(id))) {
		return null;
	}
	const data = await read<{
		event?: { banner?: string | null; title: string };
	}>(`/api/events/${id}`);
	return cover(data?.event?.banner, data?.event?.title);
}

/** An art contest (`/contests/<id>`): the picture that won it. */
export async function loadContestCover(
	id: string | undefined
): Promise<CoverModel | null> {
	if (!(id && OBJECT_ID_RE.test(id))) {
		return null;
	}
	const contest = await read<Contest>(`/api/contests/${id}`);
	const entry = contest?.winner?.entry;
	return cover(entry?.picture.url, entry?.title);
}

/** An update read on the hub (`/updates/<slug>`). */
export async function loadUpdateCover(
	slug: string | undefined
): Promise<CoverModel | null> {
	if (!(slug && slug.length <= UPDATE_SLUG_MAX && UPDATE_SLUG_RE.test(slug))) {
		return null;
	}
	const entry = await read<UpdateEntry>(`/api/updates/${slug}`);
	return entry?.cover
		? cover(entry.cover.url, entry.cover.alt || entry.title)
		: null;
}

/**
 * The one image of a cover card route (generateImageMetadata): a JPEG when
 * there is a banner, else the default card's PNG.
 */
export async function coverMetadata(model: Promise<CoverModel | null>) {
	const found = await model.catch(() => null);
	return [
		{
			alt: found?.alt ?? DEFAULT_OG_IMAGE.alt,
			contentType: found ? COVER_CONTENT_TYPE : OG_CONTENT_TYPE,
			id: "card",
			size: OG_SIZE,
		},
	];
}

/** The banner cropped to the card, or the default card. */
export async function coverImage(
	model: Promise<CoverModel | null>
): Promise<Response> {
	const cacheControl = cardCacheControl(CARD_CACHE.cover);
	try {
		const found = await model;
		const uri = found
			? await picture(found.src, {
					fit: "cover",
					format: "jpeg",
					maxUpscale: MAX_UPSCALE,
					...OG_SIZE,
				})
			: null;
		if (!uri) {
			return await defaultCard(cacheControl);
		}
		const bytes = Buffer.from(uri.replace(DATA_URI, ""), "base64");
		return new Response(new Uint8Array(bytes), {
			headers: {
				"cache-control": cacheControl,
				"content-type": COVER_CONTENT_TYPE,
			},
		});
	} catch (error) {
		console.error("[og] cover failed, sending the default card:", error);
		return await defaultCard(FAILED_CARD_CACHE);
	}
}
