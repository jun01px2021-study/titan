// The side panel's Auto mode is the default (#1419): players who had chosen
// what they track stay on Manual, once, and a choice made since is kept.
import { describe, expect, test } from "bun:test";
import {
	mongoose,
	PlayerTrackingModel,
	ProfileModel,
	UserChallengeModel,
} from "@hype/db";
import type { TrackedRef } from "@hype/game-contract";

import {
	makePlayer,
	type Player,
	setupHistoryDb,
} from "../../inventory/history-test-helpers";
import { settingsBody } from "../core/settings";
import { keepChosenPanelsOnce } from "./side-panel-backfill";

setupHistoryDb();

const NOW = new Date("2026-12-22T12:00:00Z");
const TEAM: TrackedRef = { id: "team", kind: "team" };
const ref = (kind: TrackedRef["kind"]): TrackedRef => ({
	id: String(new mongoose.Types.ObjectId()),
	kind,
});

const track = (player: Player, items: TrackedRef[], autoTrack = true) =>
	PlayerTrackingModel.create({
		autoTrack,
		items,
		updatedAt: NOW,
		userId: player.userId,
	});

/** 1 = Auto, 0 = Manual, as the game reads it. */
async function panelOf(player: Player): Promise<number> {
	const profile = await ProfileModel.findOne({ userId: player.userId }).lean();
	return settingsBody(profile).sidePanel;
}

describe("side panel: chosen lists stay on Manual", () => {
	test("only players with a list or pins of their own", async () => {
		const [fresh, contract, challenge, noTeam, noAuto, pinned] =
			await Promise.all([
				makePlayer("fresh"),
				makePlayer("contract"),
				makePlayer("challenge"),
				makePlayer("noTeam"),
				makePlayer("noAuto"),
				makePlayer("pinned"),
			]);
		await Promise.all([
			// Written by taking a contract: not a choice.
			track(contract, [ref("contract"), TEAM]),
			track(challenge, [TEAM, ref("challenge")]),
			track(noTeam, [ref("contract")]),
			track(noAuto, [TEAM], false),
			UserChallengeModel.create({
				challengeId: new mongoose.Types.ObjectId(),
				pinned: true,
				setId: new mongoose.Types.ObjectId(),
				steamId: pinned.steamId,
				userId: pinned.userId,
			}),
		]);

		expect(await keepChosenPanelsOnce(NOW)).toEqual({ changed: 4, chosen: 4 });
		const all = [fresh, contract, challenge, noTeam, noAuto, pinned];
		expect(await Promise.all(all.map(panelOf))).toEqual([1, 1, 0, 0, 0, 0]);

		// Once: a list changed later says nothing about the mode.
		await track(fresh, [ref("quest")]);
		expect(await keepChosenPanelsOnce(NOW)).toBeNull();
		expect(await panelOf(fresh)).toBe(1);
	});

	test("a choice made before the step ran is kept", async () => {
		const player = await makePlayer("chose");
		await track(player, [ref("quest")]);
		await ProfileModel.updateOne(
			{ userId: player.userId },
			{ $set: { "gameSettings.sidePanel": 1 } }
		);
		expect(await keepChosenPanelsOnce(NOW)).toEqual({ changed: 0, chosen: 1 });
		expect(await panelOf(player)).toBe(1);
	});
});
