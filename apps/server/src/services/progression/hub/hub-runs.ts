// The contracts of the hub (jobs, side and class contracts): the runs a
// player holds or recently finished, and the board (live offers) as offered
// or locked cards. Every time, fee and state comes from the same helpers the
// game handlers and the overdue sweep use (`runClock`, `dropFeeCents`).

import { bannerImage } from "@hype/contracts/challenges";
import type { HubContract } from "@hype/contracts/contracts-hub";
import type { ContractsSettings } from "@hype/contracts/contracts-hub-staff";
import { contractWords } from "@hype/contracts/law-words";
import {
	ChallengeCategoryModel,
	ChallengeSetModel,
	CONTRACT_RUN_STATUSES,
	ContractRunModel,
	type mongoose,
} from "@hype/db";
import { isoOrNull } from "@hype/db/lib/created-at";
import {
	contractHasFees,
	contractOverdueFeeCents,
	type RewardView,
} from "@hype/game-contract";

import {
	contractsConfig,
	sideStartedToday,
} from "../../game/challenges-contracts/config";
import { dropFeeCents } from "../../game/challenges-contracts/contract-fees";
import {
	type ContractInfo,
	contractInfos,
	contractRewards,
	OPEN_STATUSES,
	runClock,
	type TaskRow,
	tasksByOwner,
} from "../../game/challenges-contracts/contract-info";
import { liveOfferGroups } from "../../game/challenges-contracts/contract-offers";
import { authorFor } from "../../game/challenges-contracts/guild-author";
import {
	type RankViewer,
	rankClears,
	rankLockFor,
	rankRules,
} from "../../game/challenges-contracts/ranks";
import { SIDE_CONTRACT_AUTHOR } from "../../game/challenges-contracts/side-contracts-data";
import { type GuildPick, guildPicksOf } from "../../guilds/guild-picks";
import { boardJobLocks } from "../../player-contracts/board";
import { hubRewardsOf, itemImages } from "./hub-parts";
import { hubTaskOf, type TaskRules, taskRules } from "./hub-tasks";

type Id = mongoose.Types.ObjectId;

/** Finished runs the hub keeps showing (newest first) next to the open ones. */
export const RECENT_RUNS = 20;

interface Lookups extends TaskRules {
	/** The campaign packs behind the contracts (#1627), by set id. */
	campaigns: Map<string, NonNullable<HubContract["campaign"]>>;
	/** The viewer's side-contract author: their own guild (#980). */
	guildAuthor: string;
	/** What the viewer's guild picked this week (#797), by contract id. */
	guildPicks: ReadonlySet<string>;
	images: Map<string, string>;
	rewards: Map<string, RewardView[]>;
}

/** Name and picture of the campaign packs these contracts stand for. */
async function campaignsOf(
	infos: ReadonlyMap<string, ContractInfo>
): Promise<Lookups["campaigns"]> {
	const ids = [...infos.values()].flatMap((i) => i.campaignSetId ?? []);
	if (ids.length === 0) {
		return new Map();
	}
	const sets = await ChallengeSetModel.find(
		{ _id: { $in: ids } },
		{ categoryId: 1, image: 1, name: 1 }
	).lean();
	const categories = await ChallengeCategoryModel.find(
		{ _id: { $in: sets.map((s) => s.categoryId) } },
		{ banner: 1 }
	).lean();
	const banners = new Map(categories.map((c) => [String(c._id), c.banner]));
	return new Map(
		sets.map((s) => {
			const setId = String(s._id);
			const banner = banners.get(String(s.categoryId)) ?? "";
			return [
				setId,
				{
					image: s.image || bannerImage(banner),
					name: contractWords(s.name ?? ""),
					setId,
				},
			];
		})
	);
}

async function lookups(
	infos: ReadonlyMap<string, ContractInfo>,
	contractIds: readonly Id[],
	tasks: readonly TaskRow[],
	picks: readonly GuildPick[],
	userId?: Id | null
): Promise<Lookups> {
	const unique = [...new Map(contractIds.map((id) => [String(id), id]))];
	const [campaigns, rewardList, rules, side] = await Promise.all([
		campaignsOf(infos),
		Promise.all(unique.map(([, id]) => contractRewards(id))),
		taskRules(tasks),
		authorFor(SIDE_CONTRACT_AUTHOR, userId),
	]);
	const rewards = new Map(
		unique.map(([key], i) => [key, (rewardList[i] ?? []).map((r) => r.view)])
	);
	const images = await itemImages([...rewards.values()].flat());
	const guildPicks = new Set(picks.map((p) => String(p.contractId)));
	return {
		...rules,
		campaigns,
		guildAuthor: side,
		guildPicks,
		images,
		rewards,
	};
}

/**
 * Who a card says it is from. A side contract is a solo, daily-capped extra:
 * no author or guild line. Its seeded author once stood for the viewer's
 * guild (#980); any other author is shown as is.
 */
function authorOf(info: ContractInfo, look: Lookups): string {
	if (info.category === "side") {
		return "";
	}
	return info.author === SIDE_CONTRACT_AUTHOR ? look.guildAuthor : info.author;
}

/** The parts of a card that come from the contract itself. */
function fromInfo(
	info: ContractInfo,
	tasks: readonly TaskRow[],
	look: Lookups
): Pick<
	HubContract,
	| "author"
	| "campaign"
	| "description"
	| "guildContractId"
	| "hard"
	| "kind"
	| "level"
	| "mode"
	| "name"
	| "reportedByMe"
	| "reports"
	| "rewards"
	| "scoreGoal"
	| "tasks"
	| "tier"
> {
	const id = String(info.id);
	const campaign = look.campaigns.get(String(info.campaignSetId));
	const guild = info.guildOnly || look.guildPicks.has(id);
	return {
		author: authorOf(info, look),
		...(campaign ? { campaign } : {}),
		description: info.description,
		...(guild ? { guildContractId: id } : {}),
		hard: false,
		kind: info.category,
		level: info.level,
		mode: info.scoreGoal > 0 ? "score" : "tasks",
		name: info.name,
		reportedByMe: false,
		reports: 0,
		rewards: hubRewardsOf(look.rewards.get(id) ?? [], look.images),
		scoreGoal: info.scoreGoal,
		tasks: tasks.map((t) => hubTaskOf(t, look)),
		tier: info.tier,
	};
}

/** What dropping it will cost: at the start, and once the time limit is over. */
function dropFeesOf(info: ContractInfo): HubContract["dropFees"] {
	if (!contractHasFees(info.category)) {
		return;
	}
	const taken = new Date(0);
	const { deadline } = runClock(taken, info);
	return {
		overdueCents: dropFeeCents(
			taken,
			info,
			new Date(deadline.getTime() + 1000)
		),
		startCents: dropFeeCents(taken, info, taken),
	};
}

const lateFeeOf = (info: ContractInfo) =>
	contractHasFees(info.category) ? contractOverdueFeeCents(info.level) : 0;

interface RunRow {
	_id: Id;
	acceptedAt?: Date | null;
	completedAt?: Date | null;
	contractId: Id;
	lastProgressAt?: Date | null;
	pinned?: boolean | null;
	playedSeconds?: number | null;
	rewardedAt?: Date | null;
	score?: number | null;
	status?: string | null;
	/** A won team contract (#1251): its quest kind and the XP it paid. */
	team?: { kind?: string | null; xp?: number | null } | null;
}

/**
 * What a won team contract (#1251) changes on its card: the Team badge and
 * the XP that run actually paid (a team contract has no reward rows, every
 * run pays its own XP). Null for every other run.
 */
function teamParts(
	run: RunRow
): Pick<HubContract, "lateFeeCents" | "rewards" | "team"> | null {
	if (!run.team) {
		return null;
	}
	const xp = Math.max(0, Math.floor(run.team.xp ?? 0));
	return {
		lateFeeCents: 0,
		rewards: xp > 0 ? [{ amount: xp, kind: "xp" }] : [],
		team: true,
	};
}

function runCard(
	run: RunRow & { acceptedAt: Date },
	info: ContractInfo,
	tasks: readonly TaskRow[],
	look: Lookups,
	now: Date
): HubContract {
	const status = (run.status ?? "active") as HubContract["status"];
	const clock = runClock(run.acceptedAt, info);
	const active = status === "active";
	return {
		...fromInfo(info, tasks, look),
		claimedAt: isoOrNull(run.rewardedAt),
		completedAt: isoOrNull(run.completedAt),
		deadline: isoOrNull(clock.deadline),
		dropFeeCents: active ? dropFeeCents(run.acceptedAt, info, now) : null,
		graceEndsAt: active ? isoOrNull(clock.graceEndsAt) : null,
		id: String(run._id),
		lastProgressAt: isoOrNull(run.lastProgressAt),
		lateFeeCents: lateFeeOf(info),
		lockedReason: null,
		offerEndsAt: null,
		pinned: run.pinned === true,
		playedSeconds:
			typeof run.playedSeconds === "number"
				? Math.max(0, Math.floor(run.playedSeconds))
				: null,
		score: Math.max(0, Math.floor(run.score ?? 0)),
		startedAt: isoOrNull(run.acceptedAt),
		status,
		timeLimitSeconds: info.timeLimit,
		...teamParts(run),
	};
}

const ENDED_STATUSES = CONTRACT_RUN_STATUSES.filter(
	(status) => !(OPEN_STATUSES as readonly string[]).includes(status)
);

type RunStatus = (typeof CONTRACT_RUN_STATUSES)[number];

/** Runs of a player in these statuses, newest first. */
const runsOf = (userId: Id, statuses: readonly RunStatus[], limit?: number) => {
	const query = ContractRunModel.find(
		{
			acceptedAt: { $ne: null },
			status: { $in: [...statuses] },
			userId,
		},
		{
			acceptedAt: 1,
			completedAt: 1,
			contractId: 1,
			lastProgressAt: 1,
			pinned: 1,
			playedSeconds: 1,
			rewardedAt: 1,
			score: 1,
			status: 1,
			team: 1,
		}
	).sort({ acceptedAt: -1, _id: -1 });
	return (limit ? query.limit(limit) : query).lean<RunRow[]>();
};

/**
 * The runs of a player: every open one, then the most recent finished ones,
 * with the contracts the open ones are of. Legacy rows without a status or
 * accept time are skipped.
 */
export async function heldContracts(
	userId: Id,
	now: Date
): Promise<{
	cards: HubContract[];
	contractIds: ReadonlySet<string>;
	lastProgressAt: Date | null;
}> {
	const [open, ended] = await Promise.all([
		runsOf(userId, OPEN_STATUSES),
		runsOf(userId, ENDED_STATUSES, RECENT_RUNS),
	]);
	const runs = [...open, ...ended];
	const ids = runs.map((r) => r.contractId);
	const [infos, tasks, picks] = await Promise.all([
		contractInfos(ids),
		tasksByOwner({ runId: { $in: runs.map((r) => r._id) } }),
		guildPicksOf(userId, now),
	]);
	const look = await lookups(
		infos,
		ids,
		[...tasks.values()].flat(),
		picks,
		userId
	);
	let lastProgressAt: Date | null = null;
	const cards = runs.flatMap((run) => {
		const info = infos.get(String(run.contractId));
		if (!(info && run.acceptedAt)) {
			return [];
		}
		if (
			run.lastProgressAt &&
			(!lastProgressAt || run.lastProgressAt > lastProgressAt)
		) {
			({ lastProgressAt } = run);
		}
		const rows = tasks.get(String(run._id)) ?? [];
		return [
			runCard({ ...run, acceptedAt: run.acceptedAt }, info, rows, look, now),
		];
	});
	return {
		cards,
		contractIds: new Set(open.map((r) => String(r.contractId))),
		lastProgressAt,
	};
}

export interface BoardViewer {
	level: number;
	userId: Id;
}

export interface Board {
	cards: HubContract[];
	config: ContractsSettings;
	side: { perDay: number; today: number };
}

/**
 * Why `viewer` may not take `info` now (null: it may): the same gates
 * `contracts.accept` applies (./contract-gates.ts), in words.
 */
function lockOf(
	info: ContractInfo,
	viewer: BoardViewer | null,
	side: Board["side"],
	rank: RankViewer | null
): string | null {
	if (!viewer) {
		return null;
	}
	if (info.minLevel > viewer.level) {
		return `Needs level ${info.minLevel}. You are level ${viewer.level}.`;
	}
	const rankLock = rank ? rankLockFor(info, rank) : null;
	if (rankLock) {
		return rankLock;
	}
	if (info.category === "side" && side.today >= side.perDay) {
		return `You have started ${side.today} of ${side.perDay} side contracts today. The count starts again at 00:00 UTC.`;
	}
	return null;
}

/** The rank ladder and the viewer's clears, for class contract locks. */
async function boardRankViewer(viewer: BoardViewer): Promise<RankViewer> {
	const [rules, clears] = await Promise.all([
		rankRules(),
		rankClears(viewer.userId),
	]);
	return { clears, level: viewer.level, rules };
}

/**
 * The player jobs of the board by contract id, with the viewer's lock (null:
 * takeable). The website always takes player jobs (site ctx is official,
 * #1174), so only the job's own state and the viewer decide.
 */
async function playerJobLocks(
	infos: ReadonlyMap<string, ContractInfo>,
	viewer: BoardViewer | null,
	now: Date
): Promise<Map<string, string | null>> {
	const ids = [...infos.values()].filter((i) => i.player).map((i) => i.id);
	if (ids.length === 0) {
		return new Map();
	}
	return await boardJobLocks(ids, viewer?.userId ?? null, now);
}

/**
 * The board: every live offer the viewer could take, one card per contract,
 * locked with the accept's reason when they cannot (yet). A player job no
 * accept would hold (ended, taken down) is left out (#1270).
 */
export async function boardContracts(
	viewer: BoardViewer | null,
	now: Date
): Promise<Board> {
	const [groups, config, today, picks] = await Promise.all([
		liveOfferGroups(now),
		contractsConfig(),
		viewer ? sideStartedToday(viewer.userId, now) : Promise.resolve(0),
		viewer ? guildPicksOf(viewer.userId, now) : Promise.resolve([]),
	]);
	// The viewer's guild picks are always on their board until the week ends (#797).
	for (const p of picks) {
		const key = String(p.contractId);
		if (!groups.has(key)) {
			const { contractId, endsAt } = p;
			groups.set(key, {
				available: 1,
				contractId,
				expiresAt: endsAt,
				offerId: contractId,
			});
		}
	}
	const side = { perDay: config.sidePerDay, today };
	const ids = [...groups.values()].map((g) => g.contractId);
	const [infos, templates] = await Promise.all([
		contractInfos(ids, undefined, true),
		tasksByOwner({ contractId: { $in: ids }, runId: null }),
	]);
	const ranked = [...infos.values()].some(
		(info) => info.category === "class" && info.tier
	);
	const [look, rank, jobs] = await Promise.all([
		lookups(infos, ids, [...templates.values()].flat(), picks, viewer?.userId),
		viewer && ranked ? boardRankViewer(viewer) : Promise.resolve(null),
		playerJobLocks(infos, viewer, now),
	]);
	const cards = [...groups.values()].flatMap((group): HubContract[] => {
		const info = infos.get(String(group.contractId));
		const rows = templates.get(String(group.contractId)) ?? [];
		const jobLock = info?.player ? jobs.get(String(info.id)) : null;
		if (!info || rows.length === 0 || jobLock === undefined) {
			return [];
		}
		const lockedReason = jobLock ?? lockOf(info, viewer, side, rank);
		return [
			{
				...fromInfo(info, rows, look),
				claimedAt: null,
				completedAt: null,
				deadline: null,
				dropFeeCents: null,
				dropFees: dropFeesOf(info),
				graceEndsAt: null,
				id: String(info.id),
				lastProgressAt: null,
				lateFeeCents: lateFeeOf(info),
				lockedReason,
				offerEndsAt: isoOrNull(group.expiresAt),
				pinned: false,
				playedSeconds: null,
				score: 0,
				startedAt: null,
				status: lockedReason ? "locked" : "offered",
				timeLimitSeconds: info.timeLimit,
			},
		];
	});
	return { cards, config, side };
}
