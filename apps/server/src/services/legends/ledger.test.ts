import { describe, expect, test } from "bun:test";

import { mongoose } from "@hype/db";

import {
	type LegendLedgerDelta,
	legendLedgerBuckets,
	legendRowsApplied,
} from "./ledger";

const A = "76561198000000001";
const userA = new mongoose.Types.ObjectId();
const server = new mongoose.Types.ObjectId();

const row = (over: Partial<LegendLedgerDelta> = {}): LegendLedgerDelta => ({
	_id: new mongoose.Types.ObjectId(),
	at: new Date("2026-12-19T10:00:10Z"),
	code: "boss_damage",
	delta: 100,
	kind: "damage",
	src: { map: "mvm_coaltown", mode: "mvm", serverId: server },
	steamId: A,
	units: 100,
	userId: userA,
	...over,
});

describe("legendLedgerBuckets", () => {
	test("hits of one player, minute and source share a bucket", () => {
		const out = legendLedgerBuckets([
			row(),
			row({ at: new Date("2026-12-19T10:00:59Z"), delta: 40, units: 40 }),
		]);
		expect(out).toHaveLength(1);
		expect(out[0]?.amount).toBe(140);
		expect(out[0]?.events).toBe(2);
		expect(out[0]?.units).toBe(140);
		expect(out[0]?.fields.minute.toISOString()).toBe(
			"2026-12-19T10:00:00.000Z"
		);
		expect(out[0]?.fields.serverId).toBe(server);
	});

	test("a new minute, kind, class or weapon is a new bucket", () => {
		const out = legendLedgerBuckets([
			row(),
			row({ at: new Date("2026-12-19T10:01:00Z") }),
			row({ code: "kill", kind: "kill", units: 2 }),
			row({ src: { className: "soldier", serverId: server, weapon: "18" } }),
			row({ src: { className: "soldier", serverId: server, weapon: "205" } }),
		]);
		expect(out).toHaveLength(5);
		expect(new Set(out.map((b) => b.bucket)).size).toBe(5);
	});

	test("missing detail is stored as null, never as empty text", () => {
		const [b] = legendLedgerBuckets([
			row({ code: undefined, kind: undefined, src: null, units: undefined }),
		]);
		expect(b?.fields).toMatchObject({
			className: null,
			code: null,
			kind: "damage",
			map: null,
			mode: null,
			serverId: null,
			team: null,
			weapon: null,
		});
		expect(b?.units).toBe(0);
	});

	test("rows from before the ledger: kind from the sign, minute from the id", () => {
		const id = mongoose.Types.ObjectId.createFromTime(
			Date.parse("2026-12-19T09:30:45Z") / 1000
		);
		const [heal, order] = legendLedgerBuckets([
			{ _id: id, delta: -2000, steamId: null, userId: null },
			{ _id: id, delta: 5000, steamId: null, userId: null },
		]);
		expect(heal?.fields.kind).toBe("heal");
		expect(heal?.fields.minute.toISOString()).toBe("2026-12-19T09:30:00.000Z");
		expect(heal?.fields.steamId).toBeNull();
		expect(order?.fields.kind).toBe("order");
	});

	test("the sums equal what was folded", () => {
		const rows = [
			row({ delta: 150 }),
			row({ delta: -300, kind: "heal", steamId: null, userId: null }),
			row({ code: "assist", delta: 8, kind: "assist" }),
			row({ delta: 150 }),
		];
		const out = legendLedgerBuckets(rows);
		const total = out.reduce((s, b) => s + b.amount, 0);
		expect(total).toBe(rows.reduce((s, r) => s + r.delta, 0));
		expect(out.reduce((s, b) => s + b.events, 0)).toBe(rows.length);
	});

	test("a keyed row (healing prevented) is its own bucket and counts once", () => {
		const stopped = row({
			code: "second_wind",
			delta: 5000,
			key: "boss:second_wind:prevented",
			kind: "healPrevented",
			steamId: null,
			userId: null,
		});
		const out = legendLedgerBuckets([row(), stopped, { ...stopped }]);
		expect(out).toHaveLength(2);
		expect(out[1]).toMatchObject({
			amount: 5000,
			bucket: "key:boss:second_wind:prevented",
			events: 1,
			keyed: true,
		});
		expect(out[1]?.fields.kind).toBe("healPrevented");
		expect(out[1]?.fields.steamId).toBeNull();
		expect(out[0]?.keyed).toBe(false);
	});
});

describe("legendRowsApplied", () => {
	const blow = row();
	const rows = [row(), blow, row()];

	test("all rows while the legend stands", () => {
		expect(legendRowsApplied({ beatenAt: null }, rows, null)).toEqual(rows);
	});

	test("up to and including the final blow", () => {
		expect(legendRowsApplied({ beatenAt: null }, rows, blow)).toEqual(
			rows.slice(0, 2)
		);
	});

	test("nothing for a legend beaten before the fold", () => {
		expect(legendRowsApplied({ beatenAt: new Date() }, rows, null)).toEqual([]);
	});
});
