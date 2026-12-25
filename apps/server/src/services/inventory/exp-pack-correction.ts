// Takes back the XP an EXP pack gave above its label (#2050). Until the fix a
// pack was multiplied by every XP boost and the rebirth boost. This lowers, for
// the players on the list only, the career XP, the season XP and the day of
// each such pack by what was too much. The XP on the label, all XP from play,
// rebirths, credits, chests, items and medals stay.
//
// The records decide: the XP row of the use says what a pack gave, the item
// history says which pack it was.
//
// Safe to run twice: each corrected use leaves one XP row that points at the
// row of the use, and the transaction reads those first. Two runs at the same
// time both write the player's profile, so one of them starts over and then
// finds the rows of the other. The player's one message is in the same
// transaction.
import { rebirthBoost } from "@hype/contracts/rebirth";
import {
	ItemHistoryModel,
	mongoose,
	ProfileModel,
	type RebirthDoc,
	RebirthModel,
	SeasonPlayerModel,
	StoreItemModel,
	XpDayModel,
	XpEntryModel,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { notify } from "../core/notifications";
import {
	SHOWN_LEVEL_FIELDS,
	type ShownLevelSource,
	shownLevel,
	shownXp,
} from "../core/shown-level";
import { xpDayKey } from "../core/xp-day";
import { seasonAtTime } from "../progression/seasons/seasons";

type ClientSession = mongoose.ClientSession;
type ObjectId = mongoose.Types.ObjectId;

/** The XP reason of a correction row. */
export const EXP_PACK_CORRECTION_REASON = "inventory.exppack.correction";
const REF_TYPE = "XpEntry";
const IN_GAME = "game:store.use.expPack";
const ON_WEBSITE = "inventory.use.exppack";
const EXP_PACK_RE = /^Item_EXPPack(\d{1,9})$/iu;

/**
 * When the score would fall below the XP already spent on rebirths: "stop"
 * leaves the player alone; "lowerSpent" also takes the extra XP from before the
 * last rebirth off the spent XP, since those rebirths were paid with it.
 */
export type WhenShort = "lowerSpent" | "stop";

/** One use of a pack that gave more than its label. */
export interface PackExtra {
	at: Date;
	career: number;
	/** Season XP above the label (on the website a pack gave the label). */
	extraSeason: number;
	/** Career XP above the label. */
	extraXp: number;
	inGame: boolean;
	label: number;
	rowId: ObjectId;
}

interface Standing {
	level: number;
	score: number;
	/** XP per season number. */
	seasons: Record<string, number>;
	shownXp: number;
	spentXp: number;
}

export interface CorrectionReport {
	after: Standing;
	before: Standing;
	extras: PackExtra[];
	extraXp: number;
	/** Score below the spent XP, before `lowerSpent`. */
	shortBy: number;
	/** Why nothing is taken, or null. */
	stopped: string | null;
}

/** The message each corrected player gets, once. */
export const correctionMessage = (extraXp: number): string =>
	`XP potions were giving far more XP than their label because of a bug. It's fixed, and we took back the extra ${extraXp.toLocaleString("en-US")} XP. You keep the XP on the label and everything you earned by playing. You did nothing wrong.`;

interface UseRow {
	_id: ObjectId;
	createdAt: Date;
	delta: number;
	reason: string;
	refId?: string;
}

type RebirthStep = Pick<RebirthDoc, "at" | "to">;

/** Label XP of every used pack, by the game event and by the inventory row. */
async function labelsOf(
	userId: ObjectId,
	session: ClientSession | undefined
): Promise<Map<string, number>> {
	const packs = await StoreItemModel.find(
		{ function: EXP_PACK_RE },
		{ function: 1 },
		{ session }
	).lean<{ _id: ObjectId; function: string }[]>();
	const xpOf = new Map(
		packs.map((p) => [
			String(p._id),
			Number(EXP_PACK_RE.exec(p.function)?.[1] ?? 0),
		])
	);
	const uses = await ItemHistoryModel.find(
		{
			event: "used",
			itemId: { $in: packs.map((p) => p._id) },
			userIds: userId,
		},
		{ itemId: 1, refId: 1, rowId: 1 },
		{ session }
	).lean<{ itemId: ObjectId; refId?: string; rowId?: ObjectId }[]>();
	const labels = new Map<string, number>();
	for (const use of uses) {
		const xp = xpOf.get(String(use.itemId)) ?? 0;
		for (const key of [use.refId, use.rowId]) {
			if (key) {
				labels.set(String(key), xp);
			}
		}
	}
	return labels;
}

/** Rebirths the player had at `at`, from the history (oldest first). */
const rebirthsAt = (steps: readonly RebirthStep[], at: Date): number =>
	steps.findLast((step) => step.at <= at)?.to ?? 0;

function extraOf(
	row: UseRow,
	label: number | undefined,
	steps: readonly RebirthStep[]
): PackExtra {
	if (!label) {
		throw new Error(`No pack found for the use at ${row.createdAt.toJSON()}`);
	}
	const inGame = row.reason === IN_GAME;
	// In game the season got the same XP without the rebirth boost.
	const season = inGame
		? Math.round(row.delta / rebirthBoost(rebirthsAt(steps, row.createdAt)))
		: label;
	return {
		at: row.createdAt,
		career: row.delta,
		extraSeason: Math.max(0, season - label),
		extraXp: row.delta - label,
		inGame,
		label,
		rowId: row._id,
	};
}

/** Uses that gave too much and are not corrected yet, oldest first. */
async function openExtras(
	userId: ObjectId,
	steps: readonly RebirthStep[],
	session: ClientSession | undefined
): Promise<PackExtra[]> {
	const rows = await XpEntryModel.find(
		{ reason: { $in: [IN_GAME, ON_WEBSITE] }, userId },
		{ createdAt: 1, delta: 1, reason: 1, refId: 1 },
		{ session }
	)
		.sort({ createdAt: 1, _id: 1 })
		.lean<UseRow[]>();
	const corrected = await XpEntryModel.find(
		{ reason: EXP_PACK_CORRECTION_REASON, userId },
		{ refId: 1 },
		{ session }
	).lean<{ refId?: string }[]>();
	const done = new Set(corrected.map((row) => row.refId));
	const labels = await labelsOf(userId, session);
	return rows
		.filter((row) => !done.has(String(row._id)))
		.map((row) => extraOf(row, labels.get(row.refId ?? ""), steps))
		.filter((extra) => extra.extraXp > 0);
}

const sum = (values: readonly number[]) => values.reduce((a, b) => a + b, 0);

/** Adds `amount` to the total of `key`. */
const add = <K>(totals: Map<K, number>, key: K, amount: number) =>
	totals.set(key, (totals.get(key) ?? 0) + amount);

async function seasonTotals(
	extras: readonly PackExtra[],
	session: ClientSession | undefined
): Promise<Map<number, number>> {
	const totals = new Map<number, number>();
	for (const extra of extras) {
		if (extra.extraSeason > 0) {
			// biome-ignore lint/performance/noAwaitInLoops: a handful of packs, one session
			const season = await seasonAtTime(extra.at, session);
			if (!season) {
				throw new Error(`No season at ${extra.at.toJSON()}`);
			}
			add(totals, season.number, extra.extraSeason);
		}
	}
	return totals;
}

const standing = (
	profile: ShownLevelSource,
	seasons: Record<string, number>
): Standing => ({
	level: shownLevel(profile).level,
	score: profile.score ?? 0,
	seasons,
	shownXp: shownXp(profile),
	spentXp: profile.rebirth?.spentXp ?? 0,
});

interface Plan extends CorrectionReport {
	seasons: Map<number, number>;
	userId: ObjectId;
}

async function planOf(
	steamId: string,
	whenShort: WhenShort,
	session: ClientSession | undefined
): Promise<Plan> {
	const profile = await ProfileModel.findOne(
		{ steamId },
		{ ...SHOWN_LEVEL_FIELDS, userId: 1 },
		{ session }
	).lean<ShownLevelSource & { userId?: ObjectId }>();
	const userId = profile?.userId;
	if (!(profile && userId)) {
		throw new Error("No profile for a player on the list");
	}
	const steps = await RebirthModel.find(
		{ userId },
		{ at: 1, to: 1 },
		{ session }
	)
		.sort({ from: 1 })
		.lean<RebirthStep[]>();
	const extras = await openExtras(userId, steps, session);
	const extraXp = sum(extras.map((extra) => extra.extraXp));
	const seasons = await seasonTotals(extras, session);
	const seasonRows = await SeasonPlayerModel.find(
		{ season: { $in: [...seasons.keys()] }, userId },
		{ season: 1, xp: 1 },
		{ session }
	).lean<{ season: number; xp: number }[]>();
	const seasonXp = new Map(seasonRows.map((row) => [row.season, row.xp]));

	const score = (profile.score ?? 0) - extraXp;
	const spentXp = profile.rebirth?.spentXp ?? 0;
	const shortBy = Math.max(0, spentXp - score);
	const lastRebirth = steps.at(-1)?.at;
	const spentExtra =
		shortBy > 0 && whenShort === "lowerSpent" && lastRebirth
			? sum(extras.filter((e) => e.at < lastRebirth).map((e) => e.extraXp))
			: 0;
	const spentAfter = spentXp - spentExtra;
	const seasonsAfter = [...seasons].map(
		([season, extra]) => [season, (seasonXp.get(season) ?? 0) - extra] as const
	);
	let stopped: string | null = null;
	if (score < spentAfter) {
		stopped = `the score would be ${spentAfter - score} XP below the XP spent on rebirths`;
	} else if (
		score < 0 ||
		spentAfter < 0 ||
		seasonsAfter.some(([, xp]) => xp < 0)
	) {
		stopped = "a total would fall below zero";
	}
	return {
		after: standing(
			{
				...profile,
				...(profile.rebirth
					? { rebirth: { ...profile.rebirth, spentXp: spentAfter } }
					: {}),
				score,
			},
			Object.fromEntries(seasonsAfter)
		),
		before: standing(profile, Object.fromEntries(seasonXp)),
		extras,
		extraXp,
		seasons,
		shortBy,
		stopped,
		userId,
	};
}

/** The rows of the correction, one per use, with the score after each. */
async function writeRows(plan: Plan, session: ClientSession): Promise<void> {
	const createdAt = new Date();
	let { score } = plan.before;
	await XpEntryModel.insertMany(
		plan.extras.map((extra) => {
			score -= extra.extraXp;
			return {
				_id: new mongoose.Types.ObjectId(),
				balanceAfter: score,
				createdAt,
				delta: -extra.extraXp,
				meta: { given: extra.career, label: extra.label },
				reason: EXP_PACK_CORRECTION_REASON,
				refId: String(extra.rowId),
				refType: REF_TYPE,
				userId: plan.userId,
			};
		}),
		{ session }
	);
}

/** The day graph: a pack in game counted as XP from the game too. */
async function writeDays(
	steamId: string,
	extras: readonly PackExtra[],
	session: ClientSession
): Promise<void> {
	const xp = new Map<string, number>();
	const gameXp = new Map<string, number>();
	for (const extra of extras) {
		const date = xpDayKey(extra.at);
		add(xp, date, extra.extraXp);
		add(gameXp, date, extra.inGame ? extra.extraXp : 0);
	}
	for (const [date, extra] of xp) {
		const game = gameXp.get(date) ?? 0;
		// biome-ignore lint/performance/noAwaitInLoops: one transaction, one write at a time
		const day = await XpDayModel.updateOne(
			{ date, gameXp: { $gte: game }, steamId, xp: { $gte: extra } },
			{ $inc: { gameXp: -game, xp: -extra } },
			{ session }
		);
		if (day.matchedCount !== 1) {
			throw new Error(`The XP of ${date} is lower than its packs gave`);
		}
	}
}

async function writePlan(
	steamId: string,
	plan: Plan,
	session: ClientSession
): Promise<void> {
	const { after, before, extraXp, userId } = plan;
	const profile = await ProfileModel.updateOne(
		{ userId },
		{
			$inc: {
				score: -extraXp,
				...(after.spentXp === before.spentXp
					? {}
					: { "rebirth.spentXp": after.spentXp - before.spentXp }),
			},
		},
		{ session }
	);
	if (profile.matchedCount !== 1) {
		throw new Error("The profile is gone");
	}
	await writeRows(plan, session);
	for (const [season, extra] of plan.seasons) {
		// biome-ignore lint/performance/noAwaitInLoops: one transaction, one write at a time
		await SeasonPlayerModel.updateOne(
			{ season, userId },
			{ $inc: { xp: -extra } },
			{ session }
		);
	}
	await writeDays(steamId, plan.extras, session);
	await notify(
		{
			message: correctionMessage(extraXp),
			recipientId: userId,
			title: "Extra XP taken back",
			type: "xp.correction",
		},
		session
	);
}

const reportOf = ({
	seasons: _seasons,
	userId: _userId,
	...report
}: Plan): CorrectionReport => report;

/** What a correction would do to one player (`write: false`), or do it. */
export async function correctExpPacks({
	steamId,
	whenShort = "stop",
	write,
}: {
	steamId: string;
	whenShort?: WhenShort;
	write: boolean;
}): Promise<CorrectionReport> {
	if (!write) {
		return reportOf(await planOf(steamId, whenShort, undefined));
	}
	return await withTransaction(async (session) => {
		const plan = await planOf(steamId, whenShort, session);
		if (!plan.stopped && plan.extras.length > 0) {
			await writePlan(steamId, plan, session);
		}
		return reportOf(plan);
	});
}
