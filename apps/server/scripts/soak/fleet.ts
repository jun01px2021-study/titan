// The simulated game servers: registration, heartbeats and the final drain.
import { sleep } from "bun";

import { realNow } from "./clock";
import { db } from "./env";
import { LANE, log, nowS, REGION, rand, SERVERS, SPEED } from "./options";
import { onNotice, onResult, players } from "./players";
import { PluginBox } from "./plugin";
import { baseUrl } from "./processes";

export const boxes: PluginBox[] = [];

/* ------------------------------- registration ------------------------------- */

export async function registerServers(): Promise<PluginBox[]> {
	const { rotateServerToken } = await import("../../src/services/servers/game");
	const out: PluginBox[] = [];
	for (let i = 0; i < SERVERS; i += 1) {
		// biome-ignore lint/performance/noAwaitInLoops: sequential registration
		const server = await db.GameServerModel.create({
			address: `10.77.${Math.floor(i / 200)}.${(i % 200) + 1}:27015`,
			alias: `Soak #${i + 1}`,
			region: REGION,
			trust: "official",
		});
		const token = await rotateServerToken(server._id);
		if (!token) {
			throw new Error("token rotation failed");
		}
		out.push(
			new PluginBox(`Soak #${i + 1}`, token, baseUrl, {
				hooks: { onNotice, onResult },
				lane: LANE,
				rand,
				speed: SPEED,
			})
		);
	}
	return out;
}

export function heartbeat(box: PluginBox) {
	const list = players.filter(
		(p) => p.box === box && box.players.has(p.steamId)
	);
	box.emit(
		"server.heartbeat",
		null,
		{
			bots: 0,
			connecting: 0,
			currentWave: 0,
			hostname: box.name,
			locked: false,
			map: box.map,
			mission: "",
			playerList: list.map((p) => ({
				class: 1,
				sessionTime: nowS() - p.sessionStart,
				steamId: p.steamId,
				team: p.team,
			})),
			players: list.length,
			pluginVersion: "3.1.0.1",
			slots: 32,
			status: "In Round",
			totalWaves: 0,
		},
		{}
	);
}

export async function waitDrained(label: string, timeoutMs: number) {
	const until = realNow() + timeoutMs;
	while (boxes.some((b) => b.depth > 0) && realNow() < until) {
		for (const b of boxes) {
			b.tryFlush(true);
		}
		// biome-ignore lint/performance/noAwaitInLoops: polling
		await sleep(250);
	}
	const left = boxes.reduce((n, b) => n + b.depth, 0);
	log(`${label}: ${left === 0 ? "drained" : `${left} rows left`}`);
	return left;
}
