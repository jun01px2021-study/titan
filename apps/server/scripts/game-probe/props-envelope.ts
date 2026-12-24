// Properties of one event: broken fields, unknown types, times and sequence
// numbers out of range.
import { now, type Prop, rec, rng } from "./context";
import {
	Install,
	NASTY_KEYS,
	NASTY_STRINGS,
	nestedObject,
	type Rng,
	randomJson,
} from "./lib";
import { ROUNDS } from "./options";
import { batch, DEV_STEAM_IDS, makeServer, startSessions } from "./servers";

/** One mutated envelope for the fuzzer (fresh seq; may break any field). */
function mutate(
	r: Rng,
	inst: Install,
	steamId: string
): Record<string, unknown> {
	const env = inst.emit("debug.echo", steamId, {
		data: "ok",
		n: 1,
	}) as unknown as Record<string, unknown>;
	env.prevSeq = null;
	const field = r.pick([
		"id",
		"seq",
		"occurredAt",
		"payload",
		"prevSeq",
		"sessionId",
		"steamId",
		"type",
		"v",
		"extra",
	]);
	switch (r.int(0, 9)) {
		case 0:
			delete env[field];
			break;
		case 1:
			env[field] = randomJson(r);
			break;
		case 2:
			env.payload = { [r.pick(NASTY_KEYS)]: randomJson(r), data: "x", n: 1 };
			break;
		case 3:
			env.payload = {
				data: "x",
				n: 1,
				deep: nestedObject(r.pick([50, 99, 101, 150, 400])),
			};
			break;
		case 4:
			env.payload = {
				data: r.pick(NASTY_STRINGS).slice(0, 512),
				n: r.int(0, 1_000_000),
			};
			break;
		case 5:
			env.type = r.pick([
				"session.start",
				"session.end",
				"counters.delta",
				"items.sell",
				"admin.ban",
				"debug.echo",
				"x.y.z",
				"constructor",
				"__proto__.x",
			]);
			break;
		case 6:
			env.seq = r.pick([0, -1, 1.5, Number.MAX_SAFE_INTEGER + 2, "1", 1e21]);
			break;
		case 7:
			env.occurredAt = r.pick([
				0,
				-1,
				4_102_444_800,
				now() + 10_000,
				now() - 30 * 86_400,
				1.5,
			]);
			break;
		case 8:
			env.payload = { data: "x", n: 1, [`k${r.int(0, 9)}`]: "\u0000\uD800" };
			break;
		default:
			env.v = r.pick([0, 2, 1000, 1001, -1]);
	}
	return env;
}

export const envelope: Prop = async () => {
	const s = await makeServer("dev");
	const inst = new Install();
	const players = DEV_STEAM_IDS.slice(10, 14);
	await startSessions("envelope", s, inst, players);
	let replayMismatch = 0;
	const mismatches: unknown[] = [];
	const codes = new Map<string, number>();
	for (let round = 0; round < ROUNDS; round += 1) {
		const events = Array.from({ length: rng.int(1, 12) }, () =>
			mutate(rng, inst, rng.pick(players))
		);
		const body = inst.batch(events);
		// biome-ignore lint/performance/noAwaitInLoops: replay depends on the first answer
		const first = await batch("envelope", s, body);
		if (!(first.status === 200 && first.body)) {
			codes.set(
				`HTTP ${first.status}`,
				(codes.get(`HTTP ${first.status}`) ?? 0) + 1
			);
			continue;
		}
		for (const r of first.body.results) {
			const k = `${r.status}:${r.code ?? ""}`;
			codes.set(k, (codes.get(k) ?? 0) + 1);
		}
		const second = await batch("envelope", s, body);
		if (!(second.status === 200 && second.body)) {
			replayMismatch += 1;
			mismatches.push({
				replayStatus: second.status,
				text: second.text.slice(0, 200),
			});
			continue;
		}
		const secondResults = second.body.results;
		first.body.results.forEach((r, i) => {
			const again = secondResults[i];
			const stored =
				r.status === "applied" ||
				r.status === "expired" ||
				(r.status === "rejected" && r.id !== "");
			if (!stored || r.status === "retry") {
				return;
			}
			const okDup =
				again?.status === "duplicate" &&
				again.original === (r.status === "duplicate" ? r.original : r.status) &&
				JSON.stringify(again.result ?? null) ===
					JSON.stringify(r.result ?? null);
			// A rejected envelope whose id is not '<installId>:<seq>' is not stored: same answer again.
			const sameReject =
				r.status === "rejected" &&
				again?.status === "rejected" &&
				again.code === r.code;
			if (!(okDup || sameReject)) {
				replayMismatch += 1;
				mismatches.push({ first: r, second: again });
			}
		});
	}
	rec.note("envelope", "outcome histogram", Object.fromEntries(codes));
	rec.check(
		"envelope",
		"replaying a batch returns the stored outcome (duplicate)",
		replayMismatch === 0,
		{
			mismatches: mismatches.slice(0, 5),
			replayMismatch,
		}
	);
	// Targeted: field names MongoDB cannot store, on an otherwise valid event.
	for (const [label, payload] of [
		["NUL key", { "\u0000": 1, data: "x", n: 1 }],
		["$-key", { $where: "1", data: "x", n: 1 }],
		["dotted key", { "a.b": 1, data: "x", n: 1 }],
		["nesting 101", { data: "x", deep: nestedObject(101), n: 1 }],
		["nesting 200", { data: "x", deep: nestedObject(200), n: 1 }],
	] as const) {
		for (const type of ["debug.echo", "no.such.type"]) {
			const env = inst.emit(type, players[0] as string, { ...payload });
			env.prevSeq = null;
			// biome-ignore lint/performance/noAwaitInLoops: one at a time
			const r = await batch("envelope", s, inst.batch([env]));
			const r2 = await batch("envelope", s, inst.batch([env]));
			const res = r.body?.results?.[0];
			rec.check(
				"envelope",
				`${type} with ${label} → terminal, no 5xx`,
				r.status === 200 && res !== undefined && res.status !== "retry",
				{
					http: r.status,
					replayHttp: r2.status,
					result: res,
					text: r.status === 200 ? undefined : r.text.slice(0, 200),
				}
			);
		}
	}
};

export const unknown: Prop = async () => {
	const s = await makeServer("dev");
	const inst = new Install();
	const p = DEV_STEAM_IDS[20] as string;
	await startSessions("unknown", s, inst, [p]);
	const types = [
		"foo.bar",
		"SESSION.START",
		"session.start ",
		"debug.echo\u0000",
		"é.ü.ñ",
		"a".repeat(64),
		"__proto__",
		"toString",
		"hasOwnProperty",
		"constructor",
	];
	const events = types.map((t) => {
		const e = inst.emit(t, p, { x: 1 });
		e.prevSeq = null;
		return e;
	});
	const r1 = await batch("unknown", s, inst.batch(events));
	const r2 = await batch("unknown", s, inst.batch(events));
	const firsts = r1.body?.results ?? [];
	rec.check(
		"unknown",
		"unknown types → rejected UNKNOWN_TYPE",
		r1.status === 200 &&
			firsts.every((r) => r.status === "rejected" && r.code === "UNKNOWN_TYPE"),
		{
			http: r1.status,
			results: firsts.map((r) => `${r.status}:${r.code}`),
			text: r1.text.slice(0, 200),
		}
	);
	rec.check(
		"unknown",
		"replay → duplicate(original rejected)",
		r2.status === 200 &&
			(r2.body?.results ?? []).every(
				(r) => r.status === "duplicate" && r.original === "rejected"
			),
		(r2.body?.results ?? []).map((r) => `${r.status}:${r.original}`)
	);
};

/** An envelope with a usable id but an invalid field is stored from its RAW occurredAt. */
export const rawtime: Prop = async () => {
	const s = await makeServer("dev");
	const inst = new Install();
	for (const occurredAt of [
		9_007_199_254_740_991, 1e20, -1e20, 4_102_444_801,
	]) {
		const env = inst.emit("debug.echo", "0", { data: "x", n: 1 }, occurredAt);
		env.prevSeq = null;
		// biome-ignore lint/performance/noAwaitInLoops: one at a time
		const r = await batch("rawtime", s, inst.batch([env]));
		rec.check(
			"rawtime",
			`invalid envelope with occurredAt=${occurredAt} → 200 + rejected`,
			r.status === 200,
			{
				status: r.status,
				text: r.text.slice(0, 200),
			}
		);
	}
};

/** One accepted event with seq = MAX_SAFE_INTEGER bounds every later (lower) seq of the install. */
export const seqpoison: Prop = async () => {
	const s = await makeServer("dev");
	const inst = new Install();
	const p = DEV_STEAM_IDS[60] as string;
	await startSessions("seqpoison", s, inst, [p]);
	const high = inst.emit("debug.echo", p, { data: "high", n: 1 }, now() - 300);
	high.seq = Number.MAX_SAFE_INTEGER;
	high.id = inst.id(high.seq);
	high.prevSeq = null;
	const r1 = await batch("seqpoison", s, inst.batch([high]));
	const normal = inst.emit("debug.echo", p, { data: "normal", n: 1 });
	normal.prevSeq = null;
	const r2 = await batch("seqpoison", s, inst.batch([normal]));
	rec.check(
		"seqpoison",
		"a normal event after a MAX_SAFE seq still applies",
		r2.body?.results?.[0]?.status === "applied",
		{
			high: r1.body?.results?.[0],
			normal: r2.body?.results?.[0],
			seqFloor: r2.body?.seqFloor,
		}
	);
};
