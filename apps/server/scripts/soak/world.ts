// What the run plays with: shop item, quest, challenge, contract, community
// goal, and the players' accounts.
import { credit, db, type Oid } from "./env";
import {
	CHALLENGE_GOAL,
	CHALLENGE_REWARD_DOLLARS,
	CONTRACT_DAMAGE,
	CONTRACT_KILLS,
	CONTRACT_REWARD_DOLLARS,
	QUEST_GOAL,
	SEED_CREDITS_CENTS,
	SHOP_LEGACY_ID,
	SHOP_PRICE_CENTS,
} from "./options";
import { players } from "./players";

/* ---------------------------------- world ----------------------------------- */

interface World {
	challengeId: Oid;
	contractId: Oid;
	questId: Oid;
	setId: Oid;
	shopItemId: Oid;
	weekId: string;
}

export async function seedWorld(): Promise<World> {
	const {
		ChallengeCategoryModel,
		ChallengeModel,
		ChallengeRewardModel,
		ChallengeSetModel,
		CommunityChallengeModel,
		CommunityChallengeWeekModel,
		ContractModel,
		ContractTaskModel,
		GameCommunityLawModel,
		GameContractMetaModel,
		GameContractRewardModel,
		GameQuestDefModel,
		LawModuleModel,
		QuestModel,
		StoreItemModel,
	} = db;
	const [shop, credits] = await StoreItemModel.insertMany([
		{
			function: "",
			legacyId: SHOP_LEGACY_ID,
			name: "Soak Trail",
			price: SHOP_PRICE_CENTS,
			quality: "Rare",
			type: "Trail",
		},
		{ legacyId: 2301, name: "Credits", quality: "Mythic", type: "Display" },
	]);
	const [, heal, kill] = await LawModuleModel.insertMany([
		{ code: "damage" },
		{ code: "heal" },
		{ code: "kill" },
	]);
	const damage = await LawModuleModel.findOne({ code: "damage" }).lean();
	const community = await CommunityChallengeModel.create({
		name: "Deal 1B damage",
		points: 1_000_000_000,
	});
	await GameCommunityLawModel.create({
		challengeId: community._id,
		filter: { v: 1 },
		module: "damage",
	});
	const week = await CommunityChallengeWeekModel.create({
		challengeId: community._id,
		expiresAt: new Date(Date.now() + 7 * 86_400_000),
		goal: 1_000_000_000,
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
		itemId: credits?._id,
		quantity: CHALLENGE_REWARD_DOLLARS,
	});
	const c = await ContractModel.create({
		description: "Soak contract",
		enabled: true,
		name: "Soak Sweeper",
	});
	await GameContractMetaModel.create({
		author: "Soak",
		contractId: c._id,
		level: 2,
		scoreGoal: 0,
		timeLimitSeconds: 86_400,
	});
	await ContractTaskModel.insertMany([
		{
			contractId: c._id,
			description: "Kills",
			goal: CONTRACT_KILLS,
			lawModuleId: kill?._id,
		},
		{
			contractId: c._id,
			description: "Damage",
			goal: CONTRACT_DAMAGE,
			lawModuleId: damage?._id,
		},
	]);
	await GameContractRewardModel.create({
		contractId: c._id,
		itemId: credits?._id,
		quantity: CONTRACT_REWARD_DOLLARS,
	});
	return {
		challengeId: challenge._id as Oid,
		contractId: c._id as Oid,
		questId: quest._id as Oid,
		setId: set._id as Oid,
		shopItemId: shop?._id as Oid,
		weekId: String(week._id),
	};
}

export let worldRef: World;

export function setWorld(world: World) {
	worldRef = world;
}

export async function provision(world: World) {
	const {
		ContractRunModel,
		ContractTaskModel,
		GameQuestStateModel,
		PlayerQuestModel,
		ProfileModel,
		UserChallengeModel,
	} = db;
	const templates = await ContractTaskModel.find({
		contractId: world.contractId,
		runId: null,
	}).lean();
	for (const p of players) {
		// biome-ignore lint/performance/noAwaitInLoops: sequential provisioning
		const profile = await ProfileModel.findOne({ steamId: p.steamId }).lean();
		if (!profile) {
			throw new Error(`no profile for ${p.steamId}`);
		}
		p.userId = profile.userId as Oid;
		await credit(profile.userId, "credits", SEED_CREDITS_CENTS, {
			reason: "soak.seed",
		});
		await GameQuestStateModel.updateOne(
			{ userId: profile.userId },
			{ $set: { lastDropAt: new Date(), steamId: p.steamId } },
			{ upsert: true }
		);
		const pq = await PlayerQuestModel.create({
			progress: 0,
			questId: world.questId,
			receivedAt: new Date(Date.now() - 60_000),
			status: 0,
			steamId: p.steamId,
			userId: profile.userId,
		});
		p.questId = String(pq._id);
		if (p.medic) {
			const uc = await UserChallengeModel.create({
				challengeId: world.challengeId,
				setId: world.setId,
				steamId: p.steamId,
				userId: profile.userId,
			});
			p.challengeId = String(uc._id);
		}
		const run = await ContractRunModel.create({
			acceptedAt: new Date(),
			contractId: world.contractId,
			score: 0,
			status: "active",
			steamId: p.steamId,
			userId: profile.userId,
		});
		p.runId = String(run._id);
		const tasks = await ContractTaskModel.insertMany(
			templates.map((t) => ({
				contractId: world.contractId,
				data: { templateId: String(t._id) },
				description: t.description ?? "",
				goal: t.goal ?? 0,
				lawModuleId: t.lawModuleId,
				progress: 0,
				runId: run._id,
			}))
		);
		p.taskKillId = String(tasks[0]?._id);
		p.taskDamageId = String(tasks[1]?._id);
	}
}
