// Shared fixtures of the player hire tests: an idle server, qualified players
// on it, and the money check every end must pass
// (held = payout + fee + refund, and the ledger agrees).
import { expect } from "bun:test";

import type { HireAskInput, HireOfferInput } from "@hype/contracts/hire";
import {
	GamePresenceModel,
	GameServerModel,
	HireJobModel,
	HireOfferModel,
	LedgerEntryModel,
	mongoose,
	ProfileModel,
} from "@hype/db";
import { withdrawableGemsOf } from "@hype/db/lib/gem-parts";

import type { StaffActor } from "../admin/logs";
import { answerJob, askForJob } from "./deal";
import { HIRE_LEDGER } from "./money";
import { saveOffer } from "./offers";
import type { Id, JobRow } from "./types";

const DAY = 86_400_000;

export interface TestPlayer {
	steamId: string;
	userId: Id;
}

export const STAFF: StaffActor = {
	id: new mongoose.Types.ObjectId().toString(),
	name: "Moderator",
	steamId: "76561198000009999",
};

let seq = 0;

/** Enough level and account age for both sides, and some gems. */
export async function qualify(
	filter: { steamId: string } | { userId: Id },
	opts: { days?: number; gems?: number; level?: number } = {}
): Promise<TestPlayer> {
	const row = await ProfileModel.findOneAndUpdate(
		filter,
		{
			$set: {
				gems: opts.gems ?? 0,
				joinedAt: new Date(Date.now() - (opts.days ?? 60) * DAY),
				score: (opts.level ?? 20) * 1000,
			},
		},
		{ returnDocument: "after" }
	).lean<TestPlayer | null>();
	if (!row) {
		throw new Error("qualify: no profile");
	}
	return { steamId: row.steamId, userId: row.userId };
}

export async function makePlayer(
	opts: { days?: number; gems?: number; level?: number } = {}
): Promise<TestPlayer> {
	seq += 1;
	const userId = new mongoose.Types.ObjectId();
	const steamId = String(76_561_198_400_000_000n + BigInt(seq));
	await ProfileModel.create({ name: `Player ${seq}`, steamId, userId });
	return await qualify({ userId }, opts);
}

export async function makeServer(tags: string[] = ["idle"]): Promise<Id> {
	seq += 1;
	const row = await GameServerModel.create({
		address: `10.9.0.${seq}:27015`,
		alias: `Idle ${seq}`,
		tags,
		trust: "official",
	});
	return row._id;
}

/** The player is on that server now. */
export async function joinServer(
	player: TestPlayer,
	serverId: Id
): Promise<void> {
	seq += 1;
	await GamePresenceModel.create({
		endedAt: null,
		installId: "hire-test",
		lastSeenAt: new Date(),
		serverId,
		sessionId: `hire-test:${seq}`,
		startedAt: new Date(),
		steamId: player.steamId,
		userId: player.userId,
	});
}

export const offerInput = (
	over: Partial<HireOfferInput> = {}
): HireOfferInput => ({
	kind: "target",
	maxMinutes: 120,
	minMinutes: 5,
	note: "",
	pricePerMinute: 30,
	...over,
});

export const askInput = (
	offerId: Id | string,
	over: Partial<HireAskInput> = {}
): HireAskInput => ({
	feePercent: 10,
	minutes: 60,
	offerId: String(offerId),
	pricePerMinute: 30,
	...over,
});

export interface Deal {
	hirer: TestPlayer;
	job: JobRow;
	serverId: Id;
	target: TestPlayer;
}

/** A question from a hirer with `gems` to a target standing on the server. */
export async function askedDeal(
	opts: {
		gems?: number;
		minutes?: number;
		now?: Date;
		pricePerMinute?: number;
	} = {}
): Promise<Deal> {
	const now = opts.now ?? new Date();
	const pricePerMinute = opts.pricePerMinute ?? 30;
	const serverId = await makeServer();
	const hirer = await makePlayer({ gems: opts.gems ?? 2000 });
	const target = await makePlayer();
	await joinServer(target, serverId);
	const offer = await saveOffer(target.userId, offerInput({ pricePerMinute }), {
		now,
	});
	const job = await askForJob(
		hirer.userId,
		askInput(offer._id, { minutes: opts.minutes ?? 60, pricePerMinute }),
		{ now }
	);
	return { hirer, job, serverId, target };
}

/** The same, answered with yes: the gems are held. */
export async function openDeal(
	opts: Parameters<typeof askedDeal>[0] = {}
): Promise<Deal> {
	const now = opts?.now ?? new Date();
	const deal = await askedDeal({ ...opts, now });
	const job = await answerJob(deal.target.userId, deal.job._id, true, { now });
	return { ...deal, job };
}

/** Give the player a balance of which `withdrawable` can leave as items. */
export async function setGemParts(
	{ userId }: TestPlayer,
	gems: number,
	withdrawable: number
): Promise<void> {
	await ProfileModel.updateOne(
		{ userId },
		{ $set: { gems, gemsWithdrawable: withdrawable } }
	);
}

/** Both parts of the balance: all gems, and those that can be withdrawn. */
export async function gemPartsOf(
	player: TestPlayer
): Promise<[gems: number, withdrawable: number]> {
	const parts = await withdrawableGemsOf([player.userId]);
	return [await gemsOf(player), parts.get(String(player.userId)) ?? 0];
}

export async function gemsOf({ userId }: TestPlayer): Promise<number> {
	return (
		(await ProfileModel.findOne({ userId }, { gems: 1 }).lean())?.gems ?? 0
	);
}

export async function jobOf(jobId: Id | string): Promise<JobRow> {
	const job = await HireJobModel.findById(jobId).lean<JobRow | null>();
	if (!job) {
		throw new Error("jobOf: no job");
	}
	return job;
}

export const offerOf = (player: TestPlayer) =>
	HireOfferModel.findOne({ userId: player.userId }).lean();

async function ledger(
	jobId: Id,
	reason: string
): Promise<{ rows: number; sum: number }> {
	const rows = await LedgerEntryModel.find(
		{ currency: "gems", reason, refId: String(jobId), refType: "HireJob" },
		{ delta: 1 }
	).lean();
	return { rows: rows.length, sum: rows.reduce((n, r) => n + r.delta, 0) };
}

/** Held = payout + fee + refund once it ended, each booked at most once. */
export async function expectBalanced(jobId: Id): Promise<JobRow> {
	const job = await jobOf(jobId);
	const [hold, payout, refund] = await Promise.all([
		ledger(jobId, HIRE_LEDGER.hold),
		ledger(jobId, HIRE_LEDGER.payout),
		ledger(jobId, HIRE_LEDGER.refund),
	]);
	// "0 -": nothing held is 0, not -0.
	expect(hold.sum).toBe(0 - job.heldGems);
	expect(payout.sum).toBe(job.paidGems);
	expect(refund.sum).toBe(job.refundedGems);
	for (const { rows } of [hold, payout, refund]) {
		expect(rows).toBeLessThanOrEqual(1);
	}
	if (job.status === "done") {
		expect(job.open).toBe(false);
		expect(job.busyIds).toHaveLength(0);
		expect(job.paidGems + job.feeGems + job.refundedGems).toBe(job.heldGems);
	} else {
		expect(payout.rows + refund.rows).toBe(0);
	}
	return job;
}
