// The special robots and Overcharge Storm sections of the In-game events page
// (apps/fumadocs/content/docs/servers/in-game-events.mdx): every number on
// them is worked out from the defaults and rules of the game plugin
// (titan-mvm/charge*.sp). No server config in the repo may set those convars,
// or the page would be wrong on that server. Pure: no database.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
	DEFAULT_STORM_SETTINGS,
	STORM_NOTICE_MINUTES,
} from "@hype/contracts/overcharge-storm";
import { Glob } from "bun";
import { doc } from "@/testing/docs";

const GAME = join(import.meta.dir, "../../../game");
const SCRIPTING = join(GAME, "tf/addons/sourcemod/scripting");

const read = (path: string) =>
	readFileSync(join(SCRIPTING, path), "utf8").replaceAll("\r\n", "\n");

const mvm = (name: string) => read(`titan-mvm/${name}.sp`);

const charge = mvm("charge");
const chaos = mvm("charge-chaos");
const guest = mvm("charge-guest");
const pure = mvm("charge-pure");
const scale = mvm("scale-pure");
const storm = mvm("charge-storm");
const plugin = [charge, chaos, guest, pure, scale, storm].join("\n");

const SPACES = /\s+/gu;
const TRAIT_NAMES = /g_sTraitNames\[TRAIT_TRAITS\]\[\] = \{ ([^}]+) \}/u;
const POWER_ROW = /^\| ([A-Z][\w ]+) \| /gmu;
const OUR_CONVARS = /titan_mvm_(?:charge|guest|storm)/u;
const IS_SPECIAL = /bool Mvm_IsSpecial\(\)\s*\{\s*return ([^;]+);/u;

/** The one capture of `pattern` in the plugin's source. */
const found = (pattern: RegExp): string => {
	const value = pattern.exec(plugin)?.[1];
	if (value === undefined) {
		throw new Error(`Not in the plugin any more: ${pattern}`);
	}
	return value;
};

/** The default of a convar. */
const convar = (name: string) =>
	Number(found(new RegExp(`CreateConVar\\("${name}", "([\\d.]+)"`, "u")));

const define = (name: string) =>
	Number(found(new RegExp(`^#define ${name} ([\\d.]+)`, "mu")));

/** A float per kind: none, Overclocked, Australium, Cursed. */
const perKind = (name: string) =>
	found(new RegExp(`float ${name}\\[CHARGE_TIERS\\] = \\{ ([^}]+) \\}`, "u"))
		.split(",")
		.map(Number);

const page = doc("servers/in-game-events.mdx");

/** The text of one section, up to the next heading of its level or higher. */
const section = (heading: string) => {
	const start = page.indexOf(`\n${heading}\n`);
	if (start === -1) {
		throw new Error(`No heading "${heading}" on the page`);
	}
	const rest = page.slice(start + heading.length + 2);
	const level = heading.indexOf(" ");
	const end = rest.search(new RegExp(`^#{1,${level}} `, "mu"));
	return end === -1 ? rest : rest.slice(0, end);
};

/** A section as running text, so a line break never hides a sentence. */
const prose = (heading: string) => section(heading).replaceAll(SPACES, " ");

const row = (...cells: (string | number)[]) => `| ${cells.join(" | ")} |`;
const count = (value: number) => value.toLocaleString("en-US");

const KINDS = ["Overclocked", "Australium", "Cursed"] as const;
const XP_TIMES = [
	1,
	define("CHARGE_MEGA_XP_TIMES"),
	define("CHARGE_CHAOS_XP_TIMES"),
];

/** Charge_KillXp and the assister's half, both cut to whole XP. */
const killXp = (base: number, kind: number, stormy: boolean) => {
	const xp = base * (XP_TIMES[kind] ?? 0);
	const paid = stormy
		? Math.floor((xp * define("CHARGE_STORM_XP_PERCENT")) / 100)
		: xp;
	return [paid, Math.floor(paid / 2)];
};

/** Special robots per thousand on a wave, for a number of defenders. */
const perMille = (wave: number, defenders: number) => {
	const percent = Math.min(
		convar("titan_mvm_charge_chance") +
			(wave - 1) * convar("titan_mvm_charge_step"),
		convar("titan_mvm_charge_max")
	);
	const missing = Math.max(define("SCALE_BASE") - defenders, 0);
	const cut = 1 - (missing * convar("titan_mvm_charge_defenders")) / 100;
	return Math.round(Math.round(percent * 10) * cut);
};

const stormPerMille = (wave: number, defenders: number) =>
	Math.min(
		perMille(wave, defenders) * define("CHARGE_STORM_TIMES"),
		define("CHARGE_STORM_CAP")
	);

const share = (thousandths: number) => `${thousandths / 10}%`;

describe("special robots: what they are", () => {
	const text = section("## Special robots");

	test("health, damage, size and speed of each kind", () => {
		for (const [label, name] of [
			["Health", "g_fChargeHealth"],
			["Damage", "g_fChargeDamage"],
			["Size", "g_fChargeScale"],
		] as const) {
			const factors = perKind(name).slice(1);
			expect(text).toContain(row(label, ...factors.map((f) => `×${f}`)));
		}
		for (const [label, name] of [
			["Fires faster by", "g_fChargeFireRate"],
			["Moves faster by", "g_fChargeMoveSpeed"],
		] as const) {
			const factors = perKind(name).slice(1);
			expect(text).toContain(
				row(label, ...factors.map((f) => `${Math.round((f - 1) * 100)}%`))
			);
		}
	});

	test("the limits of a giant and of the size", () => {
		const words = prose("## Special robots");
		expect(words).toContain(
			`A giant gets at most ${define("CHARGE_MAX_GIANT_HEALTH")} times its health and ${define("CHARGE_MAX_GIANT_DAMAGE")} times its damage.`
		);
		expect(define("CHARGE_MAX_GIANT_SCALE")).toBe(define("CHARGE_MAX_SCALE"));
		expect(words).toContain(
			`No special robot grows past ${define("CHARGE_MAX_SCALE")} times the size of a player`
		);
	});
});

describe("special robots: Cursed powers", () => {
	const text = section("### Cursed powers");
	const words = prose("### Cursed powers");

	test("every power of the plugin has its row, with its numbers", () => {
		const names = found(TRAIT_NAMES)
			.split(",")
			.map((name) => name.trim().replaceAll('"', ""));
		expect(names).toHaveLength(define("TRAIT_TRAITS"));
		const rows = [...text.matchAll(POWER_ROW)].map((match) => match[1]);
		expect(rows).toEqual(["Power", ...names]);

		expect(define("TRAIT_VAMPIRIC_PERCENT")).toBe(50);
		const less = Math.round((1 - define("TRAIT_IRONCLAD_TAKEN")) * 100);
		for (const effect of [
			`Heals by half the damage it deals, at most ${define("TRAIT_VAMPIRIC_HIT_CAP")}% of its full health per hit`,
			`Heals ${define("TRAIT_REGEN_PERCENT")}% of its full health every second`,
			`Takes ${less}% less damage and can't be knocked back`,
			`Blows up ${define("TRAIT_FUSE_SECONDS")} second after it dies`,
			`Can't be hurt for ${define("TRAIT_PULSE_SECONDS")} seconds, every ${define("TRAIT_PULSE_EVERY")} seconds`,
			`Has crits for ${define("TRAIT_KRITZ_SECONDS")} seconds, every ${define("TRAIT_KRITZ_EVERY")} seconds`,
			`Marks you for death for ${define("TRAIT_HEX_SECONDS")} seconds when it hits you`,
		]) {
			expect(text).toContain(`| ${effect} |`);
		}
	});

	test("two different powers, each with the same chance", () => {
		expect(chaos).toContain(
			"Charge_TraitPair(GetRandomInt(0, TRAIT_TRAITS - 1), GetRandomInt(0, TRAIT_TRAITS - 2))"
		);
		const powers = define("TRAIT_TRAITS");
		expect(words).toContain(
			`gets two different powers out of these ${powers}. Each has the same chance, so 1 in ${powers / 2} Cursed robots`
		);
	});

	test("the Volatile blast", () => {
		const radius = convar("titan_mvm_charge_volatile_radius");
		// 1 metre is 52.49 units.
		expect(words).toContain(
			`reaches ${radius} units, about ${Math.round(radius / 52.49)} metres`
		);
		expect(pure).toContain("centre * (1.0 - 0.5 * distance / radius)");
		expect(words).toContain(
			`it deals ${convar("titan_mvm_charge_volatile")}% of the robot's full health, at the edge half of that, and never more than ${convar("titan_mvm_charge_volatile_cap")}% of your own full health`
		);
	});
});

describe("special robots: where they come", () => {
	const text = section("### Where they come");
	const words = prose("### Where they come");

	test("they are switched on", () => {
		for (const name of ["charge", "charge_chaos", "guest", "storm"]) {
			expect(convar(`titan_mvm_${name}`)).toBe(1);
		}
	});

	test("no server config in the repo changes the numbers", () => {
		const files = [...new Glob("**/*.cfg").scanSync(GAME)];
		expect(files.length).toBeGreaterThan(0);
		const changed = files.filter((file) =>
			OUR_CONVARS.test(readFileSync(join(GAME, file), "utf8"))
		);
		expect(changed).toEqual([]);
	});

	test("the kinds, Mann vs. Machine and normal servers side by side", () => {
		const over = define("CHARGE_OVER_SHARE");
		const mega = define("CHARGE_MEGA_SHARE");
		const gold = convar("titan_mvm_guest_australium");
		const cursed = convar("titan_mvm_guest_cursed");
		const mix = [
			[over, 100 - gold - cursed],
			[mega, gold],
			[100 - over - mega, cursed],
		];
		for (const [kind, name] of KINDS.entries()) {
			const cells = (mix[kind] ?? []).map((percent) => `${percent}%`);
			expect(text).toContain(row(name, ...cells));
		}
		const minutes = convar("titan_mvm_guest_interval") / 60;
		expect(text).toContain(
			row(
				"How often",
				`${convar("titan_mvm_charge_chance")}% to ${convar("titan_mvm_charge_max")}% of the robots, by wave`,
				`About ${minutes} minutes after the last one left`
			)
		);
		expect(text).toContain(
			row(
				"XP limit per map",
				convar("titan_mvm_charge_xp_cap"),
				convar("titan_mvm_guest_xp_cap")
			)
		);
	});

	test("never on Machine Attacks maps or in Chaos mode", () => {
		expect(charge).toContain(
			'return g_cvCharge.BoolValue && Mvm_MapContains("mvm_") && !Mvm_IsSpecial() && Mvm_Playing() && !g_bChaosOn;'
		);
		const special = IS_SPECIAL.exec(mvm("globals"))?.[1];
		expect(special).toBe(
			'Mvm_MapContains("mvm_ma_") || Mvm_MapContains("mvm_adventure_of_30wave") || Mvm_MapContains("mvm_l6f")'
		);
		expect(words).toContain(
			"They never come on [Machine Attacks](/docs/servers/game-modes#machine-attacks) maps."
		);
		expect(words).toContain(
			"not on `mvm_adventure_of_30wave` and `mvm_l6f`. There are none while Chaos mode (`!chaos`) is on."
		);
		expect(doc("servers/game-modes.mdx")).toContain(
			"and Overcharge Storms never come here."
		);
	});

	test("the share by wave and defenders", () => {
		const base = define("SCALE_BASE");
		const teams = [base, 4, 2, 1];
		const first = convar("titan_mvm_charge_chance");
		const step = convar("titan_mvm_charge_step");
		const most = convar("titan_mvm_charge_max");
		const full = 1 + Math.ceil((most - first) / step);
		expect(text).toContain(
			row("Share of the robots", `${base} or more defenders`, 4, 2, 1)
		);
		for (const [label, wave] of [
			["Wave 1", 1],
			["Wave 5", 5],
			[`Wave ${full} and later`, full],
		] as const) {
			const cells = teams.map((team) => share(perMille(wave, team)));
			expect(text).toContain(row(label, ...cells));
		}
		expect(words).toContain(
			`That is ${step} points more each wave, and ${convar("titan_mvm_charge_defenders")}% less for each defender below ${base}.`
		);
	});

	test("when one joins a normal server", () => {
		const slots = define("VISITOR_FREE_SLOTS") + 1;
		expect(guest).toContain(
			"MaxClients - GetClientCount(false) <= VISITOR_FREE_SLOTS"
		);
		expect(words).toContain(
			`with at least ${convar("titan_mvm_guest_min_humans")} players in the teams and at least ${slots} free slots`
		);
		expect(words).toContain(
			`comes about ${convar("titan_mvm_guest_interval") / 60} minutes after the map starts`
		);
		expect(convar("titan_mvm_guest_seconds")).toBe(150);
		expect(words).toContain("It leaves after 2 and a half minutes");
	});

	test("its health on a normal server", () => {
		expect(pure).toContain("float(base + perHuman * players)");
		const [, over = 0, gold = 0, cursed = 0] = perKind("g_fChargeHealth");
		expect(cursed).toBe(gold);
		for (const players of [4, 12, 24]) {
			const base =
				convar("titan_mvm_guest_health") +
				convar("titan_mvm_guest_health_player") * players;
			const cells = [over, gold].map((f) => count(Math.ceil(base * f)));
			expect(text).toContain(row(`${players} players`, ...cells));
		}
		expect(words).toContain(
			`On x1000 it has ${convar("titan_mvm_guest_x1000")} times as much.`
		);
	});
});

/** The XP rows of both places, for a kill and an assist. */
const xpRows = (stormy: boolean) =>
	KINDS.map((name, kind) =>
		row(
			name,
			...killXp(convar("titan_mvm_charge_xp"), kind, stormy),
			...killXp(convar("titan_mvm_guest_xp"), kind, stormy)
		)
	);

describe("special robots: XP", () => {
	test("for a kill and an assist, and the limits", () => {
		expect(charge).toContain('Charge_Pay(assister, xp / 2, "giantAssist")');
		expect(guest).toContain('Visitor_Pay(assister, xp / 2, "giantAssist")');
		const text = section("### XP for special robots");
		for (const line of xpRows(false)) {
			expect(text).toContain(line);
		}
		expect(prose("### XP for special robots")).toContain(
			`${convar("titan_mvm_charge_xp_cap")} XP per map in Mann vs. Machine, ${convar("titan_mvm_guest_xp_cap")} XP per map on normal servers`
		);
	});
});

describe("Overcharge Storm", () => {
	const text = section("## Overcharge Storm");
	const words = prose("## Overcharge Storm");

	test("how often and how long, as the site plans them", () => {
		const { minutes, perDay } = DEFAULT_STORM_SETTINGS;
		expect(words).toContain(
			`About ${perDay} times a day, an Overcharge Storm hits every server at the same moment, for ${minutes} minutes.`
		);
		expect(words).toContain(`Chat says it ${STORM_NOTICE_MINUTES} minutes`);
	});

	test("what comes, and where", () => {
		expect(text).toContain(
			row(
				"What comes",
				`${define("CHARGE_STORM_TIMES")} times the share of special robots, at most ${share(define("CHARGE_STORM_CAP"))}`,
				`A new special robot every ${convar("titan_mvm_guest_storm_wait")} seconds, up to ${convar("titan_mvm_guest_most")} at once`
			)
		);
		expect(text).toContain(
			row(
				"Where",
				"The maps with special robots",
				`The maps with special robots, with at least ${convar("titan_mvm_guest_min_humans")} players in the teams`
			)
		);
	});

	test("the wave from which the share is at its limit", () => {
		const cap = define("CHARGE_STORM_CAP");
		const base = define("SCALE_BASE");
		let wave = 1;
		while (wave < 100 && stormPerMille(wave, base) < cap) {
			wave += 1;
		}
		expect(words).toContain(
			`With ${base} or more defenders, the share reaches ${share(cap)} from wave ${wave}.`
		);
	});

	test("the kinds and the XP", () => {
		const over = define("CHARGE_STORM_OVER_SHARE");
		const mega = define("CHARGE_STORM_MEGA_SHARE");
		expect(guest).toContain("burst ? Charge_ForRoll(roll, true, Trait_On())");
		expect(words).toContain(
			`the same mix: ${over}% Overclocked, ${mega}% Australium and ${100 - over - mega}% Cursed.`
		);
		expect(words).toContain(
			`${define("CHARGE_STORM_XP_PERCENT") / 100} times the XP`
		);
		for (const line of xpRows(true)) {
			expect(text).toContain(line);
		}
	});
});
