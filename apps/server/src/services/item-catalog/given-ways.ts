// Items handed out rather than sold, dropped or won (#1622): the Titanium
// copies staff give, the Red Packet of the Lunar New Year, and old awards
// whose own text names the event. No database: the definitions tell it all.
import type { CatalogWay } from "@hype/contracts/item-catalog-schemas";
import { STAFF_QUALITIES } from "@hype/contracts/items";
import {
	LUNAR_NEW_YEAR_YEARS,
	lunarNewYearEnd,
	lunarNewYearNow,
	RED_PACKET_LEGACY_ID,
	RED_PACKET_PLAY_SECONDS,
} from "@hype/contracts/lunar-new-year";

import { isUsableItem } from "../inventory/collectables";
import type { CatalogDoc } from "./view";
import { addWay, makeWay, newWayTable, type WayTable } from "./ways";

const HOUR_S = 3600;

const isStaffQuality = (doc: CatalogDoc): boolean =>
	(STAFF_QUALITIES as readonly string[]).includes(doc.quality ?? "");

/** The items a staff copy can be made of, and the copies made already. */
interface Bases {
	byId: ReadonlyMap<string, CatalogDoc>;
	byName: ReadonlyMap<string, CatalogDoc[]>;
	/** Bases that have their own staff copy (`parentId`). */
	linked: ReadonlySet<string>;
}

function basesOf(docs: readonly CatalogDoc[]): Bases {
	const byId = new Map<string, CatalogDoc>();
	const byName = new Map<string, CatalogDoc[]>();
	const linked = new Set<string>();
	for (const doc of docs) {
		if (isStaffQuality(doc)) {
			if (doc.parentId) {
				linked.add(String(doc.parentId));
			}
		} else if (!doc.parentId) {
			byId.set(String(doc._id), doc);
			byName.set(doc.name, [...(byName.get(doc.name) ?? []), doc]);
		}
	}
	return { byId, byName, linked };
}

/**
 * A Titanium copy, by the rules of the staff grant that makes them
 * (../inventory/titanium): a copy of an item that is kept or worn, linked to
 * it or, made before the link existed, with its name. A copy of an item that
 * is used up came from staff too, but no new one is made. Without the item it
 * was made of nothing tells where it came from.
 */
function staffWay(doc: CatalogDoc, bases: Bases): CatalogWay | null {
	const linkedBase = bases.byId.get(String(doc.parentId));
	const made = doc.parentId
		? [linkedBase].filter((base) => base !== undefined)
		: (bases.byName.get(doc.name) ?? []);
	if (made.length === 0) {
		return null;
	}
	const open = made.some(
		(base) =>
			!(base.retiredAt || isUsableItem(base)) &&
			// The grant gives the linked copy, never a second one of that name.
			(Boolean(doc.parentId) || !bases.linked.has(String(base._id)))
	);
	if (open && !doc.retiredAt) {
		return makeWay("staff", "Given by staff", {
			detail: "For events and giveaways",
			href: "/docs/economy#item-rarities",
		});
	}
	// A few old ones were sold: the Shop's line tells that (./item-ways).
	return (doc.sold ?? 0) > 0
		? null
		: makeWay("staff", "Was given by staff", { state: "past" });
}

/** The Red Packet: one a year for each player, in the festival. */
function addRedPacket(table: WayTable, doc: CatalogDoc, now: Date) {
	const time = now.getTime();
	if (lunarNewYearNow(time) && !doc.retiredAt) {
		addWay(
			table,
			doc._id,
			makeWay("event", "Lunar New Year", {
				detail: `One a year, after ${RED_PACKET_PLAY_SECONDS / HOUR_S} hours of play`,
				href: "/",
			})
		);
		return;
	}
	const last = LUNAR_NEW_YEAR_YEARS.filter((year) => {
		const end = lunarNewYearEnd(year);
		return end !== null && end <= time;
	}).at(-1);
	if (last !== undefined) {
		addWay(
			table,
			doc._id,
			makeWay("event", `Was given at the Lunar New Year ${last}`, {
				state: "past",
			})
		);
	} else if (!doc.retiredAt) {
		table.planned.add(String(doc._id));
	}
}

/** "Awarded to players who has beat the Summer Wars 2017 event." */
const AWARDED_IN = /^Awarded to players\b.*?\b((?:[A-Z]\w* )+(20\d\d))\b/;

/** An award whose text names its event and a year that is over. */
function awardWay(doc: CatalogDoc, now: Date): CatalogWay | null {
	const [, event, year] = AWARDED_IN.exec(doc.description ?? "") ?? [];
	return event && Number(year) < now.getUTCFullYear()
		? makeWay("event", `Was an award in ${event}`, { state: "past" })
		: null;
}

export function givenWays(docs: readonly CatalogDoc[], now: Date): WayTable {
	const table = newWayTable();
	const bases = basesOf(docs);
	for (const doc of docs) {
		if (doc.legacyId === RED_PACKET_LEGACY_ID) {
			addRedPacket(table, doc, now);
		}
		for (const way of [
			isStaffQuality(doc) ? staffWay(doc, bases) : null,
			awardWay(doc, now),
		]) {
			if (way) {
				addWay(table, doc._id, way);
			}
		}
	}
	return table;
}
