// The GitHub releases of titan.tf as updates (#1962): one entry a day, in plain
// words (./releases/plain.ts), with a link to the full notes. It grows while
// the day goes on and is written only when its text changes. Staff can edit or
// hide it in Admin → Updates; from then on it is theirs.
//
// Quiet: it shows in the lists, and nobody gets a chat line or a Discord post.
// The repository is public, so the read needs no token; with one the limit is
// higher.
import { UPDATE_BODY_FORMAT } from "@hype/contracts/updates-limits";
import { UpdateEntryModel } from "@hype/db";

import { ENV } from "../../env.server";
import { type GithubFetch, headersFor } from "../github/contributors";
import { clip } from "./bbcode/convert";
import {
	plainBody,
	plainNotes,
	plainSummary,
	type ReleaseNote,
} from "./releases/plain";
import { freeSlug } from "./slug";

const REPO_URL = "https://github.com/titantf/titan";
const API_URL = "https://api.github.com/repos/titantf/titan/releases";
const PER_PAGE = 100;
/** A busy day has about 200 releases, and a run reads two days. */
const MAX_PAGES = 8;
const FETCH_TIMEOUT_MS = 20_000;
const DAY_MS = 86_400_000;
/** How long a day's entry shows in the games. */
const IN_GAME_DAYS = 7;
/** A day with less to say waits until there is more. */
const MIN_LINES = 3;

export interface Release extends ReleaseNote {
	at: Date;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
	typeof value === "object" && value !== null;

/** A published release, or null for a draft and for what is not a release. */
function readRelease(value: unknown): Release | null {
	if (
		!isRecord(value) ||
		value.draft === true ||
		typeof value.tag_name !== "string" ||
		typeof value.published_at !== "string"
	) {
		return null;
	}
	const at = new Date(value.published_at);
	return Number.isNaN(at.getTime())
		? null
		: {
				at,
				body: typeof value.body === "string" ? value.body : "",
				tag: value.tag_name,
			};
}

export interface ReleaseReadOptions {
	fetch?: GithubFetch;
	signal?: AbortSignal;
}

/**
 * The releases since `since`, newest first; a text when GitHub did not answer
 * all of it. A day is then left as it is: half a day would undo the other half.
 */
export async function readReleases(
	since: Date,
	options: ReleaseReadOptions = {}
): Promise<Release[] | string> {
	const doFetch = options.fetch ?? fetch;
	const found: Release[] = [];
	for (let page = 1; page <= MAX_PAGES; page += 1) {
		const timeout = AbortSignal.timeout(FETCH_TIMEOUT_MS);
		let rows: unknown;
		try {
			// biome-ignore lint/performance/noAwaitInLoops: the next page is only asked for when this one is all recent
			const res = await doFetch(
				`${API_URL}?per_page=${PER_PAGE}&page=${page}`,
				{
					headers: headersFor(ENV.GITHUB_SYNC_TOKEN),
					signal: options.signal
						? AbortSignal.any([options.signal, timeout])
						: timeout,
				}
			);
			if (!res.ok) {
				return `GitHub answered ${res.status}`;
			}
			rows = await res.json();
		} catch (error) {
			return `GitHub not read: ${error instanceof Error ? error.message : String(error)}`;
		}
		if (!Array.isArray(rows)) {
			return "GitHub sent no list";
		}
		const releases = rows.flatMap((row) => readRelease(row) ?? []);
		const recent = releases.filter((release) => release.at >= since);
		found.push(...recent);
		// A page of drafts only says nothing about the next one.
		const past = releases.length > 0 && recent.length === 0;
		if (rows.length < PER_PAGE || past) {
			break;
		}
	}
	return found.sort((a, b) => b.at.getTime() - a.at.getTime());
}

const PLUGIN_TAG_RE = /^plugins-v\d/;

/** The full notes: the one release, or everything between the day's first and last. */
function notesLink(releases: readonly Release[]): string {
	const [newest] = releases;
	if (newest && releases.length === 1) {
		return `${REPO_URL}/releases/tag/${newest.tag}`;
	}
	const plugins = releases.filter(({ tag }) => PLUGIN_TAG_RE.test(tag));
	const [last] = plugins;
	const first = plugins.at(-1);
	return first && last && first !== last
		? `${REPO_URL}/compare/${first.tag}...${last.tag}`
		: `${REPO_URL}/releases`;
}

const dayName = (day: string): string =>
	new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", {
		day: "numeric",
		month: "long",
		timeZone: "UTC",
	});

type DayResult = "created" | "same" | "staff" | "updated" | "waiting";

/** Write the entry of one day (`2026-12-24`, UTC) from its releases, newest first. */
export async function writeDay(
	day: string,
	releases: readonly Release[]
): Promise<DayResult> {
	const notes = plainNotes(releases);
	const lines = notes.added.length + notes.fixed.length + notes.launcher.length;
	const [newest] = releases;
	if (!newest || lines < MIN_LINES) {
		return "waiting";
	}
	const text = plainBody(notes);
	const link = notesLink(releases);
	const change = {
		body: { format: UPDATE_BODY_FORMAT, text },
		link,
		source: { id: day, kind: "github" as const, url: link },
		summary: clip(plainSummary(notes)),
		type: notes.added.length > 0 ? ("new" as const) : ("fix" as const),
	};
	const key = { "source.id": day, "source.kind": "github" as const };
	const row = await UpdateEntryModel.findOne(key)
		.select("body.text link staffEditedAt")
		.lean();
	if (row) {
		if (row.staffEditedAt) {
			return "staff";
		}
		if (row.body?.text === text && row.link === link) {
			return "same";
		}
		// Guarded: an edit by staff in this moment stays.
		const { modifiedCount } = await UpdateEntryModel.updateOne(
			{ ...key, staffEditedAt: null },
			{ $set: change },
			{ runValidators: true }
		);
		return modifiedCount > 0 ? "updated" : "staff";
	}
	const title = `Update of ${dayName(day)}`;
	// The date stays as the day goes on, so it is new to a player once.
	const date = newest.at;
	await UpdateEntryModel.create({
		...change,
		date,
		game: {
			endsAt: new Date(date.getTime() + IN_GAME_DAYS * DAY_MS),
			startsAt: date,
			toldAt: date,
		},
		slug: await freeSlug(title, date),
		title,
	});
	return "created";
}

const dayOf = (date: Date): string => date.toISOString().slice(0, 10);

/** Today's entry, and yesterday's for the releases of its last hour. */
export async function syncGithubReleases({
	now = new Date(),
	...options
}: ReleaseReadOptions & { now?: Date } = {}): Promise<
	{ days: Record<string, DayResult> } | { reason: string }
> {
	const days = [dayOf(new Date(now.getTime() - DAY_MS)), dayOf(now)];
	const releases = await readReleases(
		new Date(`${days[0]}T00:00:00Z`),
		options
	);
	if (typeof releases === "string") {
		return { reason: releases };
	}
	const result: Record<string, DayResult> = {};
	for (const day of days) {
		// biome-ignore lint/performance/noAwaitInLoops: two days, the older one first
		result[day] = await writeDay(
			day,
			releases.filter((release) => dayOf(release.at) === day)
		);
	}
	return { days: result };
}
