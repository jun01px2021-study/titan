// The match: servers register, players join, rounds run under faults.
import { randomUUID } from "node:crypto";
import { GameServerModel } from "@hype/db";

import type { ApiHost } from "./game-sim-api";
import { check, eq } from "./game-sim-checks";
import { advanceClockTo, nowSeconds } from "./game-sim-clock";
import {
	MOVE_AT,
	OUTAGE,
	PLAYERS_PER_SERVER,
	SHOP_LEGACY_ID,
	SHOP_PRICE_CENTS,
	WINDOW_SECONDS,
	WINDOWS,
} from "./game-sim-options";
import { type Player, playWindow, provision } from "./game-sim-players";
import { type Chaos, PluginBox } from "./game-sim-plugin";
import type { seedWorld } from "./game-sim-world";

/* ----------------------------------- main ----------------------------------- */

export async function registerServers(host: ApiHost): Promise<PluginBox[]> {
	const { rotateServerToken } = await import("../src/services/servers/game");
	// Server registration: the token is shown once, only its sha256 is stored.
	const boxes: PluginBox[] = [];
	for (const [i, name] of ["Sim Official #1", "Sim Official #2"].entries()) {
		// biome-ignore lint/performance/noAwaitInLoops: two servers
		const server = await GameServerModel.create({
			address: `10.9.0.${i + 1}:27015`,
			alias: name,
			trust: "official",
		});
		const token = await rotateServerToken(server._id);
		if (!token) {
			throw new Error("token rotation failed");
		}
		const stored = await GameServerModel.findById(server._id)
			.select("+apiKeyHash")
			.lean();
		check(
			`${name} stores only the token hash`,
			Boolean(stored?.apiKeyHash) &&
				stored?.apiKeyHash !== token &&
				!JSON.stringify(stored).includes(token)
		);
		boxes.push(new PluginBox(name, token, () => host.url));
	}
	const bad = new PluginBox("forged", "gs_forged", () => host.url);
	eq("forged token rejected", (await bad.request("GET", "/ping")).status, 401);
	return boxes;
}

/** Connect: heartbeat corroborates presence, then session.start per player; snapshot on join. */
export async function connectAll(
	boxes: PluginBox[],
	players: Player[],
	world: Awaited<ReturnType<typeof seedWorld>>,
	t0: number
) {
	const onBox = (box: PluginBox) => players.filter((p) => p.box === box);
	for (const box of boxes) {
		eq(
			`${box.name} heartbeat`,
			// biome-ignore lint/performance/noAwaitInLoops: per server
			await box.heartbeat(onBox(box).map((p) => p.steamId)),
			200
		);
		for (const p of onBox(box)) {
			box.connect(p.steamId, p.name, t0, p.team);
		}
		await box.drain();
	}
	await provision(players, world);

	// Snapshot on join (+ ETag revalidation).
	for (const p of players) {
		// biome-ignore lint/performance/noAwaitInLoops: sequential like the plugin's fetch queue
		const snap = await p.box.snapshot(p.steamId);
		const sections = (snap.body?.sections ?? {}) as Record<string, unknown>;
		check(
			`${p.name} snapshot`,
			snap.status === 200 &&
				["profile", "wallet", "quests", "community"].every(
					(s) => s in sections
				),
			`status ${snap.status}, sections ${Object.keys(sections).join(",")}`
		);
		const again = await p.box.snapshot(p.steamId, snap.etag ?? undefined);
		eq(`${p.name} snapshot ETag`, again.status, 304);
	}
}

const CHAOS_CYCLE: Chaos[] = [
	"none",
	"lostResponse",
	"oddEven",
	"concurrent",
	"duplicate",
	"reverse",
];

/** An immediate event: the player waits for its result (60 s deadline). */
function queuePurchase(p: Player, { offline = false } = {}) {
	const row = p.box.push(
		"store.purchase",
		p.steamId,
		{
			expectedUnitPriceCents: SHOP_PRICE_CENTS,
			itemRef: String(SHOP_LEGACY_ID),
			quantity: 1,
		},
		nowSeconds()
	);
	p.purchaseIds.push({ box: p.box, id: p.box.eventId(row.seq), offline });
}

/** The mover leaves server 1 and joins server 2 (heartbeat first, as the plugin does). */
async function moveServer(
	mover: Player,
	[s1, s2]: [PluginBox, PluginBox],
	players: Player[],
	{ from, t0, w }: { from: number; t0: number; w: number }
) {
	s1.flushCounters(mover.steamId, from - WINDOW_SECONDS, from);
	s1.disconnect(mover.steamId, from, from - t0);
	mover.box = s2;
	if (w > OUTAGE.to) {
		await s2.heartbeat(
			players.filter((p) => p.box === s2).map((p) => p.steamId)
		);
	}
	s2.connect(mover.steamId, mover.name, from, mover.team);
}

/** One counter window of every player (+ purchases of every third player). */
function playRound(
	players: Player[],
	w: number,
	weekId: string,
	{ buy, from, to }: { buy: boolean; from: number; to: number }
): number {
	let calls = 0;
	for (const [i, p] of players.entries()) {
		calls += playWindow(p, w, weekId);
		p.box.flushCounters(p.steamId, from, to);
		if (buy && i % 3 === 0) {
			queuePurchase(p);
		}
	}
	return calls;
}

/** The match: counter windows, purchases, a server move, chaos and an outage. */
export async function play(
	host: ApiHost,
	[s1, s2]: [PluginBox, PluginBox],
	players: Player[],
	weekId: string,
	t0: number
) {
	const mover = players[PLAYERS_PER_SERVER - 1] as Player;
	// Purchases happen at these windows (immediate events).
	const buyAt = new Set([2, Math.floor(WINDOWS / 2) + 2, WINDOWS - 3]);
	let deltaCalls = 0;
	let outageSyncs = 0;
	for (let w = 0; w < WINDOWS; w += 1) {
		const from = t0 + 5 + w * WINDOW_SECONDS;
		const to = from + WINDOW_SECONDS;
		advanceClockTo(from);
		if (w === MOVE_AT) {
			// biome-ignore lint/performance/noAwaitInLoops: happens once (the move)
			await moveServer(mover, [s1, s2], players, { from, t0, w });
		}
		advanceClockTo(to);
		deltaCalls += playRound(players, w, weekId, {
			buy: buyAt.has(w),
			from,
			to,
		});
		if (w === OUTAGE.from + 1) {
			// Bought while the API is down: past its deadline when the API is
			// back, so it expires and must never be charged.
			queuePurchase(players[1] as Player, { offline: true });
		}
		if (w === OUTAGE.from) {
			await host.stop();
		}
		if (w === OUTAGE.to) {
			host.start();
			s1.bootId = randomUUID(); // the plugin restarted during the outage
		}
		if (w % 2 === 1) {
			const chaos =
				CHAOS_CYCLE[Math.floor(w / 2) % CHAOS_CYCLE.length] ?? "none";
			if (w > OUTAGE.from && w < OUTAGE.to) {
				outageSyncs += 1;
			}
			// Both servers sync concurrently.
			await Promise.all([s1.sync(chaos), s2.sync(chaos)]);
		}
	}
	// Map ends: everyone disconnects; both servers drain concurrently.
	const end = t0 + 5 + WINDOWS * WINDOW_SECONDS;
	advanceClockTo(end);
	for (const p of players) {
		p.box.disconnect(p.steamId, end, end - t0);
	}
	await Promise.all([s1.drain(), s2.drain()]);
	return { deltaCalls, mover, outageSyncs };
}
