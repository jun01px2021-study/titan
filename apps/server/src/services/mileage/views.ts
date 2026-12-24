// The player's own Mileage page (#326): balance, today, the anniversary, the
// rewards and the ledger.
import {
	anniversaryOpenOn,
	anniversaryPoints,
	MILEAGE_REWARD_IDS,
	MILEAGE_REWARDS,
	mileageDay,
	mileageSeconds,
	nextAnniversary,
} from "@hype/contracts/mileage";
import type {
	MileageEntries,
	MileageEntryView,
	MileageSummary,
} from "@hype/contracts/mileage-api";
import {
	GamePlaytimeDayModel,
	MileageBalanceModel,
	MileageEntryModel,
	type mongoose,
} from "@hype/db";
import {
	type CursorQuery,
	cursorFilter,
	cursorPage,
} from "@hype/db/lib/pagination";

import { ownedSoldFlair } from "../flair/ownership";
import { joinedOf, type MileagePlayer, settleMileage } from "./settle";

/** The anniversary that is open and not paid, else the next one. */
function anniversaryView(
	joined: Date | null,
	today: string,
	paid: ReadonlySet<string>
): MileageSummary["anniversary"] {
	if (!joined) {
		return null;
	}
	const now = anniversaryOpenOn(joined, today);
	const open =
		now && !paid.has(`anniversary:${now.day.slice(0, 4)}`) ? now : null;
	const shown = open ?? nextAnniversary(joined, today);
	return {
		day: shown.day,
		open: open !== null,
		points: anniversaryPoints(shown.years),
		years: shown.years,
	};
}

/** GET /api/mileage: pays what is due first, so the page is never behind. */
export async function mileageSummary(
	player: MileagePlayer,
	now = new Date()
): Promise<MileageSummary> {
	const { steamId, userId } = player;
	await settleMileage(player, now);
	const today = mileageDay(now);
	const year = Number(today.slice(0, 4));
	const [balance, bucket, joined, entries, owned] = await Promise.all([
		MileageBalanceModel.findOne({ userId }).lean<{
			balance: number;
			earned: number;
			spent: number;
		}>(),
		GamePlaytimeDayModel.findOne({ day: today, steamId }).lean<{
			afk?: number;
			blu?: number;
			red?: number;
			total?: number;
		}>(),
		joinedOf(player),
		MileageEntryModel.find(
			{
				key: {
					$in: [
						`day:${today}`,
						`anniversary:${year}`,
						`anniversary:${year - 1}`,
					],
				},
				userId,
			},
			{ key: 1 }
		).lean<{ key: string }[]>(),
		ownedSoldFlair({ steamId, userId }, MILEAGE_REWARD_IDS),
	]);
	const paid = new Set(entries.map((entry) => entry.key));
	return {
		anniversary: anniversaryView(joined, today, paid),
		balance: balance?.balance ?? 0,
		earned: balance?.earned ?? 0,
		rewards: MILEAGE_REWARDS.map(({ cost, itemId }) => ({
			cost,
			itemId,
			owned: owned.has(itemId),
		})),
		spent: balance?.spent ?? 0,
		today: {
			minutes: Math.floor(mileageSeconds(bucket ?? {}) / 60),
			paid: paid.has(`day:${today}`),
		},
	};
}

interface EntryRow {
	_id: mongoose.Types.ObjectId;
	balanceAfter: number;
	createdAt: Date;
	day?: string;
	delta: number;
	itemId?: string;
	kind: MileageEntryView["kind"];
	years?: number;
}

/** GET /api/mileage/entries: the ledger, newest first. */
export async function mileageEntries(
	{ userId }: Pick<MileagePlayer, "userId">,
	{ cursor, limit }: CursorQuery
): Promise<MileageEntries> {
	const rows = await MileageEntryModel.find({
		userId,
		...cursorFilter(cursor),
	})
		.sort({ _id: -1 })
		.limit(limit + 1)
		.lean<EntryRow[]>();
	const page = cursorPage(rows, limit, (row) => ({
		id: row._id,
		v: row.createdAt,
	}));
	return {
		items: page.items.map((row) => ({
			balanceAfter: row.balanceAfter,
			createdAt: row.createdAt.toISOString(),
			day: row.day ?? null,
			delta: row.delta,
			id: String(row._id),
			itemId: row.itemId ?? null,
			kind: row.kind,
			years: row.years ?? null,
		})),
		nextCursor: page.nextCursor,
	};
}
