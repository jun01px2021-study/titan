// The `!referral` menu (titantf/titan#1954): the code, who joined and a
// reward that is paid once.
//
// Run: bun test src/services/game/player-menus/referral.test.ts
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";
import {
	GamePlaytimeDayModel,
	LedgerEntryModel,
	ProfileModel,
	RateLimitModel,
	REFERRAL_REWARD_GEMS,
	ReferralModel,
} from "@hype/db";
import { PlayerMenuActResponse, PlayerMenuScreen } from "@hype/game-contract";

import type { App } from "../../../app";
import {
	REFERRAL_MIN_LEVEL,
	REFERRAL_MIN_PLAY_SECONDS,
} from "../../core/referral-rules";
import { claimReferral } from "../../core/referrals";
import {
	A,
	B,
	getJson,
	PLAYERS_CHAT_MODELS,
	resetPlayersChat,
} from "../players-chat/testing";
import { DAY_MS } from "../players-chat/util";
import { setupGameTests } from "../testing/setup";
import { createSimServer, type SimServer } from "../testing/sim";

let app: App;
let sim: SimServer;

beforeAll(async () => {
	app = await setupGameTests([...PLAYERS_CHAT_MODELS, "RateLimit", "Referral"]);
}, 120_000);

beforeEach(async () => {
	await resetPlayersChat();
	sim = await createSimServer(app);
	sim.connect(A);
	sim.connect(B);
	await sim.flush();
});

const get = (steamId: string, page = "", from = sim) =>
	getJson(
		from,
		`/players/${steamId}/menus/referral?page=${encodeURIComponent(page)}`
	);

async function read(steamId: string, page = ""): Promise<PlayerMenuScreen> {
	const { body, status } = await get(steamId, page);
	expect(status).toBe(200);
	return PlayerMenuScreen.parse(body);
}

const post = (
	steamId: string,
	action: string,
	{ from = sim, key = crypto.randomUUID() as string, page = "", text = "" } = {}
) =>
	from.request("POST", "/player-menu", {
		action,
		key,
		menu: "referral",
		page,
		steamId,
		text,
	});

async function done(answer: Response): Promise<PlayerMenuActResponse> {
	expect(answer.status).toBe(200);
	return PlayerMenuActResponse.parse(await answer.json());
}

async function codeOf(answer: Response): Promise<string> {
	const body = (await answer.json()) as { error: { code: string } };
	return `${answer.status} ${body.error.code}`;
}

const ids = ({ rows }: PlayerMenuScreen) => rows.map(({ id }) => id);

const gemsOf = async (steamId: string) =>
	(await ProfileModel.findOne({ steamId }).lean())?.gems ?? 0;

const rewardRows = () =>
	LedgerEntryModel.countDocuments({
		reason: { $in: ["referral.referrer", "referral.referred"] },
	});

/** B reaches the level and the play time the reward asks for. */
async function reachBar(): Promise<void> {
	await ProfileModel.updateOne(
		{ steamId: B },
		{ $set: { score: REFERRAL_MIN_LEVEL * 1000 } }
	);
	await GamePlaytimeDayModel.updateOne(
		{ day: new Date().toISOString().slice(0, 10), steamId: B },
		{
			$set: {
				afk: 0,
				expiresAt: new Date(Date.now() + 40 * DAY_MS),
				total: REFERRAL_MIN_PLAY_SECONDS,
			},
		},
		{ upsert: true }
	);
}

/** B joined with the code of A, as on the website. */
async function join(): Promise<void> {
	const profile = await ProfileModel.findOne({ steamId: B }).lean();
	if (!profile) {
		throw new Error("no profile");
	}
	await claimReferral({ code: A, userId: profile.userId });
}

describe("the pages", () => {
	test("the first page has the code", async () => {
		const first = await read(A);
		expect(first.text).toContain(`Your code: ${A}`);
		expect(first.text).toContain("Nobody has joined");
		expect(first.site).toBe("/referrals");
		expect(ids(first)).toEqual(["how"]);
		expect((await read(A, "how")).text).toContain("5,000 gems");
	});

	test("an unknown page and another player's referral are not there", async () => {
		await join();
		const row = await ReferralModel.findOne({ referredSteamId: B }).lean();
		expect((await get(A, `r:${String(row?._id)}`)).status).toBe(200);
		expect((await get(B, `r:${String(row?._id)}`)).status).toBe(404);
		expect((await get(A, "mine")).status).toBe(404);
		expect((await get(A, "nope")).status).toBe(404);
	});

	test("who joined, on both sides", async () => {
		await join();
		expect(ids(await read(B))).toEqual(["mine", "how"]);
		expect((await read(B, "mine")).text).toContain("Invited by: Player 0101");
		const joined = await read(A, "joined");
		expect(joined.rows).toHaveLength(1);
		expect(joined.rows[0]?.text).toContain("level 1/5, 0/2 h");
		expect((await read(A)).text).toContain("1 joined: 0 paid, 1 waiting.");
		expect(await rewardRows()).toBe(0);
	});

	test("only for a player on the server", async () => {
		const other = await createSimServer(app);
		expect((await get(A, "", other)).status).toBe(403);
		expect((await post(A, "collect", { from: other })).status).toBe(403);
	});
});

describe("the reward", () => {
	test("collected once, for both players", async () => {
		await join();
		expect(ids(await read(A))).not.toContain("collect");
		await reachBar();
		const [before, friendBefore] = [await gemsOf(A), await gemsOf(B)];
		expect((await read(A)).rows[0]).toMatchObject({
			id: "collect",
			kind: "act",
			yes: "Collect",
		});
		expect(ids(await read(B))).toContain("collect");

		const key = crypto.randomUUID();
		const { message, screen } = await done(await post(A, "collect", { key }));
		expect(message).toContain("Collected: 1.");
		expect(ids(screen)).not.toContain("collect");
		expect(screen.text).toContain("Earned: 5,000 gems");

		await done(await post(A, "collect", { key }));
		const again = await done(await post(A, "collect"));
		expect(again.message).toBe("There is nothing to collect right now.");
		await done(await post(B, "collect"));
		expect((await gemsOf(A)) - before).toBe(REFERRAL_REWARD_GEMS);
		expect((await gemsOf(B)) - friendBefore).toBe(REFERRAL_REWARD_GEMS);
		expect(await rewardRows()).toBe(2);
		expect((await read(A, "joined")).rows[0]?.text).toBe("Player 0102: paid");
	});

	test("tries on the website and in game count together", async () => {
		await join();
		await reachBar();
		const profile = await ProfileModel.findOne({ steamId: A }).lean();
		await RateLimitModel.create({
			count: 10,
			key: `core.referral-check:u:${String(profile?.userId)}`,
			resetAt: new Date(Date.now() + 60_000),
		});
		expect(await codeOf(await post(A, "collect"))).toBe("429 RATE_LIMITED");
		expect(await rewardRows()).toBe(0);
	});

	test("nothing before the bar, and an unknown action does nothing", async () => {
		await join();
		const early = await done(await post(A, "collect"));
		expect(early.message).toBe("There is nothing to collect right now.");
		expect(await codeOf(await post(A, "code", { text: B }))).toBe(
			"404 NOT_FOUND"
		);
		expect(await codeOf(await post(A, "pay"))).toBe("404 NOT_FOUND");
		expect(await rewardRows()).toBe(0);
	});
});
