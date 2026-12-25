// A new achievement coin tells its player (#343): one notification on the
// site for each coin, and a line in the chat of the game server they are on.
//
// Where a coin stands is worked out from live numbers (./numbers.ts). The rows
// in `achievement_tiers` remember which coins were dealt with: one row per
// player, achievement and tier, never taken away, written in the transaction
// that tells the player. So each coin is told once, also when two looks run
// at the same time or a number drops and climbs again.
//
// The first look at a player, or at an achievement that is new, notes what is
// there without a word: they had it already.
import {
	ACHIEVEMENTS,
	type Achievement,
	type AchievementState,
	achievementStates,
	COIN_METALS,
	taskText,
} from "@hype/contracts/achievements";
import { AchievementTierModel, mongoose, ProfileModel } from "@hype/db";
import { isDuplicateKeyError } from "@hype/db/lib/errors";
import { withTransaction } from "@hype/db/lib/tx";
import { ECONOMY_WELCOME_BOOST_NOTICE } from "@hype/game-contract";

import { notify } from "../core/notifications";
import { queuePlayerPush } from "../game/core/player-push";
import { achievementNumbersOf } from "./numbers";

type ObjectId = mongoose.Types.ObjectId;

/**
 * - `live`: a number just went up. Note and tell what is new.
 * - `first`: note the achievements nobody looked at yet, leave the others.
 * - `quiet`: note everything and tell nothing (after a backfill).
 */
export type TierLook = "live" | "first" | "quiet";

export interface TierSync {
	/** Coins noted for the first time. */
	marked: number;
	/** False: the user has no profile. */
	player: boolean;
	/** Coins the player was told about. */
	told: number;
}

/** Looked at, no coin yet (also the tier of an unstruck coin). */
const NO_COIN = -1;

interface NewMark {
	achievement: Achievement;
	tell: boolean;
	tier: number;
}

/** The highest tier noted for each achievement of `userId`. */
async function knownTiers(userId: ObjectId): Promise<Map<string, number>> {
	const rows = await AchievementTierModel.find(
		{ userId },
		{ achievement: 1, tier: 1 }
	).lean<{ achievement: string; tier: number }[]>();
	const known = new Map<string, number>();
	for (const { achievement, tier } of rows) {
		known.set(achievement, Math.max(tier, known.get(achievement) ?? NO_COIN));
	}
	return known;
}

/** The rows one achievement still needs. */
function newMarks(
	{ achievement, tier }: AchievementState,
	known: number | undefined,
	look: TierLook
): NewMark[] {
	if (known === undefined && tier === NO_COIN) {
		return [{ achievement, tell: false, tier }];
	}
	if (known !== undefined && look === "first") {
		return [];
	}
	const from = (known ?? NO_COIN) + 1;
	const tell = known !== undefined && look === "live";
	return Array.from({ length: Math.max(0, tier - from + 1) }, (_, i) => ({
		achievement,
		tell,
		tier: from + i,
	}));
}

/** The words of one new coin: "Gold coin: Body Count". */
export function coinNews(
	achievement: Achievement,
	tier: number
): { message: string; title: string } {
	const metal = COIN_METALS[tier]?.name ?? "New";
	const task = taskText(achievement, achievement.goals[tier] ?? 0);
	return {
		message: `${task}: done. All your coins are on your profile.`,
		title: `${metal} coin: ${achievement.name}`,
	};
}

async function tellCoin(
	player: { steamId: string; userId: ObjectId },
	{ achievement, tier }: NewMark,
	session: mongoose.ClientSession
): Promise<void> {
	const { message, title } = coinNews(achievement, tier);
	await notify(
		{
			category: "activity",
			href: `/u/${player.steamId}/achievements`,
			message,
			payload: { achievement: achievement.id, tier },
			recipientId: player.userId,
			title,
			type: "achievement.tier",
		},
		session
	);
	// The game plugin prints the `text` of this notice in the player's own chat
	// (at most 255 bytes) and does nothing else with it, so a coin needs no
	// notice of its own. A player who is on no server gets nothing queued.
	await queuePlayerPush(
		{
			hot: [],
			notice: {
				data: { text: `You earned the ${title}. See !achievements.` },
				kind: ECONOMY_WELCOME_BOOST_NOTICE,
			},
			steamId: player.steamId,
		},
		session
	);
}

async function syncOnce(
	userId: ObjectId,
	look: TierLook,
	dryRun: boolean
): Promise<TierSync> {
	const known = await knownTiers(userId);
	const nothing = { marked: 0, player: true, told: 0 };
	if (look === "first" && ACHIEVEMENTS.every(({ id }) => known.has(id))) {
		return nothing;
	}
	const profile = await ProfileModel.findOne({ userId }, { steamId: 1 }).lean<{
		steamId?: string;
	}>();
	if (!profile?.steamId) {
		return { ...nothing, player: false };
	}
	const player = { steamId: profile.steamId, userId };
	const marks = achievementStates(await achievementNumbersOf(player)).flatMap(
		(state) => newMarks(state, known.get(state.achievement.id), look)
	);
	const tell = marks.filter((mark) => mark.tell);
	if (marks.length > 0 && !dryRun) {
		const markedAt = new Date();
		await withTransaction(async (session) => {
			// The rows first: a coin another look has noted ends it here.
			await AchievementTierModel.insertMany(
				marks.map(({ achievement, tell: told, tier }) => ({
					achievement: achievement.id,
					markedAt,
					tier,
					told,
					userId,
				})),
				{ session }
			);
			for (const mark of tell) {
				// biome-ignore lint/performance/noAwaitInLoops: one session, one write at a time
				await tellCoin(player, mark, session);
			}
		});
	}
	return {
		marked: marks.filter(({ tier }) => tier > NO_COIN).length,
		player: true,
		told: tell.length,
	};
}

/**
 * Note the coins of `userId` and tell them what is new. Safe to repeat and to
 * run twice at once: of two looks that find the same coin, one writes its row
 * and tells, the other looks again.
 */
export async function syncAchievementTiers(
	user: ObjectId | string,
	look: TierLook = "live",
	{ dryRun = false }: { dryRun?: boolean } = {}
): Promise<TierSync> {
	const userId = new mongoose.Types.ObjectId(String(user));
	try {
		return await syncOnce(userId, look, dryRun);
	} catch (error) {
		if (!isDuplicateKeyError(error)) {
			throw error;
		}
		return await syncOnce(userId, look, dryRun);
	}
}
