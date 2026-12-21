// Player jobs on the contract board of the contracts hub. A job is listed
// only while the accept can hold it (live, not ended); a job the viewer may
// not take is listed locked with the accept's own words (./take-rules.ts).
// Loaded in a few queries for the whole board, not per card.
import { ContractRunModel, type mongoose, PlayerContractModel } from "@hype/db";

import { recentPayouts } from "./game";
import { completerReasons, standingOf } from "./gates";
import {
	jobIsOpen,
	NO_PROFILE,
	type TakeFacts,
	takeBlockOf,
} from "./take-rules";

type Id = mongoose.Types.ObjectId;

interface JobRow {
	authorId: Id;
	authorSteamId: string;
	contractId: Id;
	endsAt?: Date | null;
	status?: string | null;
}

interface Viewer {
	gates: readonly string[];
	paidBy: ReadonlyMap<string, number>;
	player: { steamId: string; userId: Id };
	taken: ReadonlySet<string>;
}

async function viewerOf(
	jobs: readonly JobRow[],
	userId: Id,
	now: Date
): Promise<Viewer> {
	const authors = new Map(jobs.map((j) => [String(j.authorId), j.authorId]));
	const keys = [...authors.keys()];
	const paying = [...authors.values()].map((authorId) =>
		recentPayouts(authorId, userId, now)
	);
	const [standing, taken, paid] = await Promise.all([
		standingOf(userId, now),
		ContractRunModel.distinct("contractId", {
			contractId: { $in: jobs.map((j) => j.contractId) },
			userId,
		}),
		Promise.all(paying),
	]);
	return {
		gates: standing ? completerReasons(standing) : [NO_PROFILE],
		paidBy: new Map(keys.map((key, i) => [key, paid[i] ?? 0])),
		player: { steamId: standing?.steamId ?? "", userId },
		taken: new Set(taken.map(String)),
	};
}

/** Why the viewer may not take the job, in the accept's words (null: may). */
function lockFor(job: JobRow, viewer: Viewer | null): string | null {
	if (!viewer) {
		return null;
	}
	const facts: TakeFacts = {
		gates: viewer.gates,
		paid: viewer.paidBy.get(String(job.authorId)) ?? 0,
		taken: viewer.taken.has(String(job.contractId)),
	};
	return takeBlockOf(job, viewer.player, facts).reasons[0] ?? null;
}

/**
 * The player jobs among `contractIds` the board may list, by contract id,
 * each with why `viewerId` may not take it (null: they may, or a visitor). A
 * job that left `live` or ended is missing: nobody can take it.
 */
export async function boardJobLocks(
	contractIds: readonly Id[],
	viewerId: Id | null,
	now: Date
): Promise<Map<string, string | null>> {
	const locks = new Map<string, string | null>();
	if (contractIds.length === 0) {
		return locks;
	}
	const rows = await PlayerContractModel.find(
		{ contractId: { $in: [...contractIds] } },
		{ authorId: 1, authorSteamId: 1, contractId: 1, endsAt: 1, status: 1 }
	).lean<JobRow[]>();
	const jobs = rows.filter((j) => jobIsOpen(j, now));
	const viewer =
		viewerId && jobs.length > 0 ? await viewerOf(jobs, viewerId, now) : null;
	for (const job of jobs) {
		locks.set(String(job.contractId), lockFor(job, viewer));
	}
	return locks;
}
