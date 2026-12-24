// The rarity of a daily contract (#193): it drops less often, pays more and
// takes the place of the HARD flag. One without a rarity stays as it was.
//
// Run: TEST_DATABASE_URL=mongodb://127.0.0.1:27017/hype_test_game_quests-law?replicaSet=rs0 \
//      bun test src/services/game/quests-law/quest-rarity
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";

import {
	DAILY_RARITIES,
	DAILY_RARITY_RULES,
	type DailyRarity,
} from "@hype/contracts/daily-contract-rules";
import { ITEM_QUALITIES } from "@hype/contracts/items";
import {
	GameQuestDefModel,
	GameQuestStateModel,
	mongoose,
	PlayerQuestModel,
	ProfileModel,
	QuestModel,
} from "@hype/db";
import { QUEST_RARITIES, QuestsSectionSchema } from "@hype/game-contract";

import type { App } from "../../../app";
import { buildHub } from "../../progression/hub/hub";
import { clearGameDb, setupGameTests } from "../testing/setup";
import { createSimServer, type SimServer } from "../testing/sim";
import type { BattlepassStatus } from "./battlepass";
import { offerWeight } from "./quest-offers";
import { heldQuest, isHard, questReward, rarityField } from "./quest-rows";

const A = "76561198000004321";
const GOAL = 10;

const NO_PASS: BattlepassStatus = { campaign: null, level: 0, xp: 0 };
const OPEN_PASS: BattlepassStatus = {
	campaign: {
		_id: new mongoose.Types.ObjectId(),
		endsAt: new Date(0),
		maxLevel: 10,
		name: "",
		slug: "",
		startsAt: new Date(0),
	},
	level: 0,
	xp: 0,
};

describe("the names", () => {
	test("are the same for the site and the game, and are item rarities", () => {
		expect([...DAILY_RARITIES]).toEqual([...QUEST_RARITIES]);
		const inOrder = ITEM_QUALITIES.filter((quality) =>
			(DAILY_RARITIES as readonly string[]).includes(quality)
		);
		expect(inOrder).toEqual([...DAILY_RARITIES]);
	});

	test("a higher one drops less often and pays more", () => {
		const rules = DAILY_RARITIES.map((rarity) => DAILY_RARITY_RULES[rarity]);
		let last = { dropWeight: 1, rewardFactor: 1 };
		for (const rule of rules) {
			expect(rule.dropWeight).toBeLessThan(last.dropWeight);
			expect(rule.dropWeight).toBeGreaterThan(0);
			expect(rule.rewardFactor).toBeGreaterThan(last.rewardFactor);
			last = rule;
		}
	});
});

describe("the reward", () => {
	test("is that of a normal one times the factor", () => {
		const paid = (rarity: DailyRarity) =>
			questReward({ rarity, reward: 5 }, NO_PASS);
		expect(DAILY_RARITIES.map(paid)).toEqual([
			{ battlepassXp: 0, gems: 125, xp: 2500 },
			{ battlepassXp: 0, gems: 150, xp: 3000 },
			{ battlepassXp: 0, gems: 200, xp: 4000 },
			{ battlepassXp: 0, gems: 250, xp: 5000 },
		]);
	});

	test("does not add to Hard: the rarity takes its place", () => {
		const both = { rarity: "Rare", reward: 10 };
		expect(isHard(both)).toBe(false);
		expect(questReward(both, NO_PASS)).toEqual(
			questReward({ rarity: "Rare", reward: 5 }, NO_PASS)
		);
	});

	test("counts for a battle pass, its own reward and Titan+, rounded up once", () => {
		const pay = { battlepassXp: 3, gems: 7, xp: 101 };
		expect([
			questReward({ rarity: "Rare", reward: 5 }, OPEN_PASS),
			questReward({ pay, rarity: "Uncommon", reward: 5 }, OPEN_PASS),
			questReward({ plusOnly: true, rarity: "Rare", reward: 5 }, NO_PASS),
			questReward({ pay, plusOnly: true, rarity: "Uncommon" }, NO_PASS),
		]).toEqual([
			{ battlepassXp: 8, gems: 0, xp: 375 },
			{ battlepassXp: 4, gems: 9, xp: 127 },
			{ battlepassXp: 0, gems: 225, xp: 4500 },
			// 7 x 1.875 and 101 x 1.875
			{ battlepassXp: 0, gems: 14, xp: 190 },
		]);
	});

	test("without a rarity, or with one nobody knows, it is as before", () => {
		for (const rarity of [undefined, null, "", "Mythic"]) {
			expect([
				questReward({ rarity, reward: 5 }, NO_PASS),
				questReward({ rarity, reward: 10 }, NO_PASS),
				questReward({ rarity, reward: 0 }, NO_PASS),
				questReward({ rarity, reward: 0 }, OPEN_PASS),
				questReward({ rarity, reward: 10 }, OPEN_PASS),
			]).toEqual([
				{ battlepassXp: 0, gems: 100, xp: 2000 },
				{ battlepassXp: 0, gems: 200, xp: 4000 },
				{ battlepassXp: 0, gems: 200, xp: 4000 },
				{ battlepassXp: 0, gems: 0, xp: 0 },
				{ battlepassXp: 10, gems: 0, xp: 250 },
			]);
			expect(isHard({ rarity, reward: 10 })).toBe(true);
			expect(rarityField({ rarity })).toEqual({});
		}
	});

	test("terms a player kept from before have no rarity", () => {
		const held = {
			code: "kill",
			description: "Get kills",
			filter: null,
			pay: null,
			points: 5,
			reward: 5,
		};
		const { quest } = heldQuest(held, "kill", {
			description: "Get kills",
			filter: null,
			points: 5,
			rarity: "Legendary",
			reward: 5,
		});
		expect(questReward(quest, NO_PASS).xp).toBe(2000);
	});
});

test("the chance of a drop goes down with the rarity, on top of how often it drops", () => {
	expect(offerWeight({})).toBe(1);
	expect(offerWeight({ dropWeight: 3, rarity: null })).toBe(3);
	expect(offerWeight({ rarity: "Mythic" })).toBe(1);
	expect(DAILY_RARITIES.map((rarity) => offerWeight({ rarity }))).toEqual([
		0.5, 0.25, 0.1, 0.04,
	]);
	expect(offerWeight({ dropWeight: 0.25, rarity: "Rare" })).toBe(0.0625);
});

describe("in the game and on the site", () => {
	let app: App;

	beforeAll(async () => {
		app = await setupGameTests(["PlayerQuest", "Quest"]);
	}, 120_000);

	beforeEach(clearGameDb);

	const profileOf = () =>
		ProfileModel.findOne({ steamId: A }).lean<{
			gems?: number;
			stats?: { questsCompleted?: number };
			userId: mongoose.Types.ObjectId;
		}>();

	/** On a server with no contract, and no drop during the test. */
	async function joined(): Promise<SimServer> {
		const sim = await createSimServer(app);
		sim.connect(A);
		await sim.flush();
		await PlayerQuestModel.deleteMany({ steamId: A });
		await GameQuestStateModel.updateOne(
			{ userId: (await profileOf())?.userId },
			{ $set: { lastDropAt: new Date(), steamId: A } },
			{ upsert: true }
		);
		return sim;
	}

	async function hold(rarity: DailyRarity | null): Promise<string> {
		const quest = await QuestModel.create({
			description: "Eliminate Opponents",
			enabled: true,
			points: GOAL,
			rarity,
			reward: 5,
		});
		await GameQuestDefModel.create({ code: "kill", questId: quest._id });
		const row = await PlayerQuestModel.create({
			progress: 0,
			questId: quest._id,
			receivedAt: new Date(Date.now() - 60_000),
			status: 0,
			steamId: A,
			userId: (await profileOf())?.userId,
		});
		return String(row._id);
	}

	test("both show it, and neither says anything without one", async () => {
		const sim = await joined();
		const ids = [await hold("Epic"), await hold(null)];
		const snap = await sim.snapshot(A, { sections: ["quests"] });
		const sections = snap.body?.sections as Record<string, unknown>;
		const { items } = QuestsSectionSchema.parse(sections.quests);
		const [epic, none] = ids.map((id) => items.find((q) => q.id === id));
		expect(epic).toMatchObject({
			hard: false,
			rarity: "Epic",
			reward: { gems: 200, xp: 4000 },
		});
		expect(none).not.toHaveProperty("rarity");

		const hub = await buildHub(String((await profileOf())?.userId));
		const cards = ids.map((id) => hub.contracts.find((c) => c.id === id));
		expect(cards[0]).toMatchObject({ hard: false, rarity: "Epic" });
		expect(cards[1]).not.toHaveProperty("rarity");
	});

	test("it pays its reward once, also when the server sends it again", async () => {
		const sim = await joined();
		const id = await hold("Legendary");
		const before = (await profileOf())?.gems ?? 0;
		sim.counter(A, `quest:${id}`, GOAL);
		sim.flushCounters(A);
		await sim.flush({ concurrent: 4 });
		await sim.drain();
		sim.counter(A, `quest:${id}`, GOAL);
		sim.flushCounters(A);
		await sim.flush({ duplicate: true });
		expect((await PlayerQuestModel.findById(id).lean())?.status).toBe(1);
		const after = await profileOf();
		expect((after?.gems ?? 0) - before).toBe(250);
		expect(after?.stats?.questsCompleted).toBe(1);
	});
});
