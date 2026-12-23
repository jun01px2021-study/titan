// Reads of player hire (#1758): the board, my side of it, the staff list and
// what the game server shows.
import type {
	HireAdminJobs,
	HireAdminQuery,
	HireBoard,
	HireMine,
} from "@hype/contracts/hire";
import { HireJobModel, HireOfferModel, ProfileModel } from "@hype/db";
import { cursorFilter, cursorPage } from "@hype/db/lib/pagination";

import { blockedEitherWay } from "../social/block-checks";
import { hireReasons } from "./gates";
import { playersOnIdle } from "./place";
import { hireFeePercent } from "./settings";
import type { Id, JobRow, OfferRow } from "./types";
import { jobViews, offerViews } from "./view";

const DAY_MS = 86_400_000;
/** Offers of players who are away stay on the site this long. */
const AWAY_DAYS = 7;
const BOARD_MAX = 100;
const HISTORY = 10;
const ADMIN_PAGE = 30;

const busyIds = () =>
	HireJobModel.distinct("busyIds", { open: true }) as Promise<Id[]>;

/** Open offers: players on the Idle server first, then the newest. */
async function openOffers(now: Date, awayToo: boolean): Promise<OfferRow[]> {
	const [here, busy] = await Promise.all([playersOnIdle(), busyIds()]);
	const free = { active: true, userId: { $nin: busy } };
	const online = await HireOfferModel.find({
		...free,
		steamId: { $in: [...here.keys()] },
	})
		.sort({ updatedAt: -1 })
		.limit(BOARD_MAX)
		.lean<OfferRow[]>();
	if (!awayToo) {
		return online;
	}
	const away = await HireOfferModel.find({
		...free,
		steamId: { $nin: [...here.keys()] },
		updatedAt: { $gte: new Date(now.getTime() - AWAY_DAYS * DAY_MS) },
	})
		.sort({ updatedAt: -1 })
		.limit(BOARD_MAX / 2)
		.lean<OfferRow[]>();
	return [...online, ...away];
}

/** GET /api/hire: without offers of players the viewer blocked, or who blocked them. */
export async function hireBoard(
	viewerId: string | null,
	now = new Date()
): Promise<HireBoard> {
	const [feePercent, offers] = await Promise.all([
		hireFeePercent(),
		openOffers(now, true),
	]);
	const hidden = await blockedEitherWay(
		viewerId,
		offers.map((o) => o.userId)
	);
	return {
		feePercent,
		offers: await offerViews(
			offers.filter((o) => !hidden.has(String(o.userId)))
		),
	};
}

/** GET /api/hire/mine */
export async function myHire(
	userId: string,
	now = new Date()
): Promise<HireMine> {
	const mine = { $or: [{ hirerId: userId }, { targetId: userId }] };
	const [profile, reasons, offers, asks, open, history] = await Promise.all([
		ProfileModel.findOne({ userId }, { gems: 1 }).lean<{ gems?: number }>(),
		hireReasons(userId, now),
		HireOfferModel.find({ active: true, userId }).limit(1).lean<OfferRow[]>(),
		HireJobModel.find({ ...mine, answerBy: { $gt: now }, status: "asked" })
			.sort({ createdAt: -1 })
			.limit(20)
			.lean<JobRow[]>(),
		HireJobModel.find({ busyIds: userId, open: true })
			.limit(1)
			.lean<JobRow[]>(),
		HireJobModel.find({ ...mine, status: "done" })
			.sort({ createdAt: -1 })
			.limit(HISTORY)
			.lean<JobRow[]>(),
	]);
	const [offerList, askList, openList, historyList] = await Promise.all([
		offerViews(offers),
		jobViews(asks),
		jobViews(open),
		jobViews(history),
	]);
	return {
		asks: askList,
		gems: profile?.gems ?? 0,
		history: historyList,
		job: openList[0] ?? null,
		offer: offerList[0] ?? null,
		reasons,
	};
}

/** GET /api/hire/admin/jobs */
export async function hireAdminJobs(
	query: HireAdminQuery
): Promise<HireAdminJobs> {
	const rows = await HireJobModel.find({
		$and: [
			query.tab === "open"
				? { status: { $in: ["asked", "waiting", "running"] } }
				: { status: { $in: ["done", "declined", "expired"] } },
			cursorFilter(query.cursor, "createdAt", -1),
		],
	})
		.sort({ createdAt: -1, _id: -1 })
		.limit(ADMIN_PAGE + 1)
		.lean<JobRow[]>();
	const page = cursorPage(rows, ADMIN_PAGE, (row) => ({
		id: row._id,
		v: row.createdAt,
	}));
	return { items: await jobViews(page.items), nextCursor: page.nextCursor };
}

/** Offers, questions and open jobs of one game server. */
export async function hireOnServer(serverId: Id, now = new Date()) {
	const [feePercent, offers, jobs] = await Promise.all([
		hireFeePercent(),
		openOffers(now, false),
		HireJobModel.find({
			$or: [{ open: true }, { answerBy: { $gt: now }, status: "asked" }],
			serverId,
		})
			.sort({ createdAt: 1 })
			.limit(200)
			.lean<JobRow[]>(),
	]);
	const [offerList, jobList] = await Promise.all([
		offerViews(offers),
		jobViews(jobs),
	]);
	return { feePercent, jobs: jobList, offers: offerList };
}
