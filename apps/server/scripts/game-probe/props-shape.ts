// Properties of the request as a whole: size limits and random shells.
import { randomUUID } from "node:crypto";
import { GameEventModel } from "@hype/db";

import { type Prop, probe, rec, rng } from "./context";
import { http, Install, nestedJsonText, randomJson } from "./lib";
import { BASE, ROUNDS } from "./options";
import { batch, DEV_STEAM_IDS, makeServer, startSessions } from "./servers";

export const limits: Prop = async () => {
	const s = await makeServer("dev");
	const inst = new Install();
	const big = "x".repeat(262_200);
	const r1 = await http(probe, "limits", "POST", `${BASE}/events:batch`, {
		body: JSON.stringify({ events: [], pad: big, server: inst.server() }),
		headers: { "content-type": "application/json" },
		ip: s.ip,
		token: s.token,
	});
	rec.check("limits", "batch > 256 KB → 413", r1.status === 413, {
		status: r1.status,
	});
	// Same size, streamed without Content-Length.
	const enc = new TextEncoder().encode(
		JSON.stringify({ events: [], pad: big, server: inst.server() })
	);
	const stream = new ReadableStream({
		start(controller) {
			for (let i = 0; i < enc.length; i += 16_384) {
				controller.enqueue(enc.slice(i, i + 16_384));
			}
			controller.close();
		},
	});
	const r2 = await http(probe, "limits", "POST", `${BASE}/events:batch`, {
		body: stream,
		headers: { "content-type": "application/json" },
		ip: s.ip,
		token: s.token,
	});
	rec.check("limits", "chunked batch > 256 KB → 413", r2.status === 413, {
		status: r2.status,
	});
	const r3 = await http(probe, "limits", "POST", `${BASE}/heartbeat`, {
		body: JSON.stringify({ hostname: "x".repeat(70_000) }),
		headers: { "content-type": "application/json" },
		ip: s.ip,
		token: s.token,
	});
	rec.check("limits", "other route > 64 KB → 413", r3.status === 413, {
		status: r3.status,
	});
	const many = Array.from({ length: 201 }, (_, i) => ({
		id: inst.id(i + 1),
		seq: i + 1,
	}));
	const r4 = await batch("limits", s, inst.batch(many));
	rec.check("limits", "201 events → 413", r4.status === 413, {
		status: r4.status,
	});
	// Deeply nested JSON (well under 256 KB): parse/validation must not blow the stack.
	for (const depth of [1000, 20_000]) {
		const body = `{"server":${JSON.stringify(inst.server())},"events":[${nestedJsonText(depth)}]}`;
		// biome-ignore lint/performance/noAwaitInLoops: one at a time
		const r = await http(probe, "limits", "POST", `${BASE}/events:batch`, {
			body,
			headers: { "content-type": "application/json" },
			ip: s.ip,
			token: s.token,
		});
		rec.check(
			"limits",
			`nested JSON depth ${depth} in an event → no 5xx`,
			r.status > 0 && r.status < 500,
			{
				status: r.status,
				text: r.text.slice(0, 200),
			}
		);
	}
	// Payload size: 8 KB is checked in UTF-16 code units, not bytes.
	const { starts } = await startSessions("limits", s, inst, [
		DEV_STEAM_IDS[0] as string,
	]);
	const steamId = DEV_STEAM_IDS[0] as string;
	const ascii = inst.emit("debug.echo", steamId, {
		data: "a".repeat(9000),
		n: 1,
	});
	ascii.prevSeq = null;
	const wide = inst.emit("debug.echo", steamId, {
		data: "€".repeat(500),
		n: 1,
		pad: "€".repeat(7600),
	});
	wide.prevSeq = null;
	const res = await batch("limits", s, inst.batch([ascii, wide]));
	const [ra, rw] = res.body?.results ?? [];
	const wideBytes = Buffer.byteLength(JSON.stringify(wide.payload));
	rec.check(
		"limits",
		"ASCII payload > 8 KB → rejected PAYLOAD_TOO_LARGE",
		ra?.code === "PAYLOAD_TOO_LARGE",
		ra
	);
	rec.check(
		"limits",
		`payload of ${wideBytes} UTF-8 bytes (> 8 KB) → rejected PAYLOAD_TOO_LARGE`,
		rw?.code === "PAYLOAD_TOO_LARGE",
		{ result: rw, wideBytes }
	);
	// Rejected oversize payloads are stored verbatim (storage amplification).
	const stored = await GameEventModel.findOne({ eventId: ascii.id }).lean();
	const storedBytes = stored
		? Buffer.byteLength(JSON.stringify(stored.payload ?? null))
		: 0;
	rec.note(
		"limits",
		"bytes of payload stored for a rejected PAYLOAD_TOO_LARGE event",
		{
			storedBytes,
		}
	);
	rec.note("limits", "201-event batch answers", {
		starts: starts.length,
	});
};

export const shell: Prop = async () => {
	const s = await makeServer("dev");
	const inst = new Install();
	const bodies: (() => string)[] = [
		() => "",
		() => "not json",
		() => "null",
		() => "[]",
		() => "123",
		() => '"str"',
		() => "{}",
		() => '{"server":null,"events":[]}',
		() =>
			JSON.stringify({ events: [], server: { installId: "x", bootId: "y" } }),
		() => JSON.stringify({ events: {}, server: inst.server() }),
		() => JSON.stringify({ events: [1, "a", null], server: inst.server() }),
		() => JSON.stringify({ events: [[]], server: inst.server() }),
		() =>
			JSON.stringify({
				events: [],
				server: { ...inst.server(), installId: randomUUID().toUpperCase() },
			}),
		() =>
			JSON.stringify({
				events: [],
				server: { ...inst.server(), map: "m".repeat(129) },
			}),
		() =>
			JSON.stringify({
				events: [],
				server: { ...inst.server(), pluginVersion: "\u0000".repeat(64) },
			}),
		() =>
			`{"events":[],"server":${JSON.stringify(inst.server())},"__proto__":{"polluted":1}}`,
		() =>
			`{"events":[],"events":[{}],"server":${JSON.stringify(inst.server())}}`,
		() =>
			JSON.stringify({ events: [], server: inst.server() }).replace("}", ",}"),
		() => JSON.stringify(randomJson(rng)),
		() =>
			JSON.stringify({ events: [randomJson(rng)], server: randomJson(rng) }),
		() =>
			JSON.stringify({
				events: Array.from({ length: 3 }, () => randomJson(rng)),
				server: inst.server(),
			}),
	];
	const statuses = new Map<number, number>();
	for (let i = 0; i < ROUNDS * 2; i += 1) {
		const body = (i < bodies.length ? bodies[i] : rng.pick(bodies))?.() ?? "";
		const ct = rng.pick([
			"application/json",
			"text/plain",
			"application/x-www-form-urlencoded",
			"",
		]);
		// biome-ignore lint/performance/noAwaitInLoops: rate limit per server
		const r = await http(
			probe,
			"shell",
			"POST",
			`${BASE}/${rng.pick(["events:batch", "events/batch"])}`,
			{
				body,
				headers: ct ? { "content-type": ct } : {},
				ip: s.ip,
				token: s.token,
			}
		);
		statuses.set(r.status, (statuses.get(r.status) ?? 0) + 1);
	}
	const bad = [...statuses.keys()].filter((st) => st >= 500 || st < 0);
	rec.check(
		"shell",
		"random shells never 5xx",
		bad.length === 0,
		Object.fromEntries(statuses)
	);
	const { polluted } = {} as Record<string, unknown>;
	rec.check("shell", "no prototype pollution", polluted === undefined);
};
