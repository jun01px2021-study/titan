// Challenges hub read model (load_challenges.php): every enabled, unlocked set
// grouped by enabled category, with the signed-in user's progress and the tab
// buckets each set belongs to. A season pack shows a week before it opens,
// locked and in no tab bucket, so the page can count down to it (#1684). A set
// without a step is left out; one whose steps are all on hold has ended
// (./campaign-steps.ts, #2000).

import type { RewardSpan } from "@hype/contracts/challenge-reward-limit";
import type { Hub, HubChallenge, HubSet } from "@hype/contracts/challenges";
import { contractWords } from "@hype/contracts/law-words";
import { compareStepNames } from "@hype/contracts/step-order";
import {
	ACTIVE_CHALLENGES_WARNING,
	ChallengeCategoryModel,
	ChallengeModel,
	ChallengeRequirementModel,
	ChallengeSetModel,
	EventModel,
	MAX_ACTIVE_CHALLENGES,
	type mongoose,
	UserChallengeModel,
	type UserChallengeStatus,
} from "@hype/db";
import { isoOrNull } from "@hype/db/lib/created-at";

import { challengeLaw } from "../game/challenges-contracts/bot-tasks";
import { moduleCodes } from "../game/challenges-contracts/caps";
import {
	hubObjectives,
	lawModulesOf,
	OBJECTIVE_FIELDS,
	type WithObjectives,
} from "../game/challenges-contracts/challenge-objectives";
import { STEP_IN_PLAY } from "../game/challenges-contracts/game-fit";
import { rewardAllowance } from "../game/challenges-contracts/reward-limit";
import { dropSpent } from "../item-rewards/campaign";
import { countActiveChallenges } from "./activation";
import { shownSteps } from "./campaign-steps";
import { fixedSetIds } from "./fixed-rewards";
import { packArt } from "./mvm-pack-art";
import {
	comparePosition,
	isExpired,
	needsGems,
	opensView,
	percent,
	setBonus,
	setBuckets,
	unescapeNewlines,
	unlockTime,
} from "./rules";
import { shownNow } from "./season-preview";
import { stepRules } from "./step-rules";
import {
	challengeRewards,
	type RewardView,
	setRewards,
	type UserView,
	userViews,
} from "./views";

type Id = mongoose.Types.ObjectId;

export type {
	Hub,
	HubBonus,
	HubCategory,
	HubChallenge,
	HubSet,
} from "@hype/contracts/challenges";

interface ChallengeDoc extends WithObjectives {
	_id: Id;
	description?: string | null;
	/** Titan Law filter and the legacy columns it is read from (step rules). */
	filter?: unknown;
	lawModuleId?: Id | null;
	map?: string | null;
	name: string;
	/** Counts from this many hours after the player got the pack (#2089). */
	opensAfterHours?: number | null;
	parameters?: string | null;
	points: number;
	/** Its place in the pack. */
	position?: number | null;
	setId: Id;
	/** Absent or null on 189 challenges of the legacy import. */
	unlockAt?: Date | null;
}

interface RowDoc {
	challengeId: Id;
	/** Unlocked with gems (fixed-rewards.ts). */
	fixedRewards?: boolean | null;
	/** Points per objective of a challenge with several (#248). */
	objectiveProgress?: number[] | null;
	pinned: boolean;
	progress: number;
	receivedAt?: Date | null;
	/** Finished over the reward limit (#219). */
	rewardLimited?: RewardSpan | null;
	setId: Id;
	status: string;
}

interface RequirementDoc {
	requiredSetId: Id;
	setId: Id;
}

function groupBy<T>(items: T[], key: (item: T) => string): Map<string, T[]> {
	const out = new Map<string, T[]>();
	for (const item of items) {
		const k = key(item);
		const list = out.get(k);
		if (list) {
			list.push(item);
		} else {
			out.set(k, [item]);
		}
	}
	return out;
}

/** Set id → names of prerequisite sets the user has not finished. */
async function lockedByMap(
	requirements: RequirementDoc[],
	rows: RowDoc[]
): Promise<Map<string, string[]>> {
	const requiredSetIds = [
		...new Set(requirements.map((r) => String(r.requiredSetId))),
	];
	if (requiredSetIds.length === 0) {
		return new Map();
	}
	const [requiredChallenges, requiredSets] = await Promise.all([
		ChallengeModel.find(
			{ ...STEP_IN_PLAY, setId: { $in: requiredSetIds } },
			{ setId: 1 }
		).lean(),
		ChallengeSetModel.find(
			{ _id: { $in: requiredSetIds } },
			{ name: 1 }
		).lean(),
	]);
	const completedIds = new Set(
		rows
			.filter((r) => r.status === "completed")
			.map((r) => String(r.challengeId))
	);
	const unfinished = new Set(
		requiredChallenges
			.filter((c) => !completedIds.has(String(c._id)))
			.map((c) => String(c.setId))
	);
	const names = new Map(requiredSets.map((s) => [String(s._id), s.name]));
	const lockedBy = new Map<string, string[]>();
	for (const r of requirements) {
		const required = String(r.requiredSetId);
		if (unfinished.has(required)) {
			const list = lockedBy.get(String(r.setId)) ?? [];
			list.push(names.get(required) ?? "Unknown set");
			lockedBy.set(String(r.setId), list);
		}
	}
	return lockedBy;
}

/** Still locked, with a date it opens on: it can be previewed. */
const datedLater = (c: Pick<ChallengeDoc, "unlockAt">, now: Date) =>
	Number.isFinite(unlockTime(c.unlockAt)) &&
	unlockTime(c.unlockAt) >= now.getTime();

function challengeView(
	c: ChallengeDoc,
	row: RowDoc | undefined,
	{ modules, now, rewardMap }: HubContext
): HubChallenge {
	const locked = unlockTime(c.unlockAt) >= now.getTime();
	// A step with an opening date shows what it asks and pays before it
	// opens; one with no date stays hidden.
	if (locked && !datedLater(c, now)) {
		return {
			description: null,
			id: String(c._id),
			locked,
			name: null,
			owned: Boolean(row),
			pinned: row?.pinned ?? false,
			points: null,
			progress: row?.progress ?? 0,
			rewards: [],
			status: (row?.status as UserChallengeStatus | undefined) ?? null,
			unlockAt: isoOrNull(c.unlockAt),
		};
	}
	return {
		...hubObjectives(
			c,
			row?.objectiveProgress,
			modules,
			row?.status === "completed"
		),
		description: unescapeNewlines(c.description ?? ""),
		id: String(c._id),
		locked,
		name: c.name,
		...opensView(c.opensAfterHours, row?.receivedAt, now),
		owned: Boolean(row),
		pinned: row?.pinned ?? false,
		points: c.points,
		progress: row?.progress ?? 0,
		...(row?.rewardLimited && { rewardLimited: row.rewardLimited }),
		rewards: rewardMap.get(String(c._id)) ?? [],
		rules: stepRules(c),
		status: (row?.status as UserChallengeStatus | undefined) ?? null,
		unlockAt: isoOrNull(c.unlockAt),
	};
}

interface EventDoc {
	_id: Id;
	banner?: string | null;
	title: string;
}

interface HubContext {
	challengesBySet: Map<string, ChallengeDoc[]>;
	/** Sets none of whose steps can be played any more. */
	ended: Set<string>;
	events: Map<string, EventDoc>;
	hosts: Map<string, UserView>;
	lockedBy: Map<string, string[]>;
	/** LAW module codes by module id. */
	modules: Map<string, string>;
	now: Date;
	/** Picture of a Machine Attacks pack, by season key (#1557). */
	packArt: Map<string, string>;
	rewardMap: Map<string, RewardView[]>;
	rowByChallenge: Map<string, RowDoc>;
	setRewardMap: Map<string, RewardView[]>;
}

interface SetDoc {
	_id: Id;
	authorId?: Id | null;
	categoryId: Id;
	code: string;
	description?: string | null;
	enabled: boolean;
	/** The event it is the campaign of (#1495). */
	eventId?: Id | null;
	expiresAt?: Date | null;
	/** Unlocked with gems until then (#190). */
	freeAt?: Date | null;
	gemPrice?: number | null;
	image?: string | null;
	name: string;
	newPlayersOnly?: boolean | null;
	plusMonths?: number | null;
	rewardRequirement: number;
	/** The host who gives their own items as the rewards (#1496). */
	rewardsFrom?: Id | null;
	seasonKey?: string | null;
	unlockAt?: Date | null;
}

function setView(set: SetDoc, ctx: HubContext): HubSet {
	const id = String(set._id);
	const window = { ...set, ended: ctx.ended.has(id) };
	const event = ctx.events.get(String(set.eventId));
	const list = [...(ctx.challengesBySet.get(id) ?? [])].sort(comparePosition);
	const statuses: UserChallengeStatus[] = [];
	let points = 0;
	let progress = 0;
	const challenges = list.map((c) => {
		const row = ctx.rowByChallenge.get(String(c._id));
		const view = challengeView(c, row, ctx);
		if (row) {
			statuses.push(row.status as UserChallengeStatus);
			if (!view.locked) {
				points += c.points;
				progress += row.progress;
			}
		}
		return view;
	});
	const rewards = ctx.setRewardMap.get(id) ?? [];
	const plusMonths = Math.max(0, set.plusMonths ?? 0);
	// The Plus months count as a bonus reward: a pack that pays only Plus
	// still shows its bonus row.
	const bonusRewards = rewards.length + (plusMonths > 0 ? 1 : 0);
	const completed = statuses.filter((s) => s === "completed").length;
	// A player who has the pack never sees a price.
	const price =
		statuses.length === 0 && !window.ended && needsGems(set, ctx.now);
	return {
		bonusAvailable: setBonus(
			set.rewardRequirement,
			bonusRewards,
			list.length,
			0
		),
		bonusMine: setBonus(
			set.rewardRequirement,
			bonusRewards,
			statuses.length,
			completed
		),
		buckets: setBuckets(window, statuses, ctx.now, list.length),
		categoryId: String(set.categoryId),
		challenges,
		description: contractWords(set.description ?? ""),
		event: set.eventId
			? { id: String(set.eventId), title: event?.title ?? "" }
			: null,
		expired: isExpired(window, ctx.now),
		expiresAt: set.expiresAt ? set.expiresAt.toISOString() : null,
		...(price
			? { freeAt: isoOrNull(set.freeAt), gemPrice: set.gemPrice ?? 0 }
			: {}),
		hasCode: set.code !== "",
		host: set.authorId ? (ctx.hosts.get(String(set.authorId)) ?? null) : null,
		id,
		image:
			set.image ||
			event?.banner ||
			ctx.packArt.get(set.seasonKey ?? "") ||
			null,
		lockedBy: ctx.lockedBy.get(id) ?? [],
		name: set.name,
		...(set.newPlayersOnly && { newPlayersOnly: true }),
		...(list.some((c) => typeof c.position === "number") && { ownOrder: true }),
		plusMonths,
		progressPercent: percent(progress, points),
		rewards,
		unlockAt: isoOrNull(set.unlockAt),
	};
}

export async function buildHub(
	userId: Id | string,
	now = new Date()
): Promise<Hub> {
	const categories = await ChallengeCategoryModel.find({ enabled: true })
		.sort({ legacyId: 1, name: 1 })
		.lean();
	const enabled = await ChallengeSetModel.find({
		categoryId: { $in: categories.map((c) => c._id) },
		enabled: true,
		...shownNow(now),
	}).lean<SetDoc[]>();
	const setIds = enabled.map((s) => s._id);

	const [allSteps, rows, requirements, activeCount, hosts, events] =
		await Promise.all([
			ChallengeModel.find(
				{ setId: { $in: setIds } },
				{
					...OBJECTIVE_FIELDS,
					description: 1,
					filter: 1,
					lawModuleId: 1,
					map: 1,
					name: 1,
					opensAfterHours: 1,
					parameters: 1,
					points: 1,
					position: 1,
					setId: 1,
					unlockAt: 1,
				}
			).lean<ChallengeDoc[]>(),
			UserChallengeModel.find(
				{ userId },
				{
					challengeId: 1,
					fixedRewards: 1,
					objectiveProgress: 1,
					pinned: 1,
					progress: 1,
					receivedAt: 1,
					rewardLimited: 1,
					setId: 1,
					status: 1,
				}
			).lean<RowDoc[]>(),
			ChallengeRequirementModel.find(
				{ setId: { $in: setIds } },
				{ requiredSetId: 1, setId: 1 }
			).lean<RequirementDoc[]>(),
			countActiveChallenges(userId, now),
			userViews(enabled.map((s) => s.authorId)),
			EventModel.find(
				{
					_id: {
						$in: enabled.flatMap((s) => (s.eventId ? [s.eventId] : [])),
					},
				},
				{ banner: 1, title: 1 }
			).lean<EventDoc[]>(),
		]);

	const ended = new Set<string>();
	const stored: ChallengeDoc[] = [];
	const listed = new Set<string>();
	for (const [setId, steps] of groupBy(allSteps, (c) => String(c.setId))) {
		const shown = shownSteps(steps);
		stored.push(...shown.steps);
		listed.add(setId);
		if (shown.ended) {
			ended.add(setId);
		}
	}
	const sets = enabled.filter((s) => listed.has(String(s._id)));

	// Names and texts say who counts, as the game shows them (#1607).
	const modules = await moduleCodes(stored.flatMap(lawModulesOf));
	const challenges = stored.map((c): ChallengeDoc => {
		const module = modules.get(String(c.lawModuleId)) ?? "";
		const { description, name } = challengeLaw(c, module);
		return { ...c, description, name };
	});

	// What this player gets: a pack unlocked with gems pays no random item.
	const fixed = fixedSetIds(sets, rows, now);
	const [setRewardMap, rewardMap, lockedBy, art, rewardLimit] =
		await Promise.all([
			setRewards(setIds, fixed),
			challengeRewards(
				challenges
					.filter((c) => Number.isFinite(unlockTime(c.unlockAt)))
					.map((c) => c._id),
				new Set(
					challenges
						.filter((c) => fixed.has(String(c.setId)))
						.map((c) => String(c._id))
				)
			),
			lockedByMap(requirements, rows),
			// A pack without its picture still shows, with its group's.
			packArt().catch(() => new Map<string, string>()),
			rewardAllowance(userId, now),
		]);
	// Items a host gave run out: a reward nobody can earn any more is not shown.
	const held = new Set(
		sets.filter((s) => s.rewardsFrom).map((s) => String(s._id))
	);
	await dropSpent(
		[rewardMap, setRewardMap],
		[
			...held,
			...challenges
				.filter((c) => held.has(String(c.setId)))
				.map((c) => String(c._id)),
		]
	);
	const ctx: HubContext = {
		challengesBySet: groupBy(challenges, (c) => String(c.setId)),
		ended,
		events: new Map(events.map((e) => [String(e._id), e])),
		hosts,
		lockedBy,
		modules,
		now,
		packArt: art,
		rewardMap,
		rowByChallenge: new Map(rows.map((r) => [String(r.challengeId), r])),
		setRewardMap,
	};
	const setsByCategory = groupBy(
		// In reading order: "Ep 2" before "Ep 10".
		[...sets]
			.sort((a, b) => compareStepNames(a.name, b.name) || comparePosition(a, b))
			.map((set) => setView(set, ctx)),
		(s) => s.categoryId
	);

	return {
		activeCount,
		activeLimit: MAX_ACTIVE_CHALLENGES,
		activeWarning: ACTIVE_CHALLENGES_WARNING,
		categories: categories.map((c) => ({
			banner: c.banner ?? "",
			description: unescapeNewlines(contractWords(c.description ?? "")),
			id: String(c._id),
			name: contractWords(c.name),
			sets: setsByCategory.get(String(c._id)) ?? [],
		})),
		now: now.toISOString(),
		...(rewardLimit && { rewardLimit }),
	};
}
