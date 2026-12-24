// Seed data: shop item, quest, challenge.
import {
	ChallengeCategoryModel,
	ChallengeModel,
	ChallengeRewardModel,
	ChallengeSetModel,
	CommunityChallengeModel,
	CommunityChallengeWeekModel,
	GameCommunityLawModel,
	GameQuestDefModel,
	LawModuleModel,
	type mongoose,
	QuestModel,
	StoreItemModel,
} from "@hype/db";

import {
	CHALLENGE_GOAL,
	CHALLENGE_REWARD_DOLLARS,
	QUEST_GOAL,
	SHOP_LEGACY_ID,
	SHOP_PRICE_CENTS,
} from "./game-sim-options";

/* ---------------------------------- seeding ---------------------------------- */

export type Oid = mongoose.Types.ObjectId;

export interface World {
	shopItemId: Oid;
	weekId: string;
}

export async function seedWorld(): Promise<
	World & { challengeId: Oid; questId: Oid; setId: Oid }
> {
	const [shop] = await StoreItemModel.insertMany([
		{
			function: "",
			legacyId: SHOP_LEGACY_ID,
			name: "Sim Trail",
			price: SHOP_PRICE_CENTS,
			quality: "Rare",
			type: "Trail",
		},
		{ legacyId: 2301, name: "Credits", quality: "Mythic", type: "Display" },
	]);
	const [damage, heal] = await LawModuleModel.insertMany([
		{ code: "damage" },
		{ code: "heal" },
	]);
	const community = await CommunityChallengeModel.create({
		name: "Deal 10M damage",
		points: 10_000_000,
	});
	await GameCommunityLawModel.create({
		challengeId: community._id,
		filter: { v: 1 },
		module: "damage",
	});
	const week = await CommunityChallengeWeekModel.create({
		challengeId: community._id,
		expiresAt: new Date(Date.now() + 86_400_000),
		goal: 10_000_000,
		week: 1,
	});
	const quest = await QuestModel.create({
		description: "Deal damage",
		enabled: true,
		legacyId: 9901,
		points: QUEST_GOAL,
		reward: 5,
	});
	await GameQuestDefModel.create({
		code: "damage",
		questId: quest._id,
		retired: false,
		type: "PvP",
	});
	const category = await ChallengeCategoryModel.create({
		description: "Support",
		name: "Medic",
	});
	const set = await ChallengeSetModel.create({
		categoryId: category._id,
		description: "Heal",
		enabled: true,
		name: "Field Medic",
		rewardRequirement: 0,
		unlockAt: new Date(Date.now() - 86_400_000),
	});
	const challenge = await ChallengeModel.create({
		lawModuleId: heal?._id,
		name: "Heal a lot",
		points: CHALLENGE_GOAL,
		setId: set._id,
		unlockAt: new Date(Date.now() - 86_400_000),
	});
	await ChallengeRewardModel.create({
		challengeId: challenge._id,
		itemId: (await StoreItemModel.findOne({ legacyId: 2301 }).lean())?._id,
		quantity: CHALLENGE_REWARD_DOLLARS,
	});
	if (!(shop && damage)) {
		throw new Error("seed failed");
	}
	return {
		challengeId: challenge._id as Oid,
		questId: quest._id as Oid,
		setId: set._id as Oid,
		shopItemId: shop._id as Oid,
		weekId: String(week._id),
	};
}
