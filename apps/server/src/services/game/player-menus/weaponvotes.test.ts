// The `!weaponvotes` menu (#1954): the open weapon suggestions, one of them,
// and the vote, which is the website's: one per player, and it can be changed.
//
// Run: bun test src/services/game/player-menus/weaponvotes.test.ts
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";
import {
	BalanceSuggestionModel,
	BalanceVoteModel,
	mongoose,
	ProfileModel,
	UserModel,
} from "@hype/db";
import {
	PlayerMenuActResponse,
	type PlayerMenuRow,
	PlayerMenuScreen,
} from "@hype/game-contract";

import type { App } from "../../../app";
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
	app = await setupGameTests([
		...PLAYERS_CHAT_MODELS,
		"BalanceSuggestion",
		"BalanceVote",
		"IdempotencyRecord",
	]);
}, 120_000);

beforeEach(async () => {
	await resetPlayersChat();
	sim = await createSimServer(app);
	sim.connect(A);
	await sim.flush();
});

const days = (count: number) => new Date(Date.now() + count * DAY_MS);
const damage = (value: string) => [{ name: "damage bonus", value }];

/** An open suggestion for the Bat of somebody else, unless `more` says so. */
async function seed(more: Record<string, unknown> = {}): Promise<string> {
	const doc = await BalanceSuggestionModel.create({
		after: damage("8"),
		before: damage("11"),
		closesAt: days(5),
		list: "x1000",
		reason: "It is too strong",
		userId: new mongoose.Types.ObjectId(),
		weaponId: "tf_weapon_bat",
		...more,
	});
	return String(doc._id);
}

const read = (page: string, steamId = A, server = sim) =>
	getJson<unknown>(
		server,
		`/players/${steamId}/menus/weaponvotes?page=${encodeURIComponent(page)}`
	);

async function screen(page = ""): Promise<PlayerMenuScreen> {
	const { body, status } = await read(page);
	expect(status).toBe(200);
	return PlayerMenuScreen.parse(body);
}

const act = (
	action: string,
	page = "",
	key: string = crypto.randomUUID(),
	server = sim
) =>
	server.request("POST", "/player-menu", {
		action,
		key,
		menu: "weaponvotes",
		page,
		steamId: A,
	});

async function vote(verb: string, id: string, key?: string) {
	const answer = await act(`${verb}:${id}`, `i:${id}`, key);
	expect(answer.status).toBe(200);
	return PlayerMenuActResponse.parse(await answer.json());
}

async function codeOf(answer: Response): Promise<string> {
	const body = (await answer.json()) as { error: { code: string } };
	return `${answer.status} ${body.error.code}`;
}

async function votesOf(id: string) {
	const doc = await BalanceSuggestionModel.findById(id).lean();
	return [doc?.upvotes, doc?.downvotes];
}

const texts = (rows: PlayerMenuRow[]) => rows.map(({ text }) => text);
const userIdOfA = async () =>
	(await ProfileModel.findOne({ steamId: A }).lean())?.userId;

describe("the open suggestions", () => {
	test("none: only the way to suggest one", async () => {
		const { rows, site, text, title } = await screen();
		expect(title).toBe("Weapon votes");
		expect(text).toContain("No suggestion is open to votes right now.");
		expect(rows).toMatchObject([
			{
				id: "/workshop/balance/new",
				kind: "site",
				text: "Suggest a change (website)",
			},
		]);
		expect(site).toBe("/workshop/balance");
	});

	test("the ones to vote on first; own, voted and ended ones", async () => {
		const own = await seed({
			closesAt: days(6),
			list: "x10",
			userId: await userIdOfA(),
		});
		const voted = await seed({ closesAt: days(5.5), list: "x1000-mvm" });
		const fresh = await seed();
		await seed({ closesAt: days(-0.1), list: "ff2" });
		await seed({ list: "ff2", status: "passed" });
		await vote("against", voted);

		const { rows, text } = await screen();
		expect(text).toContain("1 suggestion to vote on.");
		expect(rows.map(({ id, text: label }) => [id, label])).toEqual([
			[`i:${fresh}`, "Bat, x1000 base"],
			[`i:${own}`, "Yours: Bat, x10"],
			[`i:${voted}`, "Against: Bat, x1000 MvM"],
			["/workshop/balance/new", "Suggest a change (website)"],
		]);
	});

	test("two for one weapon say what they change", async () => {
		await seed({ closesAt: days(6) });
		await seed({ after: damage("7") });
		expect(texts((await screen()).rows).slice(0, 2)).toEqual([
			"Bat: damage bonus 11 to 8",
			"Bat: damage bonus 11 to 7",
		]);
	});
});

describe("one suggestion", () => {
	test("its text, the time left and the result, before you vote", async () => {
		const id = await seed({ downvotes: 4, upvotes: 8 });
		const { rows, site, text, title } = await screen(`i:${id}`);
		expect(title).toBe("Weapon votes -> Bat");
		expect(text).toContain("For the x1000 Deathrun maps. Ends in 4 d 23 h.");
		expect(text).toContain("8 for, 4 against. Passing now with 66% for it.");
		expect(text).toContain("damage bonus 11 to 8");
		expect(text).toContain(": It is too strong");
		expect(texts(rows)).toEqual(["Vote for it", "Vote against it"]);
		expect(site).toBe(`/workshop/balance/${id}`);
	});

	test("your own and one that is over have no vote", async () => {
		const own = await screen(`i:${await seed({ userId: await userIdOfA() })}`);
		expect(own.rows).toEqual([]);
		expect(own.text).toContain("It is yours");
		const over = await screen(
			`i:${await seed({ list: "x10", status: "declined" })}`
		);
		expect(over.rows).toEqual([]);
		expect(over.text).toContain("Staff said no to it.");
	});

	test("a long text has pages of its own, with every word", async () => {
		const reason = Array.from({ length: 50 }, (_, i) => `né${i}`).join(" ");
		const after = Array.from({ length: 12 }, (_, i) => ({
			name: `attribute number ${i}`,
			value: "2",
		}));
		const id = await seed({ after, before: [], reason });
		const first = await screen(`i:${id}`);
		expect(texts(first.rows)).toEqual([
			"Vote for it",
			"Vote against it",
			"Read all of it",
		]);
		const one = await screen(`t:${id}:0`);
		expect(one.text).toContain("attribute number 0 2 added");
		expect(one.rows).toMatchObject([{ id: `t:${id}:1`, text: "Read on" }]);
		const two = await screen(`t:${id}:1`);
		expect(two.text.endsWith("..")).toBe(false);
		const all = `${one.text} ${two.text}`;
		expect(all).toContain("attribute number 11 2 added");
		expect(all).toContain("né49");
		expect((await read(`t:${id}:2`)).status).toBe(404);
	});

	test("a page that does not exist", async () => {
		const id = await seed();
		const pages = [
			"nothing",
			"i:1",
			`i:${new mongoose.Types.ObjectId()}`,
			`t:${id}:7`,
		];
		const answers = await Promise.all(pages.map((page) => read(page)));
		expect(answers.map(({ status }) => status)).toEqual([404, 404, 404, 404]);
	});
});

describe("voting", () => {
	test("for, then against, then taken back", async () => {
		const id = await seed();
		const first = await vote("for", id);
		expect(first.message).toBe("You voted for it. Now 1 for, 0 against.");
		expect(first.screen.page).toBe(`i:${id}`);
		expect(first.screen.text).toContain("You voted for it.");
		expect(texts(first.screen.rows)).toEqual([
			"Vote against it",
			"Take your vote back",
		]);

		const second = await vote("against", id);
		expect(second.message).toBe("You voted against it. Now 0 for, 1 against.");
		expect(await votesOf(id)).toEqual([0, 1]);

		const third = await vote("clear", id);
		expect(third.message).toBe(
			"You took your vote back. Now 0 for, 0 against."
		);
		expect(texts(third.screen.rows)).toEqual([
			"Vote for it",
			"Vote against it",
		]);
		expect(await votesOf(id)).toEqual([0, 0]);
		expect(await BalanceVoteModel.countDocuments()).toBe(0);
	});

	test("the same vote again counts once, with the same key or another one", async () => {
		const id = await seed();
		const key = crypto.randomUUID();
		await vote("for", id, key);
		await vote("for", id, key);
		await vote("for", id);
		expect(await votesOf(id)).toEqual([1, 0]);
		expect(await BalanceVoteModel.countDocuments()).toBe(1);
	});

	test("not on your own, one that is over, or one that is not there", async () => {
		const own = await seed({ userId: await userIdOfA() });
		const over = await seed({ closesAt: days(-0.1), list: "x10" });
		const refused = await Promise.all(
			[
				`for:${own}`,
				`for:${over}`,
				`for:${new mongoose.Types.ObjectId()}`,
				`double:${over}`,
				"for:1",
			].map(async (action) => codeOf(await act(action)))
		);
		expect(refused).toEqual([
			"403 BALANCE_OWN",
			"409 BALANCE_VOTE_OVER",
			"404 NOT_FOUND",
			"404 NOT_FOUND",
			"404 NOT_FOUND",
		]);
		expect(await BalanceVoteModel.countDocuments()).toBe(0);
	});

	test("not for a banned account or a player who is elsewhere", async () => {
		const id = await seed();
		const elsewhere = await createSimServer(app);
		expect((await read("", A, elsewhere)).status).toBe(403);
		expect((await read("", B)).status).not.toBe(200);
		expect(await codeOf(await act(`for:${id}`, "", undefined, elsewhere))).toBe(
			"403 NOT_PRESENT"
		);
		await UserModel.updateOne({ steamId: A }, { $set: { banned: true } });
		expect(await codeOf(await act(`for:${id}`))).toBe("403 FORBIDDEN");
		expect(await votesOf(id)).toEqual([0, 0]);
	});
});
