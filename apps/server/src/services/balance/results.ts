// How MvM runs went on each version of a weapon list (#1845): the runs, their
// middle time and the lost tries of every mission, side by side, so staff see
// what a rebalance did. Only what counts for the records is in it.
import type { BalanceListId } from "@hype/contracts/balance/lists";
import type {
	BalanceMissionResult,
	BalanceResults,
	BalanceVersionResult,
} from "@hype/contracts/balance/results";
import { NovusMissionCompletionModel, NovusWaveModel } from "@hype/db";

import { cached, STALE_MS } from "../stats/cache";
import { missionNamed, RANKED, type SavedAs } from "../stats/mission-records";
import { parseVersion } from "../stats/mission-versions";

const CACHE_MS = 60_000;
/** Mission and version pairs read. */
const MAX_PAIRS = 5000;

interface Pair extends SavedAs {
	extended: boolean;
	/** "x1000:2" */
	version: string;
}

/** The first row of a run or a try: every player has one that says the same. */
const FIRST = {
	extended: { $first: { $eq: ["$extendedUpgrades", true] } },
	map: { $first: "$map" },
	popfile: { $first: "$popfile" },
	versions: { $first: "$listVersions" },
} as const;

const PAIR = {
	extended: "$extended",
	map: "$map",
	popfile: "$popfile",
	version: "$versions",
} as const;

const readRuns = (ofList: RegExp) =>
	NovusMissionCompletionModel.aggregate<{ _id: Pair; seconds: number[] }>([
		{ $match: { ...RANKED, listVersions: ofList, map: { $gt: "" } } },
		{ $group: { _id: "$sessionId", ...FIRST, seconds: { $first: "$time" } } },
		{ $unwind: "$versions" },
		{ $match: { versions: ofList } },
		{ $group: { _id: PAIR, seconds: { $push: "$seconds" } } },
		{ $limit: MAX_PAIRS },
	]);

const readTries = (ofList: RegExp) =>
	NovusWaveModel.aggregate<{ _id: Pair; lost: number; tries: number }>([
		{ $match: { ...RANKED, listVersions: ofList, map: { $gt: "" } } },
		{
			$group: {
				// The players' rows of a try are saved with the same moment.
				_id: { at: "$playedAt", session: "$sessionId", wave: "$wave" },
				...FIRST,
				success: { $first: "$success" },
			},
		},
		{ $unwind: "$versions" },
		{ $match: { versions: ofList } },
		{
			$group: {
				_id: PAIR,
				lost: { $sum: { $cond: ["$success", 0, 1] } },
				tries: { $sum: 1 },
			},
		},
		{ $limit: MAX_PAIRS },
	]);

/** The one in the middle; of an even number, between the two there. */
export function middle(values: readonly number[]): number | null {
	const sorted = [...values].sort((a, b) => a - b);
	const upper = sorted[Math.floor(sorted.length / 2)];
	const lower = sorted[Math.ceil(sorted.length / 2) - 1];
	return upper === undefined || lower === undefined
		? null
		: (lower + upper) / 2;
}

interface Tally {
	lost: number;
	seconds: number[];
	tries: number;
}

interface Mission extends Omit<BalanceMissionResult, "versions"> {
	versions: Map<number, Tally>;
}

const resultOf = ([version, { lost, seconds, tries }]: [
	number,
	Tally,
]): BalanceVersionResult => ({
	lostTries: lost,
	runs: seconds.length,
	seconds: middle(seconds),
	tries,
	version,
});

const runsOf = ({ versions }: BalanceMissionResult): number =>
	versions.reduce((sum, { runs }) => sum + runs, 0);

async function readResults(list: BalanceListId): Promise<BalanceResults> {
	const ofList = new RegExp(`^${list}:`);
	const [runs, tries] = await Promise.all([
		readRuns(ofList),
		readTries(ofList),
	]);
	const rows = [
		...runs.map(({ _id, seconds }) => ({ _id, lost: 0, seconds, tries: 0 })),
		...tries.map((row) => ({ ...row, seconds: [] })),
	];
	const names = await Promise.all(rows.map(({ _id }) => missionNamed(_id)));
	const missions = new Map<string, Mission>();
	for (const [i, { _id, lost, seconds, tries: played }] of rows.entries()) {
		const named = names[i];
		const version = parseVersion(_id.version)?.version;
		if (!named || version === undefined) {
			continue;
		}
		const key = `${named.id}:${_id.extended}`;
		const mission: Mission = missions.get(key) ?? {
			...named,
			extended: _id.extended,
			map: _id.map.toLowerCase(),
			versions: new Map(),
		};
		missions.set(key, mission);
		// A mission saved under two names has two rows of a version.
		const tally = mission.versions.get(version);
		mission.versions.set(version, {
			lost: (tally?.lost ?? 0) + lost,
			seconds: [...(tally?.seconds ?? []), ...seconds],
			tries: (tally?.tries ?? 0) + played,
		});
	}
	const items = [...missions.values()].map((mission) => ({
		...mission,
		versions: [...mission.versions]
			.map(resultOf)
			.sort((a, b) => b.version - a.version),
	}));
	return {
		items: items.sort(
			(a, b) =>
				runsOf(b) - runsOf(a) ||
				a.name.localeCompare(b.name, "en") ||
				Number(a.extended) - Number(b.extended)
		),
	};
}

/** Every mission played on a version of the list. */
export const balanceResults = (list: BalanceListId): Promise<BalanceResults> =>
	cached(
		`balance-results:${list}`,
		CACHE_MS,
		() => readResults(list),
		STALE_MS
	);
