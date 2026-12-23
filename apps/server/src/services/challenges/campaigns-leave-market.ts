// Campaigns are not on the Market (#1627). For a while every campaign pack had
// a copy there: a normal Market contract (`Contract.origin` "campaign"), so a
// campaign got a time limit, a drop fee and a late fee, and it has none of
// those. This takes the copies off for good:
//
// - A copy is switched off and its offers go. A run a player holds stays: it
//   can be finished and claimed (../progression/contracts.ts
//   `purgeDisabledRuns`), and it has no fee and no end that matters, because
//   the copy counts as a side contract with a year of time from here on.
// - Credits a player paid for dropping a copy, or for being late with one, go
//   back once. The record is the ledger row, which names the fee it returns
//   (`refType` "LedgerEntry"), and a notification to the player.
//
// Safe to run again and by two servers at once: a copy that is off is left
// alone, and a fee that has its return row is never returned again. It has no
// "done" marker on purpose: during a deploy a server of the version before can
// still write a copy or take a fee, and the next hour's run picks that up.
import {
	ContractModel,
	ContractOfferModel,
	ContractRunModel,
	GameContractMetaModel,
	LedgerEntryModel,
	type mongoose,
	NotificationModel,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";
import { credit, formatCredits } from "@hype/db/lib/wallet";

type Id = mongoose.Types.ObjectId;

const YEAR_SECONDS = 365 * 86_400;

/** Ledger reasons of the fees a copy could cost. */
const FEE_REASONS = [
	"game:contracts.abandon",
	"site:contracts.abandon",
	"game:contracts.overdue",
];
const RETURN_REASON = "site:contracts.campaignFeeReturn";

export interface CampaignsLeaveMarket {
	/** Names of the copies switched off now. */
	copies: string[];
	/** Offers taken off the board now. */
	offers: number;
	/** Fees returned now, in credit cents, by the ledger row of the fee. */
	returned: { cents: number; feeId: string }[];
}

/** Switches off every copy that is on, or that is parked and could come back. */
function switchOff(): Promise<Pick<CampaignsLeaveMarket, "copies" | "offers">> {
	return withTransaction(async (session) => {
		const copies = await ContractModel.find(
			{
				$or: [{ enabled: true }, { parkedAt: { $ne: null } }],
				origin: "campaign",
			},
			{ name: 1 },
			{ session }
		).lean();
		if (copies.length === 0) {
			return { copies: [], offers: 0 };
		}
		const ids = copies.map((copy) => copy._id);
		await ContractModel.updateMany(
			{ _id: { $in: ids } },
			{ $set: { enabled: false, parkedAt: null } },
			{ session }
		);
		// A side contract costs nothing to drop and is never late.
		await GameContractMetaModel.updateMany(
			{ contractId: { $in: ids } },
			{ $set: { category: "side", timeLimitSeconds: YEAR_SECONDS } },
			{ session }
		);
		const { deletedCount: offers } = await ContractOfferModel.deleteMany(
			{ contractId: { $in: ids } },
			{ session }
		);
		return { copies: copies.map((copy) => copy.name ?? ""), offers };
	});
}

/** What a copy's run cost its player, as the ledger has it. */
async function feesPaid() {
	const copies = await ContractModel.find(
		{ origin: "campaign" },
		{ _id: 1 }
	).lean();
	const runs = await ContractRunModel.find(
		{ contractId: { $in: copies.map((copy) => copy._id) } },
		{ userId: 1 }
	).lean();
	if (runs.length === 0) {
		return [];
	}
	const fees = await LedgerEntryModel.find(
		{
			currency: "credits",
			delta: { $lt: 0 },
			"meta.runId": { $in: runs.map((run) => String(run._id)) },
			reason: { $in: FEE_REASONS },
			userId: { $in: runs.flatMap((run) => run.userId ?? []) },
		},
		{ delta: 1, meta: 1, userId: 1 }
	).lean();
	const done = new Set(
		(
			await LedgerEntryModel.distinct("refId", {
				reason: RETURN_REASON,
				refId: { $in: fees.map((fee) => String(fee._id)) },
				refType: "LedgerEntry",
			})
		).map(String)
	);
	return fees.filter((fee) => !done.has(String(fee._id)));
}

/** Returns one fee; false when another server did it first. */
function returnFee(
	fee: { _id: Id; delta: number; meta?: unknown; userId: Id },
	now: Date
): Promise<boolean> {
	const cents = -fee.delta;
	const feeId = String(fee._id);
	const { runId } = fee.meta as { runId: string };
	return withTransaction(async (session) => {
		// `credit` writes the player's balance, so of two servers at once one gets
		// a write conflict, starts again and then sees the other's row here.
		const before = await LedgerEntryModel.exists({
			reason: RETURN_REASON,
			refId: feeId,
			refType: "LedgerEntry",
		}).session(session);
		if (before) {
			return false;
		}
		await credit(fee.userId, "credits", cents, {
			meta: { runId },
			reason: "site:contracts.campaignFeeReturn",
			ref: { id: fee._id, type: "LedgerEntry" },
			session,
		});
		await NotificationModel.create(
			[
				{
					category: "system",
					createdAt: now,
					message: `Campaigns have no fees. You got back the $${formatCredits(cents)} you paid on the contract of a campaign.`,
					payload: { href: "/contracts", runId },
					recipientId: fee.userId,
					title: "Contract fee returned",
					type: "contracts.feeReturned",
				},
			],
			{ session }
		);
		return true;
	});
}

export async function campaignsLeaveMarket(
	now = new Date()
): Promise<CampaignsLeaveMarket> {
	const off = await switchOff();
	const returned: CampaignsLeaveMarket["returned"] = [];
	for (const fee of await feesPaid()) {
		// biome-ignore lint/performance/noAwaitInLoops: one short transaction per fee
		if (await returnFee(fee, now)) {
			returned.push({ cents: -fee.delta, feeId: String(fee._id) });
		}
	}
	return { ...off, returned };
}
