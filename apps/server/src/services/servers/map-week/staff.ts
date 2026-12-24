// The staff side of the map of the week (titantf/titan#377): the map of a week,
// the list the other weeks go through, and the switch for the map pools. The
// pools themselves follow with the next run of the job (./run).
import { heldMap, heldMapMessage } from "@hype/contracts/held-maps";
import { isPoolMap, POOL_MAP_HINT } from "@hype/contracts/staff-map-pools";
import {
	MAP_WEEKS_AHEAD,
	mapWeeksToPick,
	type StaffMapWeek,
} from "@hype/contracts/staff-map-week";
import { utcWeek } from "@hype/contracts/utc-day";
import {
	MAP_WEEK_SETTINGS_KEY,
	MapWeekModel,
	type MapWeekRow,
	MapWeekSettingsModel,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { badRequest } from "../../../lib/errors";
import { allMapSummaries } from "../../maps/list";
import type { LogSave } from "../map-pools";
import { mapWeekSettings, pickByItself } from "./pick";

/** Names written out in a staff log row or a message. */
const NAMES_SHOWN = 10;

const named = (maps: readonly string[]): string => {
	const more = maps.length - NAMES_SHOWN;
	const shown = maps.slice(0, NAMES_SHOWN).join(", ");
	return more > 0 ? `${shown} and ${more} more` : shown;
};

export async function staffMapWeek(now = new Date()): Promise<StaffMapWeek> {
	const week = utcWeek(now);
	const [{ list, live }, rows] = await Promise.all([
		mapWeekSettings(),
		MapWeekModel.find({
			$or: [{ _id: { $gte: week } }, { "pools.state": "added" }],
		})
			.sort({ _id: 1 })
			.lean<MapWeekRow[]>(),
	]);
	return {
		choices: rows
			.filter((row) => row._id >= week)
			.map(({ _id, by, map }) => ({ by, map, week: _id })),
		list,
		live,
		pools: rows.flatMap((row) =>
			row.pools
				.filter(({ state }) =>
					// Why a pool was left out means nothing while the switch is off.
					row._id === week ? live || state !== "skipped" : state === "added"
				)
				.map(({ at, map, message, name, poolId, state }) => ({
					at: at.toISOString(),
					map,
					message,
					name,
					poolId: String(poolId),
					state,
				}))
		),
		week,
	};
}

/** The names as the map library writes them, or 400 in words for staff. */
async function libraryNames(
	maps: readonly string[],
	now: Date
): Promise<string[]> {
	const cards = await allMapSummaries(now);
	const nameOf = new Map(
		cards.map((card) => [card.name.toLowerCase(), card.name])
	);
	const unknown = maps.filter((map) => !nameOf.has(map.toLowerCase()));
	if (unknown.length > 0) {
		throw badRequest(
			`Not in the map library: ${named(unknown)}. Add it under Servers > Maps first.`
		);
	}
	const names = new Set(
		maps.map((map) => nameOf.get(map.toLowerCase()) ?? map)
	);
	for (const name of names) {
		const held = heldMap(name);
		if (held) {
			throw badRequest(heldMapMessage(held));
		}
		if (!isPoolMap(name)) {
			throw badRequest(`${name} cannot go in a map pool. ${POOL_MAP_HINT}`);
		}
	}
	return [...names];
}

/** What a week gets: staff's map, or the one it picks by itself. */
async function choiceFor(week: string, map: string | null, now: Date) {
	if (map !== null) {
		const [name] = await libraryNames([map], now);
		return { by: "staff" as const, map: name ?? map };
	}
	if (week !== utcWeek(now)) {
		// It picks when it starts.
		return null;
	}
	const next = await pickByItself(week, now);
	if (!next) {
		throw badRequest(
			"No map fits by itself right now. Add maps to the list first, or pick another map."
		);
	}
	return { by: "list" as const, map: next };
}

/** Staff pick the map of a week; `map: null` leaves the week to the list. */
export async function setWeekMap(
	{ map, week }: { map: string | null; week: string },
	log: LogSave,
	now = new Date()
): Promise<StaffMapWeek> {
	if (!mapWeeksToPick(now).includes(week)) {
		throw badRequest(`Pick this week or one of the next ${MAP_WEEKS_AHEAD}.`);
	}
	const choice = await choiceFor(week, map, now);
	await withTransaction(async (session) => {
		const before = await MapWeekModel.findById(week)
			.session(session)
			.lean<MapWeekRow>();
		const same = choice
			? before?.by === choice.by && (map === null || before.map === choice.map)
			: !before;
		if (same) {
			return;
		}
		if (choice) {
			const other = before?.map !== choice.map;
			await MapWeekModel.updateOne(
				{ _id: week },
				{
					// Another map: what servers said about the old one is worth nothing.
					$set: other ? { ...choice, checks: [] } : choice,
					$setOnInsert: other ? { pools: [] } : { checks: [], pools: [] },
				},
				{ session, upsert: true }
			);
		} else {
			await MapWeekModel.deleteOne({ _id: week }, { session });
		}
		const was = before ? ` (was ${before.map})` : "";
		await log(
			map === null
				? `left the map of the week of ${week} to the list${was}`
				: `set the map of the week of ${week} to ${choice?.map ?? map}${was}`,
			session
		);
	});
	return staffMapWeek(now);
}

async function saveSettings(
	set: { list: string[] } | { live: boolean },
	text: string,
	log: LogSave
) {
	await withTransaction(async (session) => {
		await MapWeekSettingsModel.updateOne(
			{ key: MAP_WEEK_SETTINGS_KEY },
			{ $set: set },
			{ session, upsert: true }
		);
		await log(text, session);
	});
}

/** The maps the weeks go through; the running week keeps its map. */
export async function setWeekList(
	maps: readonly string[],
	log: LogSave,
	now = new Date()
): Promise<StaffMapWeek> {
	const list = await libraryNames(maps, now);
	const before = await mapWeekSettings();
	if (before.list.join("\n") !== list.join("\n")) {
		await saveSettings(
			{ list },
			list.length > 0
				? `saved the list for the map of the week with ${list.length} map(s): ${named(list)}`
				: "emptied the list for the map of the week",
			log
		);
	}
	return staffMapWeek(now);
}

/** Whether the map pools get the map of the week. */
export async function setWeekLive(
	live: boolean,
	log: LogSave,
	now = new Date()
): Promise<StaffMapWeek> {
	if ((await mapWeekSettings()).live !== live) {
		await saveSettings(
			{ live },
			live
				? "switched on: map pools get the map of the week"
				: "switched off: map pools no longer get the map of the week",
			log
		);
	}
	return staffMapWeek(now);
}
