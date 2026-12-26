// Contract invariants (ARCHITECTURE.md §14.1): every declared type is
// complete, names follow the grammars, and the generators are deterministic.
import { describe, expect, test } from "bun:test";

import { renderDomain, renderIndex } from "../scripts/gen-docs";
import { renderDomainInclude } from "../scripts/gen-sp";
import {
	BatchResponseSchema,
	CHEAT_CODES,
	CONSUMABLE_FUNCTIONS,
	COUNTER_KEY_RE,
	catalogue,
	cheatCodeOf,
	DOMAINS,
	EVENT_CLASSES,
	EVENT_TYPE_RE,
	EventEnvelopeSchema,
	isCheatCodeFunction,
	isDoubleXpFunction,
	isIndividualSteamId64,
	LAW_PROGRESS_CAPS,
	LIMITS,
	lawModuleClass,
	lawStateAccept,
	legacyBehaviourChanges,
	makeEventId,
	newLawGateState,
	parseEventId,
	progressCap,
	progressCapPerMinute,
	SERVER_SIDE_CONSUMABLES,
	SNAPSHOT_SECTIONS,
	SPELL_KINDS,
	SPELLS,
	STORE_USE_KINDS,
	scoreHitCap,
	scoreHitsPerMinute,
	spellOf,
} from "./index";

const INSTALL = "8c1d9f8e-3c1b-4b8e-9f3a-1d2c3b4a5e6f";
const CHEAT_KEY_RE = /^[a-z0-9]+$/;
const CHEAT_WORD_RE = /^[A-Z0-9]+$/;

describe("catalogue", () => {
	test("every event type is complete", () => {
		expect(catalogue.events.size).toBeGreaterThan(0);
		for (const def of catalogue.events.values()) {
			expect(EVENT_TYPE_RE.test(def.type)).toBe(true);
			expect(EVENT_CLASSES).toContain(def.class);
			expect(def.payload).toBeDefined();
			expect(def.result).toBeDefined();
			expect(def.limits).toBeDefined();
			expect(def.retention.days).toBeGreaterThanOrEqual(
				LIMITS.idempotencyRetentionDays
			);
			expect(def.description.length).toBeGreaterThan(10);
			expect(def.emitters.length).toBeGreaterThan(0);
			expect(def.minV).toBeLessThanOrEqual(def.v);
			if (def.immediate) {
				expect(def.maxLatencyMs).toBeGreaterThan(0);
			}
		}
	});

	test("counter prefixes and sections are owned as reserved in catalog.ts", () => {
		for (const p of catalogue.counterPrefixes.values()) {
			for (const ex of p.examples) {
				expect(COUNTER_KEY_RE.test(ex)).toBe(true);
			}
		}
		for (const s of catalogue.sections.values()) {
			expect(Object.hasOwn(SNAPSHOT_SECTIONS, s.name)).toBe(true);
		}
		expect(catalogue.sections.has("profile")).toBe(true);
		expect(catalogue.sections.has("settings")).toBe(true);
	});
});

describe("cheat codes", () => {
	test("the catalogue is well formed and the item function maps to it", () => {
		const keys = CHEAT_CODES.map((c) => c.key);
		expect(new Set(keys).size).toBe(keys.length);
		for (const c of CHEAT_CODES) {
			expect(c.key).toMatch(CHEAT_KEY_RE);
			expect(c.word).toMatch(CHEAT_WORD_RE);
			// The Double XP code runs longer than the ones that only show off.
			const personal = isDoubleXpFunction(`Item_CheatCode_${c.key}`)
				? 1800
				: 900;
			expect(c.seconds).toBe(c.kind === "shared" ? 300 : personal);
			expect(c.description.length).toBeGreaterThan(10);
			expect(cheatCodeOf(`Item_CheatCode_${c.key.toUpperCase()}`)?.key).toBe(
				c.key
			);
		}
		expect(cheatCodeOf("Item_CheatCode_nope")).toBeNull();
		expect(cheatCodeOf("Item_EXPPack100")).toBeNull();
		expect(isCheatCodeFunction("item_cheatcode_nope")).toBe(true);
		expect(isCheatCodeFunction("Item_Nuke")).toBe(false);
		expect(catalogue.sections.get("cheats")?.visibility).toBe("private");
		expect(catalogue.serverSections.has("cheats")).toBe(true);
		expect(STORE_USE_KINDS).toContain("cheatCode");
	});
});

describe("Halloween spells (#1681)", () => {
	test("26 spells, each a refundable consumable of a known kind", () => {
		const consumables: readonly string[] = CONSUMABLE_FUNCTIONS;
		const serverSide: readonly string[] = SERVER_SIDE_CONSUMABLES;
		const functions = SPELLS.map((s) => s.function);
		expect(functions).toHaveLength(26);
		expect(new Set(functions).size).toBe(26);
		// The Spell Caller (#290) is a shop item that rolls a spell, not a spell.
		expect(
			consumables.filter(
				(f) => f.startsWith("Item_Spell") && f !== "Item_SpellCaller"
			)
		).toEqual(functions);
		expect(spellOf("Item_SpellCaller")).toBeNull();
		for (const f of functions) {
			expect(serverSide).not.toContain(f);
			expect(spellOf(f)?.function).toBe(f);
		}
		expect(new Set(SPELLS.map((s) => s.kind))).toEqual(new Set(SPELL_KINDS));
		expect(spellOf("Item_Nuke")).toBeNull();
		expect(catalogue.sections.get("spells")?.visibility).toBe("private");
	});
});

describe("envelope", () => {
	test("event ids and SteamID64s", () => {
		const id = makeEventId(INSTALL, 42);
		expect(parseEventId(id)).toEqual({ installId: INSTALL, seq: 42 });
		expect(parseEventId(`${INSTALL}:0`)).toBeNull();
		expect(isIndividualSteamId64("76561198000004321")).toBe(true);
		expect(isIndividualSteamId64("76561197960265728")).toBe(false);
		expect(isIndividualSteamId64("90071996842377216")).toBe(false);
	});

	test("an envelope parses; a response shape parses", () => {
		const env = EventEnvelopeSchema.parse({
			id: makeEventId(INSTALL, 2),
			occurredAt: 1_761_140_000,
			payload: {},
			prevSeq: 1,
			seq: 2,
			sessionId: makeEventId(INSTALL, 1),
			steamId: "76561198000004321",
			type: "counters.delta",
			v: 1,
		});
		expect(env.seq).toBe(2);
		expect(
			BatchResponseSchema.parse({
				hot: { "76561198000004321": { "wallet.credits": "1" } },
				notices: [],
				results: [{ id: env.id, status: "applied" }],
				revs: {},
				serverTime: 1,
			}).results
		).toHaveLength(1);
	});
});

describe("generators", () => {
	test("docs and SourcePawn includes are deterministic", () => {
		expect(renderIndex()).toBe(renderIndex());
		for (const d of DOMAINS) {
			expect(renderDomain(d)).toBe(renderDomain(d));
			const inc = renderDomainInclude(d);
			expect(inc).toBe(renderDomainInclude(d));
			expect(inc).toContain("#endinput");
		}
		expect(renderDomainInclude("foundation")).toContain(
			'#define TITAN_EV_SESSION_START "session.start"'
		);
	});
});

describe("legacy LAW behaviour changes (§16.2 I22)", () => {
	test("placement and alive-count tokens without a bare alive/dead are reported", () => {
		expect(legacyBehaviourChanges("placement;1;my,soldier")).toEqual([
			"placement",
		]);
		expect(legacyBehaviourChanges("teamalive;3;m")).toEqual(["aliveCount"]);
		expect(legacyBehaviourChanges("teamalive;3;m,alive")).toEqual([]);
		expect(legacyBehaviourChanges("soldier,headshot")).toEqual([]);
	});

	test("one amount-code list caps quests and challenges/contracts alike", () => {
		for (const code of ["collect_soul", "gem", "damage"]) {
			expect(lawModuleClass(code)).toBe("amount");
			expect(progressCapPerMinute(code)).toBe(LAW_PROGRESS_CAPS.magnitude);
		}
		expect(scoreHitsPerMinute("damage")).toBeGreaterThan(
			scoreHitsPerMinute("kill")
		);
	});

	test("fixed-pace codes get their own low cap, not the magnitude one (#727)", () => {
		expect(progressCap("play_time")).toEqual({ burst: 2, perMinute: 1 });
		expect(progressCap("play_active")).toEqual({ burst: 2, perMinute: 1 });
		for (const code of ["distance", "distance_air"]) {
			expect(lawModuleClass(code)).toBe("amount");
			expect(progressCap(code)).toEqual({ burst: 120, perMinute: 120 });
			expect(scoreHitCap(code)).toEqual(progressCap(code));
		}
		expect(scoreHitsPerMinute("play_time")).toBe(1);
		expect(progressCap("damage")).toEqual({
			burst: LAW_PROGRESS_CAPS.magnitude,
			perMinute: LAW_PROGRESS_CAPS.magnitude,
		});
		expect(progressCap("kill")).toEqual({
			burst: LAW_PROGRESS_CAPS.count,
			perMinute: LAW_PROGRESS_CAPS.count,
		});
		// Prototype keys are not codes with their own cap.
		for (const code of ["__proto__", "constructor", "toString"]) {
			expect(progressCap(code)).toEqual({
				burst: LAW_PROGRESS_CAPS.count,
				perMinute: LAW_PROGRESS_CAPS.count,
			});
		}
	});
});

describe("stateful LAW gate (legacy Client_CheckLaw)", () => {
	test("onelife;4: only every 5th event of one life counts", () => {
		const st = newLawGateState();
		const counted = Array.from({ length: 10 }, () =>
			lawStateAccept({ streakMax: 4 }, st, 1, 0, 0)
		);
		expect(counted).toEqual([
			false,
			false,
			false,
			false,
			true,
			false,
			false,
			false,
			false,
			true,
		]);
	});

	test("timer;3;10: the event past 3 within 10 s counts, then the window restarts", () => {
		const st = newLawGateState();
		const gate = { timerCount: 3, timerSeconds: 10 };
		expect(lawStateAccept(gate, st, 1, 100, 0)).toBe(false);
		expect(lawStateAccept(gate, st, 1, 101, 0)).toBe(false);
		expect(lawStateAccept(gate, st, 1, 102, 0)).toBe(false);
		expect(lawStateAccept(gate, st, 1, 103, 0)).toBe(true);
		expect(lawStateAccept(gate, st, 1, 104, 0)).toBe(false);
	});

	test("stimer;1;30: once per round, only near the round start", () => {
		const st = newLawGateState();
		const gate = { startCount: 1, startSeconds: 30 };
		expect(lawStateAccept(gate, st, 1, 5, 0)).toBe(false);
		expect(lawStateAccept(gate, st, 1, 6, 0)).toBe(true);
		expect(lawStateAccept(gate, st, 5, 7, 0)).toBe(false);
		expect(lawStateAccept(gate, newLawGateState(), 5, 40, 0)).toBe(false);
	});
});
