// Saving a campaign contract through the API (titantf/titan#2089).
import { expect, test } from "bun:test";
import type { FactorySetDetail } from "@hype/contracts/challenge-factory";
import {
	ChallengeModel,
	ChallengeRewardModel,
	ChallengeSetModel,
	LawModuleModel,
	mongoose,
	StoreItemModel,
} from "@hype/db";

import { loadParityAdminSuite } from "../admin/parity-admin.fixtures";

const { call, staff } = await loadParityAdminSuite();

test("the reward limit counts an item id in capital letters too", async () => {
	const kill = await LawModuleModel.create({ code: "kill" });
	const trail = await StoreItemModel.create({
		legacyId: 1,
		name: "Trail: Test",
		quality: "Rare",
		type: "Trail",
	});
	const pack = await ChallengeSetModel.create({
		authorId: new mongoose.Types.ObjectId(staff.mod.id),
		categoryId: new mongoose.Types.ObjectId(),
		enabled: true,
		name: "Pack",
		rewardRequirement: -1,
	});
	const step = await ChallengeModel.create({
		lawModuleId: kill._id,
		name: "One",
		parameters: "scout!SELF",
		points: 5,
		setId: pack._id,
	});
	await ChallengeRewardModel.create({
		challengeId: step._id,
		itemId: trail._id,
		quantity: 5,
	});

	const path = `/api/challenges/factory/sets/${pack._id}`;
	const opened = await call("GET", path, { user: staff.mod });
	expect(opened.status).toBe(200);
	const { set } = (await opened.json()) as { set: FactorySetDetail };
	const save = (rewards: { itemId: string; quantity: number }[]) =>
		call("PUT", `${path}/content`, {
			body: {
				description: set.description,
				name: set.name,
				newPlayersOnly: set.newPlayersOnly,
				rewardRequirement: set.rewardRequirement,
				rewards: [],
				steps: [
					{
						description: "",
						id: String(step._id),
						name: "One",
						points: [5],
						rewards,
					},
				],
				version: set.version,
			},
			user: staff.mod,
		});

	const five = { itemId: String(trail._id), quantity: 5 };
	const refused = await save([
		five,
		{ ...five, itemId: five.itemId.toUpperCase() },
	]);
	expect(refused.status).toBe(400);
	expect(await refused.json()).toMatchObject({
		error: {
			code: "INVALID_INPUT",
			message: "A reward can have at most 5 of the same item.",
		},
	});
	expect((await save([five])).status).toBe(200);
});
