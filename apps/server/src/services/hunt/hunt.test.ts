// The Hunt (#387) on the game servers: where a card is hidden, one copy per
// card, two claims at once, a claim after the map ended, the clues, and that
// nothing happens while no hunt runs.
//
// Run: bun test src/services/hunt/hunt.test.ts
import {
	beforeAll,
	beforeEach,
	describe,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";
import { huntAnswerSchema } from "@hype/contracts/hunt";
import {
	HuntCardModel,
	HuntModel,
	InventoryItemModel,
	type mongoose,
	StoreItemModel,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";
import {
	type HuntGameResponse,
	HuntGameResponseSchema,
} from "@hype/game-contract";

import type { App } from "../../app";
import type { EventCtx } from "../game/core/registry";
import {
	A,
	B,
	join,
	ok,
	run,
} from "../game/presentation-gamemodes/presentation-gamemodes.fixtures";
import { clearGameDb, setupGameTests } from "../game/testing/setup";
import { createSimServer, type SimServer } from "../game/testing/sim";
import { endCopies } from "../inventory/item-gateway";
import { grantItems } from "../inventory/items";
import { cancelHunt } from "./admin";
import { applyHuntCardClaim, gameHunt } from "./game";
import {
	cardRow,
	findCard,
	HUNT_TEST_MODELS,
	huntRow,
	MAP,
	makePlayer,
	makeServer,
	type Player,
	runHunt,
	STAFF,
	setLive,
} from "./hunt.fixtures";
import { MINUTE_MS } from "./hunts";
import { chatName } from "./news";
import { tendHunt } from "./place";
import { publicHunt } from "./view";

setDefaultTimeout(30_000);

let app: App;
let a: Player;
let b: Player;

interface Claim {
	card: number | null;
	found: number;
	result: string;
}

const PLACED = { cover: "inside", near: "flag", side: "red" } as const;

const poll = async (sim: SimServer, map = MAP): Promise<HuntGameResponse> => {
	const res = await sim.request("GET", `/hunt?map=${map}`);
	expect(res.status).toBe(200);
	return HuntGameResponseSchema.parse(await res.json());
};

/** Hides the next card on `sim` and says it is there; its placement id. */
async function hideOn(sim: SimServer): Promise<string> {
	await setLive(sim.serverId);
	expect((await tendHunt()).hidden).toBe(1);
	const { card } = await poll(sim);
	const placement = card?.placement ?? "";
	expect(placement).not.toBe("");
	const r = await run(sim, "hunt.card.placed", null, { ...PLACED, placement });
	expect(ok<{ live: boolean }>(r).live).toBe(true);
	return placement;
}

/** The claim itself, so that two can run at the very same moment. */
const claimNow = (player: Player, serverId: Player["userId"], place: string) =>
	withTransaction((session: mongoose.ClientSession) =>
		applyHuntCardClaim(
			{
				audit: () => undefined,
				profile: { name: "Finder" },
				receivedAt: new Date(),
				retry: (code: string) => {
					throw new Error(code);
				},
				rewards: {
					grant: async (_userId: unknown, [reward]: { itemRef: string }[]) => {
						const card = await StoreItemModel.findById(reward?.itemRef).lean();
						if (!card) {
							throw new Error("no such item");
						}
						const ids = await grantItems(player, card._id, 1, session, {
							cause: { activity: "hunt", origin: "drop" },
						});
						return { items: [{ inventoryIds: ids.map(String) }] };
					},
				},
				server: { _id: serverId },
				session,
				steamId: player.steamId,
				type: "hunt.card.claim",
				userId: player.userId,
			} as unknown as EventCtx,
			{ placement: place }
		)
	);

beforeAll(async () => {
	app = await setupGameTests(HUNT_TEST_MODELS);
}, 120_000);

beforeEach(async () => {
	await clearGameDb();
	a = await makePlayer(A);
	b = await makePlayer(B);
});

describe("without a running hunt", () => {
	test("no card, no news, no page and no write", async () => {
		const sim = await createSimServer(app);
		await join(sim, [A]);
		await setLive(sim.serverId);
		expect(await tendHunt()).toEqual({ closed: 0, hidden: 0, returned: 0 });
		expect(await poll(sim)).toMatchObject({ card: null, news: [] });
		expect(await publicHunt()).toEqual({
			hunt: null,
			next: null,
			returnDays: null,
		});
		const claim = await run(sim, "hunt.card.claim", A, { placement: "x" });
		expect(ok<Claim>(claim)).toEqual({ card: null, found: 0, result: "gone" });
		const placed = await run(sim, "hunt.card.placed", null, {
			...PLACED,
			placement: "x",
		});
		expect(ok<{ live: boolean }>(placed).live).toBe(false);
		expect(await HuntCardModel.countDocuments()).toBe(0);
	});
});

describe("hiding a card", () => {
	test("only on our own servers with players on a real map", async () => {
		await runHunt();
		await setLive(await makeServer({ trust: "community" }));
		await setLive(await makeServer({ tags: ["afk"] }));
		await setLive(await makeServer({ tags: ["idle"] }));
		await setLive(await makeServer(), { bots: 2, players: 0 });
		await setLive(await makeServer(), { map: "achievement_idle" });
		expect((await tendHunt()).hidden).toBe(0);
		// `players` is people only: more bots than people change nothing (#1526).
		const good = await makeServer();
		await setLive(good, { bots: 5, players: 3 });
		expect((await tendHunt()).hidden).toBe(1);
		expect(String((await cardRow(1)).placement?.serverId)).toBe(good);
	});

	test("one card at a time, and only its server hears of it", async () => {
		await runHunt();
		const first = await makeServer();
		const second = await makeServer();
		await setLive(first);
		await setLive(second);
		await Promise.all([tendHunt(), tendHunt()]);
		const out = await HuntCardModel.find({ placement: { $ne: null } }).lean();
		expect(out.map((row) => row.card)).toEqual([1]);
		const answers = await Promise.all([
			gameHunt(first, MAP),
			gameHunt(second, MAP),
		]);
		expect(answers.filter(({ card }) => card !== null)).toHaveLength(1);
	});

	test("a silent server loses the card, and it moves to another", async () => {
		await runHunt();
		const first = await makeServer();
		await setLive(first);
		await tendHunt();
		const second = await makeServer();
		await setLive(second);
		const before = await cardRow(1);
		await HuntCardModel.updateOne(
			{ _id: before._id },
			{
				$set: { "placement.placedAt": new Date(Date.now() - 6 * MINUTE_MS) },
			}
		);
		expect(await tendHunt()).toEqual({ closed: 1, hidden: 1, returned: 0 });
		const after = await cardRow(1);
		expect(String(after.placement?.serverId)).toBe(second);
		expect(after.placement?.id).not.toBe(before.placement?.id);
	});
});

describe("claiming a card", () => {
	test("one copy: the first player gets it, the next is told it is gone", async () => {
		await runHunt();
		const sim = await createSimServer(app);
		await join(sim, [A, B]);
		const placement = await hideOn(sim);
		const first = await run(sim, "hunt.card.claim", A, { placement });
		expect(ok<Claim>(first)).toEqual({ card: 1, found: 1, result: "yours" });
		const second = await run(sim, "hunt.card.claim", B, { placement });
		expect(ok<Claim>(second)).toEqual({ card: null, found: 1, result: "gone" });
		// The answer got lost and the player asks again: still one copy.
		const again = await run(sim, "hunt.card.claim", A, { placement });
		expect(ok<Claim>(again)).toEqual({ card: 1, found: 1, result: "yours" });
		const row = await cardRow(1);
		const copies = await InventoryItemModel.find({ itemId: row.itemId }).lean();
		expect(copies).toHaveLength(1);
		expect(String(copies[0]?.userId)).toBe(String(a.userId));
		expect(copies[0]?.serial).toBe(row.serial ?? -1);
		expect(row).toMatchObject({ foundMap: MAP, placement: null });
		// The next card waits for the gap.
		await setLive(sim.serverId);
		expect((await tendHunt()).hidden).toBe(0);
		await HuntModel.updateOne({ number: 1 }, { $set: { nextAt: new Date(0) } });
		expect((await tendHunt()).hidden).toBe(1);
		expect((await cardRow(2)).placement).not.toBeNull();
	});

	test("two at the same moment: one copy, one finder", async () => {
		await runHunt();
		const server = await makeServer();
		await setLive(server);
		await tendHunt();
		const { card } = await gameHunt(server, MAP);
		const place = (await cardRow(1)).placement;
		if (!(card && place)) {
			throw new Error("no card is out");
		}
		const results = await Promise.all([
			claimNow(a, place.serverId, card.placement),
			claimNow(b, place.serverId, card.placement),
		]);
		expect(results.map(({ result }) => result).sort()).toEqual([
			"gone",
			"yours",
		]);
		const row = await cardRow(1);
		expect(
			await InventoryItemModel.countDocuments({ itemId: row.itemId })
		).toBe(1);
	});

	test("after the map ended the claim gives nothing, and the card is free", async () => {
		await runHunt();
		const sim = await createSimServer(app);
		await join(sim, [A]);
		const placement = await hideOn(sim);
		expect((await poll(sim, "koth_harvest_final")).card).toBeNull();
		const late = await run(sim, "hunt.card.claim", A, { placement });
		expect(ok<Claim>(late).result).toBe("gone");
		expect(await cardRow(1)).toMatchObject({ foundBy: null, placement: null });
	});

	test("after staff ended the hunt nobody finds its card", async () => {
		await runHunt();
		const sim = await createSimServer(app);
		await join(sim, [A]);
		const placement = await hideOn(sim);
		await cancelHunt(STAFF, 1);
		const late = await run(sim, "hunt.card.claim", A, { placement });
		expect(ok<Claim>(late).result).toBe("gone");
		expect((await poll(sim)).card).toBeNull();
	});

	test("a card that was used up can be found again", async () => {
		await runHunt();
		const serial = await findCard(a, 1);
		expect((await tendHunt()).returned).toBe(0);
		const copy = await InventoryItemModel.findOne({ serial }).lean();
		if (!copy) {
			throw new Error("no copy");
		}
		await withTransaction((session: mongoose.ClientSession) =>
			endCopies(a.userId, [copy._id], { event: "used", via: "craft" }, session)
		);
		expect((await tendHunt()).returned).toBe(1);
		expect(await cardRow(1)).toMatchObject({ foundBy: null, serial: null });
	});
});

describe("what players read", () => {
	test("the clues come one by one, and never name the server", async () => {
		await runHunt();
		const sim = await createSimServer(app, { name: "Secret server" });
		await join(sim, [A]);
		await hideOn(sim);
		const start = (await cardRow(1)).placement?.confirmedAt?.getTime() ?? 0;
		const at = async (minutes: number) => {
			const answer = await publicHunt(new Date(start + minutes * MINUTE_MS));
			huntAnswerSchema.parse(answer);
			expect(JSON.stringify(answer)).not.toContain(sim.serverId);
			expect(JSON.stringify(answer)).not.toContain("Secret server");
			return answer.hunt?.now;
		};
		expect(await at(1)).toMatchObject({
			card: 1,
			clues: [{ kind: "mode", text: "On a Payload map" }],
			nextClueAt: new Date(start + 6 * MINUTE_MS).toISOString(),
			phase: "hidden",
		});
		expect((await at(7))?.clues.at(-1)).toEqual({
			kind: "map",
			text: `The map is ${MAP}`,
		});
		expect(await at(13)).toMatchObject({ nextClueAt: null });
		expect((await at(13))?.clues.at(-1)).toEqual({
			kind: "area",
			text: "On the RED side, inside, near the intel.",
		});
	});

	test("every server gets the news of a card and of a find", async () => {
		await runHunt();
		const sim = await createSimServer(app);
		const other = await createSimServer(app);
		await join(sim, [A]);
		const placement = await hideOn(sim);
		expect((await poll(other)).news.map(({ id }) => id).sort()).toEqual([
			"hunt:1:start",
			`hunt:${placement}:out`,
		]);
		await run(sim, "hunt.card.claim", A, { placement });
		const { news } = await poll(other);
		expect(news.map(({ id }) => id).sort()).toEqual([
			"hunt:1:start",
			`hunt:${placement}:found`,
		]);
		expect(news.map(({ text }) => text).join(" ")).toContain(
			"found the Scout Card! 1 of 9"
		);
	});

	test("a name can't bring colours into the chat", () => {
		expect(chatName("\u0007FF0000Bad{red}")).toBe("FF0000Badred");
		expect(chatName("  ")).toBe("A player");
	});

	test("the next card waits until the time staff set", async () => {
		await runHunt();
		expect((await huntRow()).nextAt).not.toBeNull();
		expect((await publicHunt()).hunt?.now).toMatchObject({
			card: 1,
			clues: [],
			phase: "waiting",
		});
	});
});
