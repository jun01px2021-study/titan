// When each map first came to our servers, by lower-case BSP name: the
// earliest of the dates we have. Staff add maps to the library or straight to
// a map pool, a map played before has its first recorded day, and a map a
// server reported has its record.
import { MAP_NAME_RE } from "@hype/contracts/maps-limits";
import { bareMap } from "@hype/contracts/server-rotation";
import { MapEntryModel, MapPoolVersionModel } from "@hype/db";
import type { Types } from "mongoose";

import { workshopMapName } from "../servers/map-pools/workshop-names";
import type { CatalogMap } from "./catalog";
import { dayAt, mapKey } from "./keys";
import type { OldPlay } from "./play-totals";

/** ISO dates, so the earlier one is the smaller text. */
export type Arrivals = ReadonlyMap<string, string>;

/** A map in the kept versions of one pool. */
interface PoolArrival {
	_id: { map: string; pool: Types.ObjectId };
	at: Date;
	revision: number;
}

/** The first kept version of each pool that plays each map. */
const poolArrivals = () =>
	MapPoolVersionModel.aggregate<PoolArrival>([
		{
			$project: {
				createdAt: 1,
				maps: {
					$filter: {
						cond: { $ne: ["$$m.off", true] },
						input: "$maps",
						as: "m",
					},
				},
				poolId: 1,
				revision: 1,
			},
		},
		{ $unwind: "$maps" },
		{
			$group: {
				_id: { map: "$maps.map", pool: "$poolId" },
				at: { $min: "$createdAt" },
				revision: { $min: "$revision" },
			},
		},
	]);

/** The earliest known date of every map; a map without one is absent. */
export async function loadArrivals(
	library: readonly Pick<CatalogMap, "addedAt" | "name">[],
	old: OldPlay
): Promise<Arrivals> {
	const [pools, records] = await Promise.all([
		poolArrivals(),
		MapEntryModel.find({}, { addedAt: 1, createdAt: 1, name: 1 }).lean<
			{
				_id: Types.ObjectId;
				addedAt?: Date | null;
				createdAt?: Date | null;
				name: string;
			}[]
		>(),
	]);
	const first = new Map<string, string>();
	const add = (name: string, at: Date) => {
		const key = mapKey(name);
		const iso = at.toISOString();
		const known = first.get(key);
		if (!known || iso < known) {
			first.set(key, iso);
		}
	};
	for (const { addedAt, name } of library) {
		if (addedAt) {
			add(name, addedAt);
		}
	}
	for (const { _id, addedAt, createdAt, name } of records) {
		add(name, addedAt ?? createdAt ?? _id.getTimestamp());
	}
	for (const [name, { from }] of old) {
		add(name, dayAt(from));
	}
	const oldest = new Map<string, number>();
	for (const { _id, revision } of pools) {
		const pool = String(_id.pool);
		oldest.set(pool, Math.min(oldest.get(pool) ?? revision, revision));
	}
	for (const { _id, at, revision } of pools) {
		const name = bareMap(workshopMapName(_id.map.trim()));
		if (MAP_NAME_RE.test(name)) {
			// In the oldest version kept: as old as the pool, as far as we know.
			const kept = revision > (oldest.get(String(_id.pool)) ?? 0);
			add(name, kept ? at : _id.pool.getTimestamp());
		}
	}
	return first;
}
