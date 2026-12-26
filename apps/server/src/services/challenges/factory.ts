// Staff "Challenge Factory" (challenge_factory.php): create challenge packs
// (sets) and challenges. Staff = mod/admin/root.
// - Non-root staff: event code required, only the community-events category
//   (legacy id 11), author = themselves, set enabled immediately; challenges
//   only in sets they authored.
// - Root: optional code, any category, author = system (null), set created
//   disabled (enable it from the admin list), may add prerequisites.
// Reward items exclude Titanium quality and are limited to the legacy picker
// types — enforced server-side (legacy accepted any item id).

import type { ChallengeCompletion } from "@hype/contracts/challenges";
import {
	ChallengeCategoryModel,
	ChallengeModel,
	ChallengeRequirementModel,
	ChallengeRewardModel,
	ChallengeSetModel,
	ChallengeSetRewardModel,
	COMMUNITY_EVENT_CATEGORY_LEGACY_ID,
	LawModuleModel,
	mongoose,
} from "@hype/db";
import { isoOrNull } from "@hype/db/lib/created-at";
import { withTransaction } from "@hype/db/lib/tx";

import { logStaffAction } from "../admin/logs";
import { objectivesNeeded } from "../game/challenges-contracts/challenge-objectives";
import { ChallengeError } from "./errors";
import { assertStepAdded } from "./factory-edit-rewards";
import {
	assertRewardItems,
	describeRewards,
	maxRewardQuantity,
	NON_ROOT_MAX_USES,
	type RewardInput,
} from "./factory-rewards";
import { RETIRED_MODULES } from "./mode-modules";
import { normalizeEventCode } from "./rules";

type Id = mongoose.Types.ObjectId;

export {
	REWARD_ITEM_TYPES,
	type RewardInput,
	searchRewardItems,
} from "./factory-rewards";

export interface Staff {
	isRoot: boolean;
	/** Display name for the staff audit log. */
	name?: string;
	steamId: string | null;
	userId: Id | string;
}

export const actorOf = (staff: Staff) => ({
	id: staff.userId,
	name: staff.name ?? "Staff",
	steamId: staff.steamId,
});

export async function eventCategoryId(): Promise<Id | null> {
	const category = await ChallengeCategoryModel.findOne(
		{ legacyId: COMMUNITY_EVENT_CATEGORY_LEGACY_ID },
		{ _id: 1 }
	).lean();
	return category?._id ?? null;
}

/** A set as the factory lists it; legacy rows may lack the dates. */
interface FactorySetRow {
	_id: mongoose.Types.ObjectId;
	categoryId: mongoose.Types.ObjectId;
	code: string;
	description?: string | null;
	enabled: boolean;
	expiresAt?: Date | null;
	name: string;
	newPlayersOnly?: boolean;
	/** Absent on 65 sets of the legacy import (no unlock date). */
	unlockAt?: Date | null;
	uses: number;
	usesRemaining: number;
}

/** Options for the factory forms, scoped to what this staff member may use. */
export async function factoryOptions(staff: Staff) {
	const eventCategory = staff.isRoot ? null : await eventCategoryId();
	const [categories, sets, modules] = await Promise.all([
		ChallengeCategoryModel.find(
			staff.isRoot ? {} : { _id: eventCategory ?? { $exists: false } },
			{ description: 1, enabled: 1, name: 1 }
		)
			.sort({ legacyId: 1, name: 1 })
			.lean(),
		ChallengeSetModel.find(
			staff.isRoot
				? {}
				: {
						authorId: staff.userId,
						categoryId: eventCategory ?? { $exists: false },
					},
			{
				categoryId: 1,
				code: 1,
				description: 1,
				enabled: 1,
				expiresAt: 1,
				name: 1,
				newPlayersOnly: 1,
				unlockAt: 1,
				uses: 1,
				usesRemaining: 1,
			}
		)
			.sort({ createdAt: -1 })
			.limit(500)
			.lean<FactorySetRow[]>(),
		LawModuleModel.find(
			{ code: { $nin: [...RETIRED_MODULES] } },
			{ code: 1, description: 1 }
		)
			.sort({ code: 1 })
			.lean(),
	]);
	const categoryName = new Map(categories.map((c) => [String(c._id), c.name]));
	const allCategoryNames = staff.isRoot
		? categoryName
		: new Map(
				(
					await ChallengeCategoryModel.find(
						{ _id: { $in: sets.map((s) => s.categoryId) } },
						{ name: 1 }
					).lean()
				).map((c) => [String(c._id), c.name])
			);
	return {
		categories: categories.map((c) => ({
			description: c.description ?? "",
			enabled: c.enabled,
			id: String(c._id),
			name: c.name,
		})),
		isRoot: staff.isRoot,
		limits: {
			maxRewardQuantity: maxRewardQuantity(staff.isRoot),
			/** Non-root packs need 1..maxUses uses (0 = unlimited is root only). */
			maxUses: staff.isRoot ? null : NON_ROOT_MAX_USES,
			valueItems: staff.isRoot,
		},
		modules: modules.map((m) => ({
			code: m.code,
			description: m.description ?? "",
			id: String(m._id),
		})),
		sets: sets.map((s) => ({
			categoryName: allCategoryNames.get(String(s.categoryId)) ?? "",
			code: s.code,
			description: s.description ?? "",
			enabled: s.enabled,
			expiresAt: isoOrNull(s.expiresAt),
			id: String(s._id),
			name: s.name,
			...(s.newPlayersOnly && { newPlayersOnly: true }),
			unlockAt: isoOrNull(s.unlockAt),
			uses: s.uses,
			usesRemaining: s.usesRemaining,
		})),
	};
}

export interface CreateSetInput {
	categoryId: string;
	code: string;
	description: string;
	expiresAt: Date | null;
	name: string;
	requirementSetIds: string[];
	rewardRequirement: number;
	rewards: RewardInput[];
	unlockAt: Date | null;
	uses: number;
}

/**
 * Limits on a pack made by non-root staff: an event code, the community
 * events group, no prerequisites and a finite number of uses (the pack goes
 * live at once on a code the author picks).
 */
async function assertNonRootPack(code: string, input: CreateSetInput) {
	if (code === "") {
		throw new ChallengeError("INVALID_INPUT", {
			message: "An event code is required.",
		});
	}
	const eventCategory = await eventCategoryId();
	if (!eventCategory || String(eventCategory) !== input.categoryId) {
		throw new ChallengeError("FORBIDDEN", {
			message:
				"You can only create campaign contracts in the community events group.",
		});
	}
	if (input.requirementSetIds.length > 0) {
		throw new ChallengeError("FORBIDDEN", {
			message: "Only root can set unlock requirements.",
		});
	}
	if (input.uses < 1 || input.uses > NON_ROOT_MAX_USES) {
		throw new ChallengeError("INVALID_INPUT", {
			message: `Maximum uses must be between 1 and ${NON_ROOT_MAX_USES}.`,
		});
	}
}

export async function createChallengeSet(
	staff: Staff,
	input: CreateSetInput,
	now = new Date()
) {
	const code = normalizeEventCode(input.code);
	if (!staff.isRoot) {
		await assertNonRootPack(code, input);
	}
	const category = await ChallengeCategoryModel.exists({
		_id: input.categoryId,
	});
	if (!category) {
		throw new ChallengeError("INVALID_INPUT", {
			message: "Unknown campaign group.",
		});
	}
	const unlockAt =
		input.unlockAt && input.unlockAt.getTime() > now.getTime()
			? input.unlockAt
			: now;
	if (input.expiresAt && input.expiresAt.getTime() <= unlockAt.getTime()) {
		throw new ChallengeError("INVALID_INPUT", {
			message: "Expiry must be after the unlock time.",
		});
	}
	const rewardLines = await assertRewardItems(input.rewards, {
		isRoot: staff.isRoot,
		seasonLooks: true,
	});
	const requirementIds = [...new Set(input.requirementSetIds)];
	if (requirementIds.length > 0) {
		const found = await ChallengeSetModel.countDocuments({
			_id: { $in: requirementIds },
		});
		if (found !== requirementIds.length) {
			throw new ChallengeError("INVALID_INPUT", {
				message: "Unknown required set.",
			});
		}
	}
	try {
		return await withTransaction(async (session) => {
			const [set] = await ChallengeSetModel.create(
				[
					{
						authorId: staff.isRoot ? null : staff.userId,
						authorSteamId: staff.isRoot ? null : staff.steamId,
						categoryId: input.categoryId,
						code,
						description: input.description,
						enabled: !staff.isRoot,
						expiresAt: input.expiresAt,
						name: input.name,
						publishedAt: now,
						rewardRequirement: input.rewardRequirement,
						unlockAt,
						uses: input.uses,
						usesRemaining: input.uses,
					},
				],
				{ session }
			);
			if (!set) {
				throw new Error("insert failed");
			}
			if (input.rewards.length > 0) {
				await ChallengeSetRewardModel.insertMany(
					input.rewards.map((r) => ({
						itemId: r.itemId,
						quantity: r.quantity,
						setId: set._id,
					})),
					{ session }
				);
			}
			if (requirementIds.length > 0) {
				await ChallengeRequirementModel.insertMany(
					requirementIds.map((requiredSetId) => ({
						requiredSetId,
						setId: set._id,
					})),
					{ session }
				);
			}
			await logStaffAction(
				actorOf(staff),
				`created challenge pack "${set.name}" (${String(set._id)}) code ${code || "none"}, ${input.uses === 0 ? "unlimited" : input.uses} uses, ${set.enabled ? "enabled" : "disabled"}, rewards: ${describeRewards(rewardLines)}`,
				{ session }
			);
			return { enabled: set.enabled, id: String(set._id), name: set.name };
		});
	} catch (error) {
		if ((error as { code?: number }).code === 11_000) {
			throw new ChallengeError("CODE_TAKEN", { cause: error });
		}
		throw error;
	}
}

/** One module with its rules and its goal. */
interface GoalInput {
	lawModuleId: string;
	map: string;
	parameters: string;
	points: number;
}

interface ChallengeInput {
	description: string;
	name: string;
	rewards: RewardInput[];
	setId: string;
	unlockAt: Date | null;
}

/** A challenge has one module of its own, or several objectives (#248). */
export type StepGoal =
	| (GoalInput & { objectives?: undefined })
	| {
			completion: ChallengeCompletion;
			objectives: (GoalInput & { name: string })[];
	  };

export type CreateChallengeInput = ChallengeInput & StepGoal;

/** What the challenge asks for, as it is stored and for the staff log. */
export function goalOf(input: StepGoal) {
	if (!input.objectives) {
		const { lawModuleId, map, parameters, points } = input;
		return {
			fields: { lawModuleId, map, parameters, points },
			moduleIds: [lawModuleId],
			words: `${points} points`,
		};
	}
	const { completion, objectives } = input;
	return {
		fields: {
			completion,
			objectives: objectives.map((o) => ({
				...o,
				lawModuleId: new mongoose.Types.ObjectId(o.lawModuleId),
			})),
			points: objectivesNeeded(completion, objectives.length),
		},
		moduleIds: [...new Set(objectives.map((o) => o.lawModuleId))],
		words: `${completion} of ${objectives.length} objectives (${objectives.map((o) => `${o.name}: ${o.points}`).join(", ")})`,
	};
}

/** Every module exists and is one staff can pick. */
export async function assertModules(moduleIds: readonly string[]) {
	const ids = [...new Set(moduleIds)];
	const known = await LawModuleModel.countDocuments({
		_id: { $in: ids },
		code: { $nin: [...RETIRED_MODULES] },
	});
	if (known !== ids.length) {
		throw new ChallengeError("INVALID_INPUT", {
			message: "Unknown goal module.",
		});
	}
}

export async function createChallenge(
	staff: Staff,
	input: CreateChallengeInput,
	now = new Date()
) {
	const set = await ChallengeSetModel.findById(input.setId, {
		authorId: 1,
		code: 1,
		name: 1,
	}).lean();
	if (!set) {
		throw new ChallengeError("INVALID_INPUT", {
			message: "Unknown campaign contract.",
		});
	}
	if (
		!(
			staff.isRoot ||
			(set.authorId && String(set.authorId) === String(staff.userId))
		)
	) {
		throw new ChallengeError("FORBIDDEN", {
			message: "You can only add goals to campaign contracts you created.",
		});
	}
	await assertStepAdded(staff, input.setId);
	const goal = goalOf(input);
	await assertModules(goal.moduleIds);
	const rewardLines = await assertRewardItems(input.rewards, {
		isRoot: staff.isRoot,
		seasonLooks: true,
	});
	const unlockAt =
		input.unlockAt && input.unlockAt.getTime() > now.getTime()
			? input.unlockAt
			: now;
	return withTransaction(async (session) => {
		const [challenge] = await ChallengeModel.create(
			[
				{
					...goal.fields,
					authorId: staff.isRoot ? null : staff.userId,
					authorSteamId: staff.isRoot ? null : staff.steamId,
					description: input.description,
					name: input.name,
					publishedAt: now,
					setId: set._id,
					unlockAt,
				},
			],
			{ session }
		);
		if (!challenge) {
			throw new Error("insert failed");
		}
		if (input.rewards.length > 0) {
			await ChallengeRewardModel.insertMany(
				input.rewards.map((r) => ({
					challengeId: challenge._id,
					itemId: r.itemId,
					quantity: r.quantity,
				})),
				{ session }
			);
		}
		await logStaffAction(
			actorOf(staff),
			`created challenge "${challenge.name}" (${String(challenge._id)}) in pack "${set.name}" (code ${set.code || "none"}), ${goal.words}, rewards: ${describeRewards(rewardLines)}`,
			{ session }
		);
		return { id: String(challenge._id), name: challenge.name };
	});
}

/** Root only: enable / disable a set (legacy root packs were created disabled). */
export async function setChallengeSetEnabled(
	setId: string,
	enabled: boolean,
	staff?: Staff
) {
	return await withTransaction(async (session) => {
		const set = await ChallengeSetModel.findOneAndUpdate(
			{ _id: setId },
			{ $set: { enabled } },
			{ returnDocument: "after", session }
		).lean();
		if (!set) {
			throw new ChallengeError("NOT_FOUND", {
				message: "Campaign contract not found.",
			});
		}
		if (staff) {
			await logStaffAction(
				actorOf(staff),
				`${enabled ? "enabled" : "disabled"} challenge pack "${set.name}" (${String(set._id)}, code ${set.code || "none"})`,
				{ session }
			);
		}
		return { enabled: set.enabled, id: String(set._id) };
	});
}
