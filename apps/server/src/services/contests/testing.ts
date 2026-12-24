// Shared helpers of the art contest HTTP suites (#404): requests as the web
// client sends them, a contest in any phase, and entries with real uploads.
// Test-only; never imported by the app.
import { expect } from "bun:test";
import { randomUUID } from "node:crypto";
import type { ContestType } from "@hype/contracts/art-contests";
import {
	contestDetailSchema,
	contestEntriesPageSchema,
	myContestEntrySchema,
} from "@hype/contracts/art-contests-schemas";

import {
	app,
	db,
	makeUser,
	ORIGIN,
	type SessionUser,
	uploaded,
} from "../media/testing/kit";
import { png } from "../page-background/testing/pictures";

export const DAY_MS = 86_400_000;

const at = (days: number) => new Date(Date.now() + days * DAY_MS);

/** The dates of a contest that is in `phase` now. */
const DATES = {
	finished: [-20, -10, -1],
	submissions: [-1, 5, 10],
	upcoming: [1, 5, 10],
	voting: [-10, -1, 5],
} as const;
export type Phase = keyof typeof DATES;

export function datesOf(phase: Phase) {
	const [opens, votes, ends] = DATES[phase];
	return {
		submissionsStartAt: at(opens),
		votingEndsAt: at(ends),
		votingStartsAt: at(votes),
	};
}

/** A request to /api/contests + `path`. */
export async function contests(
	user: SessionUser | null,
	method: string,
	path = "",
	body?: unknown
): Promise<Response> {
	return await app.request(`/api/contests${path}`, {
		body: body === undefined ? undefined : JSON.stringify(body),
		headers: {
			"content-type": "application/json",
			"idempotency-key": randomUUID(),
			origin: ORIGIN,
			...(user && { cookie: user.cookie }),
		},
		method,
	});
}

export const inputOf = (type: ContestType, phase: Phase = "submissions") => {
	const dates = datesOf(phase);
	return {
		description: "Example contest.",
		submissionsStartAt: dates.submissionsStartAt.toISOString(),
		title: "Example contest",
		type,
		votingEndsAt: dates.votingEndsAt.toISOString(),
		votingStartsAt: dates.votingStartsAt.toISOString(),
	};
};

/** A contest open for submissions, set up by a moderator over HTTP. */
export async function openContest(
	type: ContestType = "banner"
): Promise<string> {
	const res = await contests(
		await makeUser("mod"),
		"POST",
		"/admin",
		inputOf(type)
	);
	expect(res.status).toBe(201);
	return contestDetailSchema.parse(await res.json()).id;
}

/** Moves the contest's dates, as time would. */
export async function moveTo(id: string, phase: Phase): Promise<void> {
	await db.ArtContestModel.updateOne({ _id: id }, { $set: datesOf(phase) });
}

const SIZES = {
	avatarFrame: [300, 300],
	banner: [1400, 612],
} as const;

/** A picture of `user` that fits the contest type; answers its upload id. */
export async function pictureFor(
	user: SessionUser,
	type: ContestType = "banner"
): Promise<string> {
	const [width, height] = SIZES[type];
	return (await uploaded(user, png(width, height))).id;
}

/** Sends in an entry with a new upload and answers it. */
export async function enter(
	user: SessionUser,
	id: string,
	{ title = "Example art", type = "banner" as ContestType } = {}
) {
	const uploadId = await pictureFor(user, type);
	const res = await contests(user, "PUT", `/${id}/entry`, { title, uploadId });
	expect(res.status).toBe(200);
	return myContestEntrySchema.parse(await res.json());
}

export const vote = (user: SessionUser, id: string, entryId: string) =>
	contests(user, "PUT", `/${id}/vote`, { entryId });

export async function detail(user: SessionUser | null, id: string) {
	const res = await contests(user, "GET", `/${id}`);
	expect(res.status).toBe(200);
	return contestDetailSchema.parse(await res.json());
}

export async function gallery(user: SessionUser | null, id: string) {
	const res = await contests(user, "GET", `/${id}/entries`);
	expect(res.status).toBe(200);
	return contestEntriesPageSchema.parse(await res.json());
}
