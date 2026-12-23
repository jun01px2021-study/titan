// What the test files of this folder share: the players, joining a server and
// sending one event.
import { expect } from "bun:test";

import { ProfileModel } from "@hype/db";
import type { EventResult } from "@hype/game-contract";

import type { SimServer } from "../testing/sim";

export const A = "76561198000004321";
export const B = "76561198000000001";
export const C = "76561198000000002";
export const D = "76561198000000003";

/** Connect players, corroborate them with a heartbeat and apply the sessions. */
export async function join(sim: SimServer, players: readonly string[]) {
	for (const p of players) {
		sim.connect(p, `Name ${p.slice(-2)}`);
	}
	await sim.heartbeat();
	await sim.drain();
}

export async function givePlus(steamId: string, days = 30) {
	await ProfileModel.updateOne(
		{ steamId },
		{ $set: { plusUntil: new Date(Date.now() + days * 86_400_000) } }
	);
}

/** Emit one event, flush, and return its result. */
export async function run(
	sim: SimServer,
	type: string,
	steamId: string | null,
	payload: Record<string, unknown>,
	flush: Parameters<SimServer["flush"]>[0] = {}
): Promise<EventResult> {
	const row = sim.emit(type, steamId, payload);
	const res = await sim.flush(flush);
	const r = res.results.get(sim.eventId(row.seq));
	if (!r) {
		throw new Error(`no result for ${type}`);
	}
	return r;
}

export const ok = <T>(r: EventResult): T => {
	if (r.status !== "applied" && r.status !== "duplicate") {
		throw new Error(`${r.status} ${r.code ?? ""} ${r.message ?? ""}`);
	}
	return r.result as T;
};

export const rejected = (r: EventResult, code: string) => {
	expect(r.status).toBe("rejected");
	expect(r.code).toBe(code);
};

export async function section(sim: SimServer, steamId: string, name: string) {
	const snap = await sim.snapshot(steamId, { sections: [name] });
	expect(snap.status).toBe(200);
	const sections = (snap.body?.sections ?? {}) as Record<string, unknown>;
	return sections[name];
}
