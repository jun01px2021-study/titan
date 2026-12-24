/**
 * KLIPY, the GIF provider (#239), asked by the player's own browser: its terms
 * do not allow a server in between, nor a store of its answers. Without React
 * (unit-tested). It is told what is searched, the page's address and a random
 * code of this browser, never who the player is.
 */
import { GIF_API_ORIGIN, isGifMediaUrl } from "@hype/contracts/gifs";
import { timeoutSignal } from "@hype/contracts/http-client";
import {
	isIdempotencyKey,
	newIdempotencyKey,
} from "@hype/contracts/idempotency";
import { MEDIA_UPLOAD_LIMITS } from "@hype/contracts/media-uploads";

/** GIFs asked for at once. */
const PER_PAGE = 24;
const TIMEOUT_MS = 8000;
const TITLE_MAX = 200;

export interface Gif {
	height: number;
	id: string;
	/** The small moving picture of the grid. */
	preview: string;
	/** Names the GIF when it is shared; null: there is nothing to tell. */
	slug: string | null;
	/** One frame of it, for players who want nothing to move. */
	still: string | null;
	title: string;
	/** What a post links to, letter for letter as KLIPY gave it. */
	url: string;
	width: number;
}

export interface GifPage {
	gifs: Gif[];
	nextPage: number | null;
}

type DoFetch = (input: string, init: RequestInit) => Promise<Response>;
const browserFetch: DoFetch = (input, init) => fetch(input, init);

const failed = () =>
	new Error("GIFs can't be loaded right now. Try again in a moment.");

type Json = Record<string, unknown>;
const object = (value: unknown): Json =>
	typeof value === "object" && value !== null ? (value as Json) : {};
const text = (value: unknown) => (typeof value === "string" ? value : "");

interface Picture {
	height: number;
	url: string;
	width: number;
}

/** One file of a GIF, if it is on KLIPY's hosts and no larger than an upload may be. */
function pictureOf(value: unknown): Picture | null {
	const { height, size, url, width } = object(value);
	return typeof url === "string" &&
		typeof width === "number" &&
		typeof height === "number" &&
		typeof size === "number" &&
		width > 0 &&
		height > 0 &&
		size > 0 &&
		size <= MEDIA_UPLOAD_LIMITS.animatedBytes &&
		isGifMediaUrl(url)
		? { height, url, width }
		: null;
}

/** The files to take, best first, as `size.format`. */
const POSTED = [
	"md.webp",
	"md.gif",
	"sm.webp",
	"sm.gif",
	"xs.webp",
	"xs.gif",
	"hd.webp",
	"hd.gif",
] as const;
const PREVIEW = ["sm.webp", "xs.webp", "sm.gif", "xs.gif"] as const;
const STILL = ["sm.jpg", "xs.jpg", "md.jpg", "hd.jpg"] as const;

function firstOf(file: Json, wanted: readonly string[]): Picture | null {
	for (const name of wanted) {
		const [size = "", format = ""] = name.split(".");
		const picture = pictureOf(object(file[size])[format]);
		if (picture) {
			return picture;
		}
	}
	return null;
}

function gifOf(value: unknown): Gif | null {
	const entry = object(value);
	const file = object(entry.file);
	const posted = firstOf(file, POSTED);
	if (!posted) {
		return null;
	}
	const slug = text(entry.slug);
	return {
		height: posted.height,
		id: String(entry.id ?? slug),
		preview: (firstOf(file, PREVIEW) ?? posted).url,
		slug: slug || null,
		still: firstOf(file, STILL)?.url ?? null,
		title: text(entry.title).trim().slice(0, TITLE_MAX),
		url: posted.url,
		width: posted.width,
	};
}

/** KLIPY's answer, in KLIPY's order. An entry without a file to show is left out. */
export function gifPageOf(answer: unknown): GifPage | null {
	const { data, result } = object(answer);
	const page = object(data);
	if (result !== true || !Array.isArray(page.data)) {
		return null;
	}
	return {
		gifs: page.data.flatMap((entry) => gifOf(entry) ?? []),
		nextPage:
			page.has_next === true && typeof page.current_page === "number"
				? page.current_page + 1
				: null,
	};
}

const address = (key: string, path: string) =>
	`${GIF_API_ORIGIN}/api/v1/${encodeURIComponent(key)}/gifs/${path}`;

interface Asking {
	/** `gifCustomer()`. */
	customer: string;
	/** KLIPY's key for browsers, from our server. */
	key: string;
	/** What was searched; "": what is trending. */
	q: string;
}

/** A page of GIFs for `q`, or of what is trending. */
export async function findGifs(
	{
		customer,
		key,
		page,
		q,
		signal,
	}: Asking & { page: number; signal?: AbortSignal },
	doFetch: DoFetch = browserFetch
): Promise<GifPage> {
	const params = new URLSearchParams({
		content_filter: "high",
		customer_id: customer,
		format_filter: "gif,webp,jpg",
		page: String(page),
		per_page: String(PER_PAGE),
	});
	if (q) {
		params.set("q", q);
	}
	const deadline = timeoutSignal(TIMEOUT_MS, signal);
	try {
		const response = await doFetch(
			`${address(key, q ? "search" : "trending")}?${params}`,
			{ cache: "no-store", credentials: "omit", signal: deadline.signal }
		);
		const found = response.ok ? gifPageOf(await response.json()) : null;
		if (found) {
			return found;
		}
	} catch {
		// Unreachable, too slow or not JSON: the same to the player.
	} finally {
		deadline.clear();
	}
	throw failed();
}

/**
 * Tells KLIPY that this GIF was posted, as its share call asks. Nobody waits
 * for it, and it goes on when the page is left.
 */
export function shareGif(
	{ customer, key, q, slug }: Asking & { slug: string },
	doFetch: DoFetch = browserFetch
): Promise<void> {
	return doFetch(address(key, `share/${encodeURIComponent(slug)}`), {
		body: JSON.stringify({ customer_id: customer, q }),
		credentials: "omit",
		headers: { "Content-Type": "application/json" },
		keepalive: true,
		method: "POST",
	}).then(
		() => undefined,
		() => undefined
	);
}

const CUSTOMER_KEY = "titan:gif-visitor";
type CustomerStorage = Pick<Storage, "getItem" | "setItem">;
let thisVisit: string | null = null;

/**
 * The code KLIPY knows this browser by: random, kept here only, and no part of
 * the player's account. Without storage it lasts until the page is left.
 */
export function gifCustomer(
	storage: () => CustomerStorage = () => window.localStorage
): string {
	try {
		const kept = storage().getItem(CUSTOMER_KEY);
		if (isIdempotencyKey(kept)) {
			return kept;
		}
	} catch {
		// Switched off.
	}
	thisVisit ??= newIdempotencyKey();
	try {
		storage().setItem(CUSTOMER_KEY, thisVisit);
	} catch {
		// Full or switched off.
	}
	return thisVisit;
}
