// Shared by the sponsored quest suites: sponsors, a proposal, the copy a
// player gets and finishes through the game's own code, and the check that the
// credits add up in every end state.
import { expect } from "bun:test";

import type { SponsoredQuestCreateInput } from "@hype/contracts/sponsored-quests";
import {
	GamePlayerSocialModel,
	GameServerModel,
	LedgerEntryModel,
	mongoose,
	PlayerQuestModel,
	SponsoredQuestModel,
	SponsoredQuestPayoutModel,
	SponsoredServerModel,
} from "@hype/db";

import { runSiteAction } from "../game/core/site-ctx";
import { insertQuest, pickQuest } from "../game/quests-law/quest-pick";
import {
	type SettleFullReport,
	settleFullQuests,
} from "../game/quests-law/settle-full";
import { makeProfile } from "../player-contracts/test-helpers";
import { LEDGER_REASONS } from "./money";

type Id = mongoose.Types.ObjectId;

/** What a sponsor starts with: $100. */
export const START = 10_000;
export const GOAL = 10;
export const REWARD = 500;

/** 10 kills, $5 for each of 2 players, for a week. */
export const proposal = (
	over: Partial<SponsoredQuestCreateInput> = {}
): SponsoredQuestCreateInput => ({
	description: "",
	durationDays: 7,
	goal: GOAL,
	rewardCents: REWARD,
	slots: 2,
	target: { kind: "creator" },
	task: { classes: [], code: "kill", gamemodes: [], maps: [], teams: [] },
	...over,
});

type Profile = Awaited<ReturnType<typeof makeProfile>>;

/** A player with a creator tag. */
export async function makeCreator(
	opts: Parameters<typeof makeProfile>[0] = {}
): Promise<Profile> {
	const profile = await makeProfile({ credits: START, ...opts });
	await GamePlayerSocialModel.create({
		creator: { twitch: "titan_live" },
		steamId: profile.steamId,
	});
	return profile;
}

/** The owner of a live sponsored server, and that server. */
export async function makeServerSponsor(
	coAdminSteamIds: string[] = []
): Promise<Profile & { serverId: string }> {
	const profile = await makeProfile({ credits: START });
	const server = await GameServerModel.create({
		address: "203.0.113.7:27015",
		enabled: true,
		region: "SEA",
	});
	await SponsoredServerModel.create({
		coAdminSteamIds,
		gameServerId: server._id,
		source: "adopted",
		steamId: profile.steamId,
		userId: profile.userId,
	});
	return { ...profile, serverId: String(server._id) };
}

/** One drop, picked and given by the game's own code. Null: nothing to get. */
export const giveCopy = (userId: Id): Promise<Id | null> =>
	runSiteAction(
		{
			ledgerRef: { id: new mongoose.Types.ObjectId(), type: "Test" },
			type: "site.test.drop",
			userId,
		},
		async (ctx) => {
			const picked = await pickQuest(ctx, [], { plusOnly: false });
			return picked
				? await insertQuest(
						{ steamId: ctx.steamId as string, userId },
						picked,
						ctx.occurredAt,
						ctx.session
					)
				: null;
		}
	);

/** The player reaches the goal; the game completes and pays the copy. */
export async function finish(copyId: Id | null): Promise<SettleFullReport> {
	await PlayerQuestModel.updateOne({ _id: copyId }, { progress: GOAL });
	return await settleFullQuests(true);
}

async function ledger(id: string, reason: string): Promise<number> {
	const rows = await LedgerEntryModel.find(
		{ reason, refId: id, refType: "SponsoredQuest" },
		{ delta: 1 }
	).lean();
	return rows.reduce((sum, row) => sum + row.delta, 0);
}

/**
 * The credits of one quest add up: held + paid + given back is what the
 * sponsor paid in, one payout row for each paid player, and the ledger says
 * the same.
 */
export async function expectBalanced(id: string) {
	const quest = await SponsoredQuestModel.findById(id).lean();
	if (!quest) {
		throw new Error("expectBalanced: no quest");
	}
	const payouts = await SponsoredQuestPayoutModel.find({
		sponsoredQuestId: quest._id,
	}).lean();
	const paid = payouts.reduce((sum, row) => sum + row.cents, 0);
	expect(quest.escrowCents).toBeGreaterThanOrEqual(0);
	expect(quest.paidCents).toBe(paid);
	expect(quest.completions).toBe(payouts.length);
	expect(quest.poolCents).toBe(
		quest.paidCents + quest.refundedCents + quest.escrowCents
	);
	expect(await ledger(id, LEDGER_REASONS.fund)).toBe(0 - quest.poolCents);
	expect(await ledger(id, LEDGER_REASONS.payout)).toBe(quest.paidCents);
	expect(await ledger(id, LEDGER_REASONS.refund)).toBe(quest.refundedCents);
	return quest;
}
