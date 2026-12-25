// One-off (#879): Titan+ payments imported from the old site have no months
// (Donation.months 0), so the loyalty crest counted none of them. This gives
// each such row its months. Run by
// `bun run --cwd apps/server plus:backfill-loyalty [--write]`.
//
// - Rows with a feed post: the old site's edit.php wrote a `plus_donation`
//   post ("amount,months") with every payment, so a post of the same player
//   within 5 minutes holds the exact months (first-time bonus included).
// - Rows without one (undated rows from before 2019, and the 2019 rows from
//   before the posts began): an estimate from the amount at S$3.30 a month,
//   the lowest monthly price the posts show. Ten months or more were the
//   yearly deal (pay 10, get 12). Every payment is at least 1 month.
//
// Only imported rows still at 0 months are written, so a second run changes
// nothing. The report holds counts only, plus a few internal user ids.
import { plusTierFor } from "@hype/contracts/plus-tiers";
import {
	DonationModel,
	type mongoose,
	PLUS_MONTH_MS,
	PostModel,
	ProfileModel,
} from "@hype/db";

import {
	LEGACY_UNDATED_BEFORE,
	type LoyaltyRecords,
	loadLoyaltyRecords,
	loyaltyMonths,
} from "./plus-loyalty";

type ObjectId = mongoose.Types.ObjectId;

/** Lowest monthly price in the old site's posts, in SGD cents. */
export const LEGACY_MONTH_SGD_CENTS = 330;
/** A post this close to a payment (same player) is that payment's post. */
export const POST_MATCH_MS = 5 * 60_000;

export const tierOf = (months: number): string =>
	plusTierFor(months)?.id ?? "none";

/** Months of an old-site payment with no post. */
export function estimateLegacyMonths(amountCents: number): number {
	const months = Math.max(0, amountCents) / LEGACY_MONTH_SGD_CENTS;
	return months >= 10
		? Math.round(months * 1.2)
		: Math.max(1, Math.round(months));
}

/** Imported Donation rows still at 0 months. */
const LEGACY_WITHOUT_MONTHS = {
	grantedById: { $exists: false },
	legacyId: { $exists: true },
	months: { $not: { $gt: 0 } },
	paymentOrderId: { $exists: false },
};

interface Row {
	_id: ObjectId;
	amountCents: number;
	date: Date | null;
	userId: ObjectId;
}

interface Post {
	_id: ObjectId;
	authorId: ObjectId;
	createdAt: Date;
	payload?: { amountSgd?: number; months?: number } | null;
}

export interface MonthsPlan {
	date: Date | null;
	months: number;
	rowId: ObjectId;
	source: "estimate" | "post";
	userId: ObjectId;
}

const postMonths = (p: Post): number => {
	const m = Number(p.payload?.months);
	return Number.isInteger(m) && m > 0 ? m : 0;
};

/** The post of one payment: same player, within POST_MATCH_MS. */
function pickPost(row: Row, posts: Post[], used: Set<string>): Post | null {
	if (!row.date) {
		return null;
	}
	const at = row.date.getTime();
	const near = posts.filter(
		(p) =>
			!used.has(String(p._id)) &&
			String(p.authorId) === String(row.userId) &&
			postMonths(p) > 0 &&
			Math.abs(p.createdAt.getTime() - at) <= POST_MATCH_MS
	);
	const score = (p: Post) => {
		const off = Math.abs(p.createdAt.getTime() - at);
		const amount = Math.round(Number(p.payload?.amountSgd) * 100);
		// A post of the same amount wins over a closer one.
		return amount === row.amountCents ? off : off + 2 * POST_MATCH_MS;
	};
	near.sort((a, b) => score(a) - score(b));
	return near[0] ?? null;
}

/** Months for each imported row still at 0 (pure). */
export function planMonths(rows: Row[], posts: Post[]): MonthsPlan[] {
	const used = new Set<string>();
	const byDate = [...rows].sort(
		(a, b) => (a.date?.getTime() ?? 0) - (b.date?.getTime() ?? 0)
	);
	return byDate.map((row) => {
		const post = pickPost(row, posts, used);
		if (post) {
			used.add(String(post._id));
		}
		return {
			date: row.date,
			months: post ? postMonths(post) : estimateLegacyMonths(row.amountCents),
			rowId: row._id,
			source: post ? "post" : "estimate",
			userId: row.userId,
		};
	});
}

/** The records once the planned months are on the rows. */
export function withPlan(
	records: LoyaltyRecords,
	plans: MonthsPlan[]
): LoyaltyRecords {
	let { firstAt, grantedMs } = records;
	for (const p of plans) {
		grantedMs += p.months * PLUS_MONTH_MS;
		const at = (p.date ?? LEGACY_UNDATED_BEFORE).getTime();
		firstAt = firstAt === null ? at : Math.min(firstAt, at);
	}
	return { ...records, firstAt, grantedMs };
}

export interface LoyaltyBackfillReport {
	/** How the estimate compares with the posts, on the rows a post settles. */
	estimateCheck: { exact: number; higher: number; lower: number };
	estimated: number;
	fromPost: number;
	/** Members whose crest months change once the rows have months. */
	membersChanged: number;
	membersChecked: number;
	monthsAdded: number;
	rows: number;
	/** A few members whose months change, by internal user id. */
	samples: { after: number; before: number; userId: string }[];
	tiers: { after: Record<string, number>; before: Record<string, number> };
	/** Rows written (0 on a dry run). */
	updated: number;
}

const count = (into: Record<string, number>, key: string) => {
	into[key] = (into[key] ?? 0) + 1;
};

/** Where the months come from, and how the estimate fares against posts. */
function countPlans(
	rows: Row[],
	plans: MonthsPlan[],
	report: LoyaltyBackfillReport
) {
	const amountOf = new Map(rows.map((r) => [String(r._id), r.amountCents]));
	for (const p of plans) {
		report.monthsAdded += p.months;
		if (p.source === "estimate") {
			report.estimated += 1;
			continue;
		}
		report.fromPost += 1;
		const guess = estimateLegacyMonths(amountOf.get(String(p.rowId)) ?? 0);
		if (guess === p.months) {
			report.estimateCheck.exact += 1;
		} else {
			report.estimateCheck[guess > p.months ? "higher" : "lower"] += 1;
		}
	}
}

/** Crest months now and once the rows have months, for each member. */
async function compareMembers(
	plans: MonthsPlan[],
	now: Date,
	report: LoyaltyBackfillReport
) {
	const byUser = new Map<string, MonthsPlan[]>();
	for (const p of plans) {
		const key = String(p.userId);
		byUser.set(key, [...(byUser.get(key) ?? []), p]);
	}
	const members = await ProfileModel.find(
		{
			$or: [
				{ plusUntil: { $ne: null } },
				{ userId: { $in: plans.map((p) => p.userId) } },
			],
		},
		{ plusUntil: 1, userId: 1 }
	).lean<{ plusUntil?: Date | null; userId: ObjectId }[]>();
	for (const m of members) {
		// biome-ignore lint/performance/noAwaitInLoops: one member at a time keeps the load small
		const records = await loadLoyaltyRecords(
			m.userId,
			m.plusUntil ?? null,
			now
		);
		const before = loyaltyMonths(records, now.getTime());
		const after = loyaltyMonths(
			withPlan(records, byUser.get(String(m.userId)) ?? []),
			now.getTime()
		);
		report.membersChecked += 1;
		count(report.tiers.before, tierOf(before));
		count(report.tiers.after, tierOf(after));
		if (after !== before) {
			report.membersChanged += 1;
			if (report.samples.length < 5) {
				report.samples.push({ after, before, userId: String(m.userId) });
			}
		}
	}
}

/**
 * Plans the months, reports what changes for every member with any Titan+
 * history, and writes the months with `write`. "Before" is the crest the
 * site shows while the rows are still at 0.
 */
export async function backfillLoyaltyMonths({
	now = new Date(),
	write = false,
}: {
	now?: Date;
	write?: boolean;
} = {}): Promise<LoyaltyBackfillReport> {
	const rows = await DonationModel.find(LEGACY_WITHOUT_MONTHS, {
		amountCents: 1,
		date: 1,
		userId: 1,
	}).lean<Row[]>();
	const posts = await PostModel.find(
		{
			authorId: { $in: [...new Set(rows.map((r) => r.userId))] },
			kind: "plus_donation",
			legacyId: { $exists: true },
		},
		{ authorId: 1, createdAt: 1, payload: 1 }
	).lean<Post[]>();
	const plans = planMonths(rows, posts);
	const report: LoyaltyBackfillReport = {
		estimateCheck: { exact: 0, higher: 0, lower: 0 },
		estimated: 0,
		fromPost: 0,
		membersChanged: 0,
		membersChecked: 0,
		monthsAdded: 0,
		rows: rows.length,
		samples: [],
		tiers: { after: {}, before: {} },
		updated: 0,
	};
	countPlans(rows, plans, report);
	await compareMembers(plans, now, report);

	if (write && plans.length) {
		const res = await DonationModel.bulkWrite(
			plans.map((p) => ({
				updateOne: {
					filter: { _id: p.rowId, ...LEGACY_WITHOUT_MONTHS },
					update: { $set: { months: p.months } },
				},
			}))
		);
		report.updated = res.modifiedCount;
	}
	return report;
}
