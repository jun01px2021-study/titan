// biome-ignore-all lint/complexity/noVoid: fire-and-forget child-process and timer promises
// biome-ignore-all lint/suspicious/noUnnecessaryConditions: mismatch tallies are created lazily per area
// Ground truth per player, and the answers the plugin models report back.
import type { Oid } from "./env";
import type { PluginBox, Row, Terminal } from "./plugin";

/* ---------------------------------- truth ----------------------------------- */

interface Purchase {
	box: PluginBox;
	seq: number;
	t?: Terminal;
}

export interface P {
	accr: { gemSec: number; luckySec: number; xpSec: number };
	active: number;
	afkEvery: number;
	box: PluginBox;
	challengeId?: string;
	contractDamage: number;
	contractKills: number;
	damage: number;
	deaths: number;
	failFastPurchases: number;
	gems: number;
	heal: number;
	index: number;
	kills: number;
	lastFlush: number;
	lucky: number;
	medic: boolean;
	name: string;
	nextFlush: number;
	notified: boolean;
	playtime: number;
	purchases: Purchase[];
	questDamage: number;
	questId?: string;
	runId?: string;
	sessionStart: number;
	steamId: string;
	taskDamageId?: string;
	taskKillId?: string;
	team: number;
	timeXpDrops: number;
	turnIn: { attempts: number; failFast: number; rows: Purchase[] };
	userId?: Oid;
}

export const players: P[] = [];
export const bySteam = new Map<string, P>();
export const nonCounterResults: Record<string, Record<string, number>> = {};
export const counterProblems: {
	code?: string;
	status: string;
	type: string;
}[] = [];
export let noticeCount = 0;

export function onResult(box: PluginBox, row: Row, t: Terminal) {
	const per = nonCounterResults[row.type] ?? {};
	const key = `${t.status}${t.code ? ` ${t.code}` : ""}`;
	per[key] = (per[key] ?? 0) + 1;
	nonCounterResults[row.type] = per;
	if (
		(row.type === "counters.delta" ||
			row.type === "session.start" ||
			row.type === "session.end") &&
		t.status !== "applied"
	) {
		counterProblems.push({ code: t.code, status: t.status, type: row.type });
	}
	void box;
}

export function onNotice(_box: PluginBox, steamId: string, kind: string) {
	noticeCount += 1;
	const p = bySteam.get(steamId);
	if (p && kind === "contracts.completed") {
		p.notified = true;
	}
}
