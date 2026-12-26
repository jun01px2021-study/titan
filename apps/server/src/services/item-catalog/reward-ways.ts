// Items the reward tables give (#1622): battle pass tiers, campaigns and
// contracts, each by its name and with its page. A reward that is over says
// what it was; one that has not opened yet is only noted as planned, because
// telling it would give the campaign or pass away.
import {
	BattlepassRewardModel,
	CampaignModel,
	ChallengeCategoryModel,
	ChallengeModel,
	ChallengeRewardModel,
	ChallengeSetModel,
	ChallengeSetRewardModel,
	ContractModel,
	ContractOfferModel,
	GameContractRewardModel,
	StoreItemModel,
} from "@hype/db";

import {
	isEventSet,
	isExpired,
	isLive,
	needsGems,
	unlockTime,
} from "../challenges/rules";
import { cleanItemName } from "../commerce/items";
import { RANDOM_ITEM_FUNCTION } from "../commerce/random-items";
import {
	addWay,
	makeWay,
	newWayTable,
	quotedName,
	type RowId,
	timesText,
	type WayTable,
} from "./ways";

/** Where a reward stands: open, over, or not opened yet. */
type Stand = "now" | "past" | "planned";

/* ------------------------------- battle pass ------------------------------ */

interface PassRow {
	_id: RowId;
	enabled?: boolean | null;
	endsAt?: Date | null;
	name: string;
	slug: string;
	startsAt?: Date | null;
}

const LEADING_THE = /^the\s+/i;
const SAYS_PASS = /battle ?pass/i;

/** "Killing Camp Battle Pass", whether or not the name says it. */
export function passName(name: string): string {
	const text = cleanItemName(name).trim().replace(LEADING_THE, "");
	return SAYS_PASS.test(text) ? text : `${text} Battle Pass`;
}

const time = (date: Date | null | undefined): number | null =>
	date ? date.getTime() : null;

/** The pass being played: enabled and running, the newest if several are. */
function runningPass(passes: readonly PassRow[], now: number): string | null {
	const [running] = passes
		.filter(
			(pass) =>
				pass.enabled &&
				(time(pass.startsAt) ?? 0) <= now &&
				(time(pass.endsAt) ?? 0) > now
		)
		.sort((a, b) => (time(b.startsAt) ?? 0) - (time(a.startsAt) ?? 0));
	return running ? String(running._id) : null;
}

function passStand(pass: PassRow, running: string | null, now: number): Stand {
	if (String(pass._id) === running) {
		return "now";
	}
	const notStarted = (time(pass.startsAt) ?? 0) > now;
	const heldBack = !pass.enabled && (time(pass.endsAt) ?? 0) > now;
	return notStarted || heldBack ? "planned" : "past";
}

export async function passWays(now: Date): Promise<WayTable> {
	const [rows, passes] = await Promise.all([
		BattlepassRewardModel.find({}, { campaignId: 1, itemId: 1, level: 1 })
			.sort({ campaignId: 1, level: 1 })
			.lean<{ campaignId: RowId; itemId: RowId; level: number }[]>(),
		CampaignModel.find(
			{},
			{ enabled: 1, endsAt: 1, name: 1, slug: 1, startsAt: 1 }
		).lean<PassRow[]>(),
	]);
	const table = newWayTable();
	const byId = new Map(passes.map((pass) => [String(pass._id), pass]));
	const running = runningPass(passes, now.getTime());
	for (const { campaignId, itemId, level } of rows) {
		const pass = byId.get(String(campaignId));
		if (!pass) {
			continue;
		}
		const stand = passStand(pass, running, now.getTime());
		if (stand === "planned") {
			table.planned.add(String(itemId));
			continue;
		}
		const tier = `${level} of the ${passName(pass.name)}`;
		addWay(
			table,
			itemId,
			makeWay(
				"battlePass",
				stand === "now" ? `Tier ${tier}` : `Was tier ${tier}`,
				{
					href: pass.enabled ? `/battlepass/${pass.slug}` : null,
					state: stand,
				}
			)
		);
	}
	return table;
}

/* -------------------------------- campaigns ------------------------------- */

interface SetRow {
	_id: RowId;
	categoryId?: RowId | null;
	code?: string | null;
	enabled: boolean;
	eventId?: RowId | null;
	expiresAt?: Date | null;
	/** Unlocked with gems until then (#190). */
	freeAt?: Date | null;
	gemPrice?: number | null;
	/** Set on rows of the old site: those were published there. */
	legacyId?: number | null;
	name: string;
	/** Only a new player gets it, with their first join (#2089). */
	newPlayersOnly?: boolean | null;
	parkedAt?: Date | null;
	rewardRequirement?: number | null;
	rewardsReturnedAt?: Date | null;
	unlockAt?: Date | null;
}

const SET_FIELDS = {
	categoryId: 1,
	code: 1,
	enabled: 1,
	eventId: 1,
	expiresAt: 1,
	freeAt: 1,
	gemPrice: 1,
	legacyId: 1,
	name: 1,
	newPlayersOnly: 1,
	parkedAt: 1,
	rewardRequirement: 1,
	rewardsReturnedAt: 1,
	unlockAt: 1,
} as const;

function setStand(
	set: SetRow,
	openCategories: ReadonlySet<string>,
	now: Date
): Stand {
	const old = typeof set.legacyId === "number";
	const unlock = unlockTime(set.unlockAt);
	// Without a date it never opens, unless the old site already ran it.
	if (Number.isFinite(unlock) ? unlock > now.getTime() : !old) {
		return "planned";
	}
	const played =
		isLive(set, now) &&
		openCategories.has(String(set.categoryId)) &&
		!set.rewardsReturnedAt;
	if (played) {
		return "now";
	}
	const over =
		set.enabled || isExpired(set, now) || Boolean(set.parkedAt) || old;
	// Switched off and never on: a draft, staff have not published it.
	return over ? "past" : "planned";
}

/** The page a campaign is played from. An event code is never told. */
function setHref(set: SetRow): string | null {
	if (set.eventId) {
		return `/events/${String(set.eventId)}`;
	}
	return isEventSet(set) || set.newPlayersOnly
		? null
		: `/contracts/campaign?set=${String(set._id)}`;
}

/** What a player calls it: "campaign", or whose it is. */
function setKind(set: SetRow): string {
	if (set.newPlayersOnly) {
		return "campaign for new players";
	}
	return isEventSet(set) ? "event campaign" : "campaign";
}

const sentence = (words: string) =>
	`${words.charAt(0).toUpperCase()}${words.slice(1)}`;

/** One reward of a campaign: of a goal (its name), or of the whole set. */
interface SetReward {
	goal: string | null;
	itemId: RowId;
	quantity?: number | null;
	set: SetRow;
}

async function setRewards(): Promise<SetReward[]> {
	const [goalRows, setRows, goals, sets] = await Promise.all([
		ChallengeRewardModel.find(
			{},
			{ challengeId: 1, itemId: 1, quantity: 1 }
		).lean<{ challengeId: RowId; itemId: RowId; quantity?: number }[]>(),
		ChallengeSetRewardModel.find({}, { itemId: 1, quantity: 1, setId: 1 }).lean<
			{ itemId: RowId; quantity?: number; setId: RowId }[]
		>(),
		ChallengeModel.find({}, { name: 1, setId: 1 }).lean<
			{ _id: RowId; name: string; setId: RowId }[]
		>(),
		ChallengeSetModel.find({}, SET_FIELDS).lean<SetRow[]>(),
	]);
	const setOf = new Map(sets.map((set) => [String(set._id), set]));
	const goalOf = new Map(goals.map((goal) => [String(goal._id), goal]));
	const out: SetReward[] = [];
	for (const { itemId, quantity, setId } of setRows) {
		const set = setOf.get(String(setId));
		// -1: the set pays nothing of its own, only its goals do.
		if (set && set.rewardRequirement !== -1) {
			out.push({ goal: null, itemId, quantity, set });
		}
	}
	for (const { challengeId, itemId, quantity } of goalRows) {
		const goal = goalOf.get(String(challengeId));
		const set = goal && setOf.get(String(goal.setId));
		if (goal && set) {
			out.push({ goal: goal.name, itemId, quantity, set });
		}
	}
	return out;
}

/** "Goal "Last man", x3". */
const goalText = (goal: string | null, quantity?: number | null): string =>
	[goal === null ? "" : `Goal${quotedName(goal)}`, timesText(quantity)]
		.filter(Boolean)
		.join(", ");

export async function campaignWays(now: Date): Promise<WayTable> {
	const [rewards, random, categories] = await Promise.all([
		setRewards(),
		StoreItemModel.distinct("_id", { function: RANDOM_ITEM_FUNCTION }),
		ChallengeCategoryModel.find({ enabled: true }, { _id: 1 }).lean<
			{ _id: RowId }[]
		>(),
	]);
	const open = new Set(categories.map((category) => String(category._id)));
	const randomIds = new Set(random.map(String));
	const table = newWayTable();
	for (const { goal, itemId, quantity, set } of rewards) {
		// A pack to unlock with gems pays no random item any more (#1770).
		const stopped = needsGems(set, now) && randomIds.has(String(itemId));
		const played = setStand(set, open, now);
		const stand = stopped && played === "now" ? "past" : played;
		if (stand === "planned") {
			table.planned.add(String(itemId));
			continue;
		}
		const kind = setKind(set);
		const name = quotedName(set.name);
		addWay(
			table,
			itemId,
			makeWay(
				"campaign",
				stand === "now"
					? `${sentence(kind)}${name}`
					: `Was in the ${kind}${name}`,
				{
					detail: goalText(goal, quantity),
					href: stand === "now" ? setHref(set) : null,
					state: stand,
				}
			)
		);
	}
	return table;
}

/* -------------------------------- contracts ------------------------------- */

interface ContractRow {
	_id: RowId;
	enabled?: boolean | null;
	event?: string | null;
	firstOfferedAt?: Date | null;
	kind?: "player" | "team" | null;
	lastOfferedAt?: Date | null;
	legacyId?: number | null;
	name?: string | null;
	origin?: "guild" | "pool" | "theme" | null;
	parkedAt?: Date | null;
}

const CONTRACT_FIELDS = {
	enabled: 1,
	event: 1,
	firstOfferedAt: 1,
	kind: 1,
	lastOfferedAt: 1,
	legacyId: 1,
	name: 1,
	origin: 1,
	parkedAt: 1,
} as const;

/** A holiday contract is only given while it is on the board. */
function contractStand(
	contract: ContractRow,
	offered: ReadonlySet<string>
): Stand {
	const timed = Boolean(contract.event);
	const on = contract.enabled && !contract.parkedAt;
	if (on && (!timed || offered.has(String(contract._id)))) {
		return "now";
	}
	const wasOn =
		contract.firstOfferedAt ||
		contract.lastOfferedAt ||
		typeof contract.legacyId === "number";
	return wasOn ? "past" : "planned";
}

function contractWay(contract: ContractRow, stand: "now" | "past") {
	const team = contract.origin === "guild" || contract.kind === "team";
	const name = quotedName(contract.name);
	if (stand === "past") {
		return makeWay("contract", `Was a reward of the contract${name}`, {
			state: "past",
		});
	}
	return makeWay("contract", `${team ? "Team contract" : "Contract"}${name}`, {
		href: team ? "/contracts/team" : "/contracts",
	});
}

export async function contractWays(now: Date): Promise<WayTable> {
	const [rows, contracts, offered] = await Promise.all([
		GameContractRewardModel.find(
			{},
			{ contractId: 1, itemId: 1, quantity: 1 }
		).lean<{ contractId: RowId; itemId: RowId; quantity?: number }[]>(),
		// A player contract is one player's own order: it is no source of items.
		// Nor is the copy a campaign had on the Market (#1627).
		ContractModel.find(
			{ kind: { $ne: "player" }, origin: { $ne: "campaign" } },
			CONTRACT_FIELDS
		).lean<ContractRow[]>(),
		ContractOfferModel.distinct("contractId", { expiresAt: { $gt: now } }),
	]);
	const table = newWayTable();
	const byId = new Map(contracts.map((row) => [String(row._id), row]));
	const onBoard = new Set(offered.map(String));
	for (const { contractId, itemId, quantity } of rows) {
		const contract = byId.get(String(contractId));
		if (!contract || quantity === 0) {
			continue;
		}
		const stand = contractStand(contract, onBoard);
		if (stand === "planned") {
			table.planned.add(String(itemId));
			continue;
		}
		addWay(table, itemId, {
			...contractWay(contract, stand),
			detail: timesText(quantity),
		});
	}
	return table;
}
