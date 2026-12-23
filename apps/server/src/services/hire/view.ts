// Rows -> what the site and the staff console show.
import {
	HIRE_LIMITS,
	type HireJobView,
	type HireOfferView,
	type HirePlayer,
	hireSplit,
	hireTotal,
} from "@hype/contracts/hire";

import { loadProfileCards } from "../core/user-cards";
import { readReputations } from "../market/trade-reputation";
import { playersOnIdle } from "./place";
import type { JobRow, OfferRow } from "./types";

type Players = (steamId: string) => HirePlayer;

async function playersOf(steamIds: Iterable<string>): Promise<Players> {
	const cards = await loadProfileCards([...new Set(steamIds)], {
		by: "steamId",
	});
	return (steamId) => {
		const card = cards.get(steamId);
		return {
			avatar: card?.avatar ?? "",
			name: card?.name || "Player",
			steamId,
		};
	};
}

const iso = (at: Date | null | undefined) => at?.toISOString() ?? null;

function jobView(job: JobRow, playerFor: Players): HireJobView {
	const soFar = job.open
		? hireSplit(job)
		: { feeGems: job.feeGems, paidGems: job.paidGems };
	return {
		answerBy: job.answerBy.toISOString(),
		askerSteamId: job.askerId.equals(job.hirerId)
			? job.hirerSteamId
			: job.targetSteamId,
		createdAt: job.createdAt.toISOString(),
		endedAt: iso(job.endedAt),
		endedWhy: job.endedWhy ?? null,
		feeGems: soFar.feeGems,
		feePercent: job.feePercent,
		heldGems: job.heldGems,
		hirer: playerFor(job.hirerSteamId),
		id: String(job._id),
		minutes: job.minutes,
		paidGems: soFar.paidGems,
		pricePerMinute: job.pricePerMinute,
		refundedGems: job.refundedGems,
		status: job.status,
		target: playerFor(job.targetSteamId),
		totalGems: hireTotal(job.minutes, job.pricePerMinute),
		waitUntil: iso(job.waitUntil),
		waitWhy: job.waitWhy ?? null,
		workedSeconds: job.workedSeconds,
	};
}

export async function jobViews(
	jobs: readonly JobRow[]
): Promise<HireJobView[]> {
	if (jobs.length === 0) {
		return [];
	}
	const playerFor = await playersOf(
		jobs.flatMap((j) => [j.hirerSteamId, j.targetSteamId])
	);
	return jobs.map((job) => jobView(job, playerFor));
}

export async function oneJobView(job: JobRow): Promise<HireJobView> {
	const [view] = await jobViews([job]);
	return view as HireJobView;
}

export async function offerViews(
	offers: readonly OfferRow[]
): Promise<HireOfferView[]> {
	if (offers.length === 0) {
		return [];
	}
	const steamIds = offers.map((o) => o.steamId);
	const [playerFor, here, { players }] = await Promise.all([
		playersOf(steamIds),
		playersOnIdle(steamIds),
		readReputations(steamIds),
	]);
	return offers.map((o) => ({
		id: String(o._id),
		kind: o.kind,
		maxMinutes: o.maxMinutes,
		minMinutes: o.minMinutes,
		note: o.note.slice(0, HIRE_LIMITS.noteMax),
		online: here.has(o.steamId),
		player: playerFor(o.steamId),
		pricePerMinute: o.pricePerMinute,
		reputation: players[o.steamId]?.score ?? 0,
	}));
}
