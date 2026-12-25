/**
 * The server places on the map and the best ping reading among rows: one
 * place per country the map knows, nearest first. Pure (bun-tested in
 * browser-model.test.ts).
 */

import type { ServerLocation } from "@/components/servers/locations";
import type { Row, RowPing } from "./browser-model";

export interface Place {
	code: string;
	location: ServerLocation;
	ping: RowPing;
	players: number;
	servers: number;
	slots: number;
}

function betterPing(a: RowPing, b: RowPing): RowPing {
	if (a.state === "ok" && b.state === "ok") {
		return a.ms <= b.ms ? a : b;
	}
	if (a.state === "ok") {
		return a;
	}
	if (b.state === "ok") {
		return b;
	}
	// measuring beats failed beats none: the most hopeful state wins
	const rank = { blocked: 1, failed: 1, measuring: 2, none: 0 } as const;
	return rank[a.state] >= rank[b.state] ? a : b;
}

/** The best reading among rows (a region, a place or the whole list). */
export const bestPing = (rows: readonly Row[]): RowPing =>
	rows.reduce<RowPing>((best, row) => betterPing(best, row.ping), {
		state: "none",
	});

/** Server places on the map, one per `countryId` the map knows. */
export function places(rows: readonly Row[]): Place[] {
	const out = new Map<string, Place>();
	for (const row of rows) {
		if (!row.location) {
			continue;
		}
		const code = row.server.countryId;
		const place = out.get(code) ?? {
			code,
			location: row.location,
			ping: { state: "none" } as RowPing,
			players: 0,
			servers: 0,
			slots: 0,
		};
		place.servers += 1;
		place.players += row.humans + row.connecting;
		place.slots += row.slots;
		place.ping = betterPing(place.ping, row.ping);
		out.set(code, place);
	}
	return [...out.values()].sort(
		(a, b) =>
			(a.ping.state === "ok" ? a.ping.ms : Number.POSITIVE_INFINITY) -
				(b.ping.state === "ok" ? b.ping.ms : Number.POSITIVE_INFINITY) ||
			b.players - a.players ||
			a.location.label.localeCompare(b.location.label)
	);
}
