// New missions that ship with the servers go on in the pool for all servers
// (titantf/titan#2082). That pool is a list of names, made once (./start), so a
// mission that came into the repository later was off on every map that had one
// on already, and nobody could vote for it.
//
// Each mission is added one time: the names seen so far are kept in
// `data_migrations`, so one that staff took out of the pool stays out.
import { createHash } from "node:crypto";
import {
	MISSION_POOL_ENTRIES_MAX,
	missionKey,
} from "@hype/contracts/staff-mission-pools";
import { MissionPoolModel, MissionPoolVersionModel, mongoose } from "@hype/db";
import { isDuplicateKeyError } from "@hype/db/lib/errors";
import { withTransaction } from "@hype/db/lib/tx";

import { logStaffAction } from "../../admin/logs";
import { missionNow } from "../map-pools/renames";
import {
	allMissionPools,
	type MissionPoolDoc,
	SHIPPED_MISSIONS,
} from "./lookup";
import { keepMissionPoolVersion } from "./shared";

export const SHIPPED_SEEN_ID = "mission-pools-shipped-2082";

export interface ShippedMissionsAdded {
	/** Missions that are on for all servers now. */
	missions: string[];
	revision: number;
}

interface Seen {
	_id: string;
	at: Date;
	hash: string;
	/** `missionKey` of every shipped mission at the last run. */
	names: string[];
}

const seenLists = () => mongoose.connection.collection<Seen>("data_migrations");

/** One mission, whatever the case and also by a name from before a rename. */
const keyNow = (name: string): string => missionKey(missionNow(name));

const SHIPPED_KEYS = SHIPPED_MISSIONS.map((mission) =>
	missionKey(mission.name)
);
const SHIPPED_HASH = createHash("sha256")
	.update(SHIPPED_KEYS.join("\n"))
	.digest("hex");

/** Before the first run: every mission that a saved version of the pool has. */
async function namesOfVersions(
	pool: MissionPoolDoc,
	session: mongoose.ClientSession
): Promise<string[]> {
	const versions = await MissionPoolVersionModel.find({ poolId: pool._id })
		.select("entries.mission")
		.session(session)
		.lean<{ entries: { mission: string }[] }[]>();
	return versions.flatMap(({ entries }) => entries.map((e) => e.mission));
}

async function addToPool(
	pool: MissionPoolDoc,
	seen: Seen | null,
	session: mongoose.ClientSession
): Promise<ShippedMissionsAdded | null> {
	const known = new Set(
		[
			...pool.entries.map((entry) => entry.mission),
			...(seen?.names ?? (await namesOfVersions(pool, session))),
		].map(keyNow)
	);
	const fresh = SHIPPED_MISSIONS.filter(
		(mission) => !known.has(missionKey(mission.name))
	);
	if (fresh.length === 0) {
		return null;
	}
	const next: MissionPoolDoc = {
		...pool,
		entries: [
			...pool.entries,
			...fresh.map(({ map, name }) => ({
				map,
				mission: name,
				on: true,
				weight: 1,
			})),
		],
		revision: pool.revision + 1,
	};
	if (next.entries.length > MISSION_POOL_ENTRIES_MAX) {
		throw new Error(
			`${fresh.length} new missions do not fit in mission pool ${pool.name}`
		);
	}
	await MissionPoolModel.updateOne(
		{ _id: pool._id },
		{ $set: { entries: next.entries, revision: next.revision } },
		{ session }
	);
	const change = `added new missions that ship with the servers: ${fresh.length}`;
	await keepMissionPoolVersion(next, change, session);
	await logStaffAction(
		{ id: null, name: "Titan", steamId: null },
		`edited mission pool ${pool.name} (${String(pool._id)}), r${next.revision} at the next map change: ${change}`,
		{ session }
	);
	return {
		missions: fresh.map((mission) => mission.name),
		revision: next.revision,
	};
}

async function run(
	now: Date,
	session: mongoose.ClientSession
): Promise<ShippedMissionsAdded | null> {
	const seen = await seenLists().findOne({ _id: SHIPPED_SEEN_ID }, { session });
	if (seen?.hash === SHIPPED_HASH) {
		return null;
	}
	// Without a pool for all, every shipped mission plays, and a new one starts
	// with all of them.
	const pool = (await allMissionPools(session)).find((p) => p.forAll);
	const result = pool ? await addToPool(pool, seen, session) : null;
	await seenLists().updateOne(
		{ _id: SHIPPED_SEEN_ID },
		{ $set: { at: now, hash: SHIPPED_HASH, names: SHIPPED_KEYS } },
		{ session, upsert: true }
	);
	return result;
}

/** Puts new shipped missions in the pool for all; null when there are none. */
export async function addShippedMissions(
	now = new Date()
): Promise<ShippedMissionsAdded | null> {
	try {
		return await withTransaction((session) => run(now, session));
	} catch (error) {
		// Another replica did it first.
		if (isDuplicateKeyError(error)) {
			return null;
		}
		throw error;
	}
}
