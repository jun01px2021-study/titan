import { describe, expect, test } from "bun:test";

import {
	CONTEST_LIMITS,
	CONTEST_PICTURE,
	type ContestDates,
	contestPhase,
	contestPictureProblem,
} from "./art-contests";
import {
	contestEntryBodySchema,
	contestInputSchema,
} from "./art-contests-schemas";
import { PIECE_PICTURE_MIN_WIDTH } from "./flair-piece";

const DAY_MS = 86_400_000;
const START = Date.UTC(2026, 0, 1);
const day = (days: number) => new Date(START + days * DAY_MS);
const dates: ContestDates = {
	submissionsStartAt: day(0),
	votingEndsAt: day(20),
	votingStartsAt: day(10),
};

describe("contestPhase", () => {
	test("each phase holds from its first moment to the next one", () => {
		const just = (days: number) => new Date(day(days).getTime() - 1);
		expect(contestPhase(dates, just(0))).toBe("upcoming");
		expect(contestPhase(dates, day(0))).toBe("submissions");
		expect(contestPhase(dates, just(10))).toBe("submissions");
		expect(contestPhase(dates, day(10))).toBe("voting");
		expect(contestPhase(dates, just(20))).toBe("voting");
		expect(contestPhase(dates, day(20))).toBe("finished");
	});

	test("reads the ISO dates of an answer too", () => {
		const iso = {
			submissionsStartAt: day(0).toISOString(),
			votingEndsAt: day(20).toISOString(),
			votingStartsAt: day(10).toISOString(),
		};
		expect(contestPhase(iso, day(5))).toBe("submissions");
	});
});

describe("contestPictureProblem", () => {
	test("a banner is wide", () => {
		expect(
			contestPictureProblem("banner", { height: 700, width: 1600 })
		).toBeNull();
		expect(
			contestPictureProblem("banner", { height: 500, width: 1199 })
		).toContain("1200");
		expect(
			contestPictureProblem("banner", { height: 1600, width: 1600 })
		).toContain("wide");
	});

	test("an avatar frame is square, and as large as the site's own rule", () => {
		expect(
			contestPictureProblem("avatarFrame", { height: 512, width: 512 })
		).toBeNull();
		expect(
			contestPictureProblem("avatarFrame", { height: 300, width: 512 })
		).toContain("square");
		expect(
			contestPictureProblem("avatarFrame", { height: 255, width: 255 })
		).toContain("256");
		expect(CONTEST_PICTURE.avatarFrame.minWidth).toBe(
			PIECE_PICTURE_MIN_WIDTH.frame
		);
	});
});

describe("contest input", () => {
	const now = Date.now();
	const ahead = (days: number) => new Date(now + days * DAY_MS).toISOString();
	const input = {
		description: "Draw the home page banner.",
		submissionsStartAt: ahead(1),
		title: "Winter banner",
		type: "banner",
		votingEndsAt: ahead(20),
		votingStartsAt: ahead(10),
	};
	const accepts = (change: Record<string, unknown>) =>
		contestInputSchema.safeParse({ ...input, ...change }).success;

	test("takes a contest whose dates follow each other", () => {
		expect(accepts({})).toBe(true);
	});

	test("refuses dates out of order, and a contest that is over", () => {
		expect(accepts({ votingStartsAt: ahead(0.5) })).toBe(false);
		expect(accepts({ votingEndsAt: ahead(10) })).toBe(false);
		expect(
			accepts({
				submissionsStartAt: ahead(-3),
				votingEndsAt: ahead(-1),
				votingStartsAt: ahead(-2),
			})
		).toBe(false);
	});

	test("refuses a type the site has no place for", () => {
		expect(accepts({ type: "cardTheme" })).toBe(false);
		expect(accepts({ type: "jigsaw" })).toBe(false);
	});
});

test("an entry has a one-line title and names an upload by its id", () => {
	const uploadId = "a".repeat(32);
	const accepts = (body: unknown) =>
		contestEntryBodySchema.safeParse(body).success;
	expect(accepts({ title: "Snow", uploadId })).toBe(true);
	expect(accepts({ title: "  ", uploadId })).toBe(false);
	expect(accepts({ title: "Two\nlines", uploadId })).toBe(false);
	expect(
		accepts({ title: "x".repeat(CONTEST_LIMITS.entryTitle + 1), uploadId })
	).toBe(false);
	expect(
		accepts({ title: "Snow", uploadId: "https://example.com/a.png" })
	).toBe(false);
});
