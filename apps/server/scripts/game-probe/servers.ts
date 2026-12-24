// The game servers a property registers, and the calls their plugin makes.
import { GameServerModel } from "@hype/db";

import { rotateServerToken } from "../../src/services/servers/game";
import { probe } from "./context";
import {
	type BatchResponse,
	type Envelope,
	type EventResult,
	freshSteamId,
	http,
	type Install,
	nextIp,
	sleep,
	TERMINAL,
} from "./lib";
import { BASE } from "./options";

/* ---------------------------------- servers ---------------------------------- */

interface ProbeServer {
	id: string;
	ip: string;
	token: string;
	trust: "official" | "community" | "dev";
}

let addressN = 0;
export const DEV_STEAM_IDS = Array.from({ length: 200 }, () => freshSteamId());

export async function makeServer(
	trust: ProbeServer["trust"],
	extra: Record<string, unknown> = {}
): Promise<ProbeServer> {
	addressN += 1;
	const doc = await GameServerModel.create({
		address: `10.77.${Math.floor(addressN / 250)}.${addressN % 250}:27015`,
		alias: `Probe ${trust} ${addressN}`,
		devSteamIds: trust === "dev" ? DEV_STEAM_IDS : [],
		enabled: true,
		trust,
		...extra,
	});
	const token = await rotateServerToken(doc._id);
	if (!token) {
		throw new Error("token rotation failed");
	}
	return { id: String(doc._id), ip: nextIp(), token, trust };
}

export const batch = (
	prop: string,
	s: ProbeServer,
	body: unknown,
	extra: { headers?: Record<string, string> } = {}
) =>
	http<BatchResponse & { error?: { code: string } }>(
		probe,
		prop,
		"POST",
		`${BASE}/events:batch`,
		{ headers: extra.headers, ip: s.ip, json: body, token: s.token }
	);

export async function heartbeat(prop: string, s: ProbeServer, players: number) {
	return await http(probe, prop, "POST", `${BASE}/heartbeat`, {
		ip: s.ip,
		json: { hostname: "probe", map: "pl_probe", players, slots: 32 },
		token: s.token,
	});
}

/** Deliver events until all are terminal (or `maxRounds`); returns last result per id. */
async function drain(
	prop: string,
	s: ProbeServer,
	inst: Install,
	events: Envelope[],
	maxRounds = 30
): Promise<Map<string, EventResult>> {
	const done = new Map<string, EventResult>();
	let pending = [...events];
	for (let round = 0; round < maxRounds && pending.length > 0; round += 1) {
		// biome-ignore lint/performance/noAwaitInLoops: rounds depend on acks
		const res = await batch(prop, s, inst.batch(pending.slice(0, 200)));
		if (!(res.status === 200 && res.body)) {
			await sleep(500);
			continue;
		}
		for (const r of res.body.results) {
			if (TERMINAL.has(r.status)) {
				done.set(r.id, r);
			}
		}
		pending = pending.filter((e) => !done.has(e.id));
		if (pending.length > 0) {
			await sleep(300);
		}
	}
	return done;
}

/** Open sessions for `steamIds` on `s` (heartbeat corroborates them first). */
export async function startSessions(
	prop: string,
	s: ProbeServer,
	inst: Install,
	steamIds: string[],
	names: string[] = []
) {
	await heartbeat(prop, s, Math.min(1000, steamIds.length + 10));
	const starts = steamIds.map((id, i) =>
		inst.emit("session.start", id, {
			map: "pl_probe",
			name: names[i] ?? `Probe ${i}`,
			team: 2,
		})
	);
	const done = await drain(prop, s, inst, starts);
	return { done, starts };
}
