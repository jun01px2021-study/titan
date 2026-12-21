// Next map update (#427): staff set when the next map rotation update lands,
// and the Maps page counts down to it. Kept on the servers config singleton.
import type { MapNextUpdate, MapNextUpdateBody } from "@hype/contracts/maps";
import { MAP_UPDATE_MAX_AHEAD_DAYS } from "@hype/contracts/maps";
import { SERVERS_CONFIG_KEY, ServersConfigModel } from "@hype/db";

import { badRequest } from "../../lib/http";

const DAY_MS = 86_400_000;

/** The two fields of the servers config singleton the countdown reads. */
interface NextUpdateDoc {
	nextMapUpdateAt?: Date | null;
	nextMapUpdateNote?: string | null;
}

/** The public view: no date once it has passed. */
export function toNextUpdate(
	doc: NextUpdateDoc | null,
	now = new Date()
): MapNextUpdate {
	const at = doc?.nextMapUpdateAt ?? null;
	if (!at || at.getTime() <= now.getTime()) {
		return { at: null, note: "" };
	}
	return { at: at.toISOString(), note: doc?.nextMapUpdateNote ?? "" };
}

export async function getNextMapUpdate(
	now = new Date()
): Promise<MapNextUpdate> {
	const doc = await ServersConfigModel.findOne(
		{ key: SERVERS_CONFIG_KEY },
		{ nextMapUpdateAt: 1, nextMapUpdateNote: 1 }
	).lean<NextUpdateDoc>();
	return toNextUpdate(doc, now);
}

/** Staff write: a future date (at most MAP_UPDATE_MAX_AHEAD_DAYS ahead), or null to clear. */
export async function setNextMapUpdate(
	body: MapNextUpdateBody,
	now = new Date()
): Promise<MapNextUpdate> {
	const at = body.at ? new Date(body.at) : null;
	if (at) {
		if (at.getTime() <= now.getTime()) {
			throw badRequest("Pick a time in the future.");
		}
		if (at.getTime() - now.getTime() > MAP_UPDATE_MAX_AHEAD_DAYS * DAY_MS) {
			throw badRequest(`Pick a time within ${MAP_UPDATE_MAX_AHEAD_DAYS} days.`);
		}
	}
	const doc = await ServersConfigModel.findOneAndUpdate(
		{ key: SERVERS_CONFIG_KEY },
		{
			$set: {
				nextMapUpdateAt: at,
				nextMapUpdateNote: at ? body.note : "",
			},
		},
		{
			new: true,
			projection: { nextMapUpdateAt: 1, nextMapUpdateNote: 1 },
			upsert: true,
		}
	).lean<NextUpdateDoc>();
	return toNextUpdate(doc, now);
}
