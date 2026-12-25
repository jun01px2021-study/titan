// The live status of the arcade page (#2044): what everybody may see, what is
// the viewer's own, what a player under 18 gets, and that a game that cannot
// be read leaves the others alone.
import { beforeEach, describe, expect, test } from "bun:test";
import { dailyNumber } from "@hype/contracts/climb-engine";
import { ClimbBestModel, mongoose, ProfileModel } from "@hype/db";

import {
	clearCollections,
	makeUser,
	setupTestDb,
	type TestUser,
} from "../casino/test-helpers";
import { createCoinflip } from "../coinflip/coinflips";
import { arcadeOverview } from "./overview";
import {
	blackjackStatus,
	crashStatus,
	rouletteStatus,
} from "./overview-chance";

setupTestDb("arcade_overview");
beforeEach(async () => {
	await clearCollections();
	await ClimbBestModel.deleteMany({});
});

const viewerOf = ({ id, steamId }: TestUser, minor = false) => ({
	id,
	minor,
	steamId,
});

const climbed = (user: TestUser, floor: number) =>
	ClimbBestModel.create({
		cls: "scout",
		day: dailyNumber(),
		floor,
		reachedAt: new Date(),
		runId: new mongoose.Types.ObjectId(),
		userId: user.userId,
	});

describe("the arcade page's live status", () => {
	test("a visitor gets the public numbers and nothing of a player", async () => {
		const host = await makeUser({ luckycoins: 100 }, "Host");
		await createCoinflip(host, 1, 10);
		await createCoinflip(host, 2, 25);
		await climbed(host, 14);
		const seen = await arcadeOverview(null);
		expect(seen.coinflips).toEqual({ best: 25, open: 2 });
		expect(seen.climb).toMatchObject({
			best: null,
			leader: { floor: 14, name: "Host", you: false },
		});
		expect(seen.lottery).toMatchObject({ mine: null, ticketCount: 0 });
		expect(seen.giveaways).toEqual({ active: 0, nextEndsAt: null, pot: 0 });
		expect(seen.jackpot).toMatchObject({ drawAt: null, players: 0 });
		expect(seen.safe?.attemptCount).toBe(0);
		expect(seen.farm).toEqual({ me: null });
		expect(seen.fortune).toEqual({ me: null });
		expect(seen.daily?.me).toBeNull();
	});

	test("a player gets their own numbers beside the shared ones", async () => {
		const [first, second] = [await makeUser(), await makeUser()];
		await climbed(first, 20);
		await climbed(second, 9);
		const [one, two] = await Promise.all([
			arcadeOverview(viewerOf(first)),
			arcadeOverview(viewerOf(second)),
		]);
		expect(one.climb).toMatchObject({ best: 20, leader: { you: true } });
		expect(two.climb).toMatchObject({
			best: 9,
			leader: { floor: 20, you: false },
		});
		expect(two.lottery?.mine).toBe(0);
		expect(two.daily?.me).toMatchObject({
			claim: "ready",
			coins: 0,
			played: 0,
		});
		expect(two.farm?.me).toMatchObject({ growing: 0, ready: 0 });
		expect(two.fortune?.me).toMatchObject({ bonusReady: true, hits: 0 });
	});

	test("the tables answer when nobody plays at them", async () => {
		const nobody = { coins: 0, players: 0 };
		expect(await blackjackStatus()).toEqual(nobody);
		expect(await crashStatus()).toEqual({ ...nobody, startsAt: null });
		expect(await rouletteStatus()).toEqual({ ...nobody, spinsAt: null });
	});

	test("a player under 18 gets only the games that are open to them", async () => {
		const seen = await arcadeOverview(viewerOf(await makeUser(), true));
		const sent = Object.entries(seen).flatMap(([game, part]) =>
			part ? [game] : []
		);
		expect(
			sent.filter(
				(game) => !["climb", "farm", "fishing", "mine"].includes(game)
			)
		).toEqual([]);
		expect(sent).toContain("climb");
		expect(sent).toContain("farm");
	});

	test("a game that cannot be read does not take the others down", async () => {
		const user = await makeUser();
		await ProfileModel.deleteOne({ userId: user.userId });
		const seen = await arcadeOverview(viewerOf(user));
		expect(seen.farm).toBeNull();
		expect(seen.safe).not.toBeNull();
		expect(seen.climb).not.toBeNull();
	});
});
