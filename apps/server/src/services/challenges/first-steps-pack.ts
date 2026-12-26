// First steps (titantf/titan#2089): the contract that starts by itself when a
// new player joins for the first time (./first-steps.ts). Three small steps that
// every mode can do, each paid at once, the third with a trail to equip right
// there, and a fourth for the next day that pays more.
//
// The `challenges-ensure-season-pack` job makes it once. After that it is
// staff's: they change its steps, goals and rewards or switch it off in the
// admin, and nothing here writes to it again.
import {
	ChallengeModel,
	ChallengeSetModel,
	LawModuleModel,
	type mongoose,
} from "@hype/db";
import { isDuplicateKeyError } from "@hype/db/lib/errors";
import { withTransaction } from "@hype/db/lib/tx";

import {
	ensureFirstStepsTrail,
	FIRST_STEPS_TRAIL_ID,
} from "../inventory/first-steps-item";
import { packRewards, writePackRewards } from "./pack-rewards";
import {
	categoryId,
	type EnsurePackResult,
	fillCategoryBanner,
	type SeasonReward,
} from "./season-pack";

export const FIRST_STEPS_KEY = "first-steps";

/** The group the contract sits in, with its picture. */
const FIRST_STEPS_CATEGORY = {
	banner: "/art/challenges/first-steps.webp",
	category: "New players",
};

/** Store items the steps pay (legacy ids). */
const XP_ITEM = 2302;
const GEMS_ITEM = 2303;
const EPIC_CHEST = 2517;

/** Long enough to be the next day, short enough for a late first evening. */
const NEXT_DAY_HOURS = 10;

interface FirstStep {
	description: string;
	/** What finishes it; any one of them when there are several. */
	goals: { module: string; name: string; points: number }[];
	name: string;
	opensAfterHours?: number;
	rewards: SeasonReward[];
}

export const FIRST_STEPS: readonly FirstStep[] = [
	{
		description: "Play for 3 minutes on any Titan server.",
		goals: [{ module: "play_active", name: "Play 3 minutes", points: 3 }],
		name: "Join the fight",
		rewards: [
			{ itemLegacyId: XP_ITEM, quantity: 1000 },
			{ itemLegacyId: GEMS_ITEM, quantity: 25 },
		],
	},
	{
		description: "Take out 5 enemies, finish a wave or play for 8 minutes.",
		goals: [
			{ module: "kill", name: "Take out 5 enemies", points: 5 },
			{ module: "play_wave", name: "Finish a wave", points: 1 },
			{ module: "play_active", name: "Play 8 minutes", points: 8 },
		],
		name: "Make your mark",
		rewards: [
			{ itemLegacyId: XP_ITEM, quantity: 2000 },
			{ itemLegacyId: GEMS_ITEM, quantity: 50 },
		],
	},
	{
		description:
			"Type !inv to open your inventory. It pays a trail: put it on with !equip.",
		goals: [{ module: "open_inventory", name: "Type !inv", points: 1 }],
		name: "Get your first item",
		rewards: [{ itemLegacyId: FIRST_STEPS_TRAIL_ID, quantity: 1 }],
	},
	{
		description: "Come back the next day and play for 5 minutes.",
		goals: [{ module: "play_active", name: "Play 5 minutes", points: 5 }],
		name: "Play again tomorrow",
		opensAfterHours: NEXT_DAY_HOURS,
		rewards: [
			{ itemLegacyId: EPIC_CHEST, quantity: 1 },
			{ itemLegacyId: XP_ITEM, quantity: 5000 },
			{ itemLegacyId: GEMS_ITEM, quantity: 150 },
		],
	},
];

/** A step's goal as a challenge stores it: one module, or any of several. */
function goalFields(
	{ goals }: FirstStep,
	moduleIds: ReadonlyMap<string, mongoose.Types.ObjectId>
) {
	const [only] = goals;
	if (only && goals.length === 1) {
		return { lawModuleId: moduleIds.get(only.module), points: only.points };
	}
	return {
		completion: "any" as const,
		objectives: goals.map(({ module, name, points }) => ({
			lawModuleId: moduleIds.get(module),
			map: "",
			name,
			parameters: "",
			points,
		})),
		points: 1,
	};
}

/** Puts the contract in place when it was never made. */
export async function ensureFirstStepsPack(
	now = new Date()
): Promise<EnsurePackResult> {
	const key = FIRST_STEPS_KEY;
	await fillCategoryBanner(FIRST_STEPS_CATEGORY);
	if (await ChallengeSetModel.exists({ seasonKey: key })) {
		return { created: false, key, reason: "exists" };
	}
	const codes = [
		...new Set(FIRST_STEPS.flatMap(({ goals }) => goals.map((g) => g.module))),
	];
	const modules = await LawModuleModel.find(
		{ code: { $in: codes } },
		{ code: 1 }
	).lean();
	const moduleIds = new Map(modules.map((m) => [m.code, m._id]));
	const missing = codes.filter((code) => !moduleIds.has(code));
	if (missing.length > 0) {
		return { created: false, key, missing, reason: "missing-modules" };
	}
	await ensureFirstStepsTrail();
	const rewards = await packRewards({
		challenges: FIRST_STEPS.map(
			({ description, goals, name, rewards: pays }) => ({
				description,
				module: goals[0]?.module ?? "",
				name,
				points: goals[0]?.points ?? 1,
				rewards: pays,
			})
		),
	});
	if ("missing" in rewards) {
		const { missing: items } = rewards;
		return { created: false, key, missing: items, reason: "missing-items" };
	}
	const { banner, category: group } = FIRST_STEPS_CATEGORY;
	const category = await categoryId(group, banner);
	try {
		const setId = await withTransaction(async (session) => {
			const [set] = await ChallengeSetModel.create(
				[
					{
						authorId: null,
						categoryId: category,
						description:
							"Your first minutes on Titan. Every step pays at once, and the last one is worth coming back for tomorrow.",
						enabled: true,
						expiresAt: null,
						name: "First steps",
						newPlayersOnly: true,
						publishedAt: now,
						rewardRequirement: -1,
						seasonKey: key,
						unlockAt: now,
					},
				],
				{ session }
			);
			if (!set) {
				throw new Error("insert failed");
			}
			const steps = await ChallengeModel.insertMany(
				FIRST_STEPS.map((step, position) => ({
					...goalFields(step, moduleIds),
					authorId: null,
					description: step.description,
					name: step.name,
					...(step.opensAfterHours && {
						opensAfterHours: step.opensAfterHours,
					}),
					position,
					publishedAt: now,
					setId: set._id,
					unlockAt: now,
				})),
				{ session }
			);
			await writePackRewards(
				rewards,
				set._id,
				steps.map((step) => step._id),
				session
			);
			return String(set._id);
		});
		return { created: true, key, setId };
	} catch (error) {
		// Two runs at once: the other one made it.
		if (isDuplicateKeyError(error)) {
			return { created: false, key, reason: "exists" };
		}
		throw error;
	}
}
