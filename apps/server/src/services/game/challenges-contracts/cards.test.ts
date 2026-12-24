// Challenge cards (#111) through the real game pipeline: make, play, count,
// complete, rate and delete, the limits, and that nothing is ever paid.
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { CARD_LIMITS } from "@hype/contracts/challenge-cards";
import {
	ChallengeCardModel,
	ChallengeCardRatingModel,
	ChallengeCardRunModel,
	LedgerEntryModel,
	ProfileModel,
} from "@hype/db";
import {
	CARD_GAME_LIMITS,
	CardGameList,
	CardGameObjectives,
	CardsSectionSchema,
} from "@hype/game-contract";

import { removeCard } from "../../challenge-cards/staff";
import { markNetworkGag } from "../../chat/network-gags";
import { clearCache } from "../../stats/cache";
import { setupGameTests } from "../testing/setup";
import {
	A,
	B,
	counters,
	credits,
	dataOf,
	emit,
	join,
	resultOf,
	sectionOf,
	seedModules,
	setupSuite,
	suite,
} from "./challenges-contracts.fixtures";

setupSuite();

beforeAll(async () => {
	await setupGameTests([
		"ChallengeCard",
		"ChallengeCardRating",
		"ChallengeCardRun",
	]);
}, 120_000);

beforeEach(() => {
	clearCache("challenge-cards");
});

const CARD = { code: "kill", goal: 10, name: "Ten quick kills" };

const create = (steamId: string, over: Partial<typeof CARD> = {}) =>
	emit("cards.create", steamId, { ...CARD, ...over }, true);

/** Both players are on the server and A has made a card. */
async function setupCard(over: Partial<typeof CARD> = {}) {
	await seedModules();
	const aId = await join(A);
	const bId = await join(B);
	const { cardId } = resultOf<{ cardId: string }>(
		(await create(A, over)).result
	);
	return { aId, bId, cardId };
}

const act = async (
	type: "delete" | "rate" | "start" | "stop",
	steamId: string,
	cardId: string,
	more: Record<string, unknown> = {}
) => (await emit(`cards.${type}`, steamId, { cardId, ...more }, true)).result;

async function section(steamId: string) {
	const snap = await suite.sim.snapshot(steamId, { sections: ["cards"] });
	return CardsSectionSchema.parse(sectionOf(snap, "cards")).items;
}

async function list(steamId: string, query: string) {
	const res = await suite.sim.request(
		"GET",
		`/players/${steamId}/challenge-cards?${query}`
	);
	expect(res.status).toBe(200);
	return CardGameList.parse(await res.json()).items;
}

/** B plays the card and makes `kills` progress on it. */
async function play(cardId: string, kills: number) {
	await act("start", B, cardId);
	const [item] = await section(B);
	counters(B, { [`card:${item?.id}`]: kills });
	return await suite.sim.flush();
}

test("the game contract has the limits of the site", () => {
	const { active, maxStars, nameMax, nameMin, page, searchMax, searchMin } =
		CARD_LIMITS;
	expect(CARD_GAME_LIMITS).toEqual({
		active,
		maxStars,
		nameMax,
		nameMin,
		page,
		searchMax,
		searchMin,
	});
});

describe("make a card", () => {
	test("the objectives come from the LAW modules, with a range", async () => {
		await seedModules();
		const res = await suite.sim.request("GET", "/challenge-cards/objectives");
		const { items } = CardGameObjectives.parse(await res.json());
		expect(items.map((item) => item.code).sort()).toEqual(["damage", "kill"]);
		for (const item of items) {
			expect(item.min).toBeLessThan(item.max);
		}
	});

	test("a new card is in the browser of others and can be found by its words", async () => {
		const { cardId } = await setupCard();
		const [card] = await list(B, "tab=trending");
		expect(card).toMatchObject({
			code: "kill",
			goal: 10,
			id: cardId,
			mine: false,
			name: CARD.name,
			status: "none",
		});
		expect((await list(A, "tab=mine"))[0]?.mine).toBe(true);
		expect(await list(B, "tab=search&q=QUICK%20ten")).toHaveLength(1);
		expect(await list(B, "tab=search&q=slow")).toHaveLength(0);
		expect(await list(B, "tab=search&q=.*")).toHaveLength(0);
	});

	test("bad names, objectives and goals are refused", async () => {
		await seedModules();
		await join(A);
		const codeOf = async (over: Partial<typeof CARD>) =>
			(await create(A, over)).result?.code;
		expect(await codeOf({ name: "ab" })).toBe("CARD_NAME_LENGTH");
		expect(await codeOf({ name: "x".repeat(33) })).toBe("CARD_NAME_LENGTH");
		expect(await codeOf({ name: "Sieg Heil" })).toBe("CARD_NAME_BLOCKED");
		expect(await codeOf({ code: "credits" })).toBe("CARD_OBJECTIVE");
		expect(await codeOf({ goal: 1 })).toBe("CARD_GOAL");
		expect(await ChallengeCardModel.countDocuments({})).toBe(0);
	});

	test("a gagged player cannot write a name", async () => {
		await seedModules();
		await join(A);
		await markNetworkGag(A, { marks: ["gag"], on: true });
		expect((await create(A)).result?.code).toBe("CARD_NOT_ALLOWED");
	});

	test("open cards and cards a day are limited; deleting frees a place", async () => {
		await seedModules();
		const authorId = await join(A);
		const row = (status: "deleted" | "open") => ({
			authorId,
			authorSteamId: A,
			...CARD,
			status,
		});
		const cards = await ChallengeCardModel.insertMany(
			Array.from({ length: CARD_LIMITS.open }, () => row("open"))
		);
		expect((await create(A)).result?.code).toBe("CARD_LIMIT");
		const first = await act("delete", A, String(cards[0]?._id));
		expect(first?.status).toBe("applied");
		expect((await create(A)).result?.status).toBe("applied");

		await act("delete", A, String(cards[1]?._id));
		await ChallengeCardModel.insertMany(
			Array.from({ length: CARD_LIMITS.createdPerDay }, () => row("deleted"))
		);
		expect((await create(A)).result?.code).toBe("CARD_DAILY_LIMIT");
	});
});

describe("play a card", () => {
	test("kills count, the goal completes it once, and nothing is paid", async () => {
		const { bId, cardId } = await setupCard();
		const before = {
			credits: await credits(B),
			ledger: await LedgerEntryModel.countDocuments({}),
			profile: await ProfileModel.findOne({ steamId: B }, { score: 1 }).lean(),
		};
		const step = await play(cardId, 4);
		expect(step.responses[0]?.body?.hot[B]?.["cards.items.0.progress"]).toBe(
			"4"
		);
		const [item] = await section(B);
		expect(item).toMatchObject({ goal: 10, module: "kill", progress: 4 });

		counters(B, { [`card:${item?.id}`]: 9 });
		const done = await suite.sim.flush({ duplicate: true });
		const notice = done.responses[0]?.body?.notices.find(
			(n) => n.kind === "cards.completed"
		);
		expect(dataOf<{ cardId: string }>(notice).cardId).toBe(cardId);
		expect(await section(B)).toEqual([]);
		const run = await ChallengeCardRunModel.findOne({ userId: bId }).lean();
		expect(run).toMatchObject({ progress: 10, status: "completed" });
		const card = await ChallengeCardModel.findById(cardId).lean();
		expect(card).toMatchObject({ completions: 1, plays: 1 });
		expect((await list(B, "tab=completed"))[0]?.id).toBe(cardId);
		expect((await act("start", B, cardId))?.code).toBe("CARD_COMPLETED");

		expect(await credits(B)).toBe(before.credits);
		expect(await LedgerEntryModel.countDocuments({})).toBe(before.ledger);
		expect(
			await ProfileModel.findOne({ steamId: B }, { score: 1 }).lean()
		).toEqual(before.profile);
	});

	test("a stopped card keeps its progress and counts once as played", async () => {
		const { cardId } = await setupCard();
		await play(cardId, 3);
		expect((await act("stop", B, cardId))?.status).toBe("applied");
		expect(await section(B)).toEqual([]);
		expect((await list(B, "tab=mine"))[0]?.status).toBe("stopped");
		await act("start", B, cardId);
		expect((await section(B))[0]?.progress).toBe(3);
		const card = await ChallengeCardModel.findById(cardId).lean();
		expect(card?.plays).toBe(1);
	});

	test("another player's run does not count for me", async () => {
		const { cardId } = await setupCard();
		await play(cardId, 2);
		const [item] = await section(B);
		counters(A, { [`card:${item?.id}`]: 5 });
		await suite.sim.flush();
		expect((await section(B))[0]?.progress).toBe(2);
	});

	test("at most three cards at once", async () => {
		const { aId } = await setupCard();
		const cards = await ChallengeCardModel.insertMany(
			Array.from({ length: CARD_LIMITS.active + 1 }, () => ({
				authorId: aId,
				authorSteamId: A,
				...CARD,
			}))
		);
		const codes: (string | undefined)[] = [];
		for (const card of cards) {
			// biome-ignore lint/performance/noAwaitInLoops: one start after the other
			codes.push((await act("start", B, String(card._id)))?.code);
		}
		expect(codes.at(-1)).toBe("CARD_ACTIVE_LIMIT");
		expect(await section(B)).toHaveLength(CARD_LIMITS.active);
	});
});

describe("rate, delete and remove", () => {
	test("one rating per account, only after playing, never on your own card", async () => {
		const { cardId } = await setupCard();
		expect((await act("rate", B, cardId, { stars: 5 }))?.code).toBe(
			"CARD_NOT_PLAYED"
		);
		expect((await act("rate", A, cardId, { stars: 5 }))?.code).toBe("CARD_OWN");
		await play(cardId, 1);
		await act("rate", B, cardId, { stars: 5 });
		await act("rate", B, cardId, { stars: 2 });
		expect(await ChallengeCardRatingModel.countDocuments({})).toBe(1);
		const [card] = await list(B, "tab=top");
		expect(card).toMatchObject({ ratings: 1, ratingTenths: 20, stars: 2 });
	});

	test("only the maker deletes a card; who plays it can finish", async () => {
		const { cardId } = await setupCard();
		await play(cardId, 1);
		expect((await act("delete", B, cardId))?.code).toBe("CARD_NOT_FOUND");
		expect((await act("delete", A, cardId))?.status).toBe("applied");
		expect(await list(A, "tab=trending")).toEqual([]);
		expect(await section(B)).toHaveLength(1);
		expect((await act("start", A, cardId))?.code).toBe("CARD_NOT_FOUND");
	});

	test("a card staff removed stops for everyone", async () => {
		const { aId, bId, cardId } = await setupCard();
		await play(cardId, 1);
		await removeCard({ id: aId, name: "Mod" }, cardId, "Bad name");
		expect(await section(B)).toEqual([]);
		expect(await list(B, "tab=mine")).toEqual([]);
		expect((await act("start", B, cardId))?.code).toBe("CARD_NOT_FOUND");
		const run = await ChallengeCardRunModel.findOne({ userId: bId }).lean();
		expect(run?.status).toBe("stopped");
	});
});
