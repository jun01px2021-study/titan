// What the hub map configs set and leave behind, replayed by map-cfg-loader.ts.
// `bun run game:test`.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
	ALL,
	CYCLE_RE,
	configsFor,
	cycleMaps,
	DB_PLUGIN,
	DODGEBALL,
	engineCvars,
	exec,
	FF2,
	FF2_PLUGIN,
	isEngineCvar,
	LINE_RE,
	lines,
	play,
	ROOT,
	type Server,
	SF2_PLUGIN,
	tokens,
	X1000,
	X1000_PLUGIN,
} from "./map-cfg-loader";

/** The start of a classic zombie map's name: zm_ or zom_. */
const CLASSIC_ZOMBIE = /^zo?m_/u;

/** The maps of one group of the map rotation. */
function groupMaps(group: string): string[] {
	const cycle = readFileSync(
		join(ROOT, "game/custom/hub/umc_mapcycle.txt"),
		"utf8"
	);
	const body = cycle.split(`\n    "${group}"`)[1]?.split("\n    }")[0] ?? "";
	return body.split(LINE_RE).flatMap((line) => {
		const { map, display } = CYCLE_RE.exec(line)?.groups ?? {};
		return map ? [display ?? map] : [];
	});
}

describe("hub map-cfg: x1000, Freak Fortress and Dodgeball (issue #40)", () => {
	test("each mode is found from its map prefix", () => {
		expect(configsFor(X1000)).toContain("x1000/ctf_2fort.cfg");
		expect(configsFor(FF2)).toEqual(["freakfortress/vsh_.cfg"]);
		expect(configsFor("ff2_example_map")).toEqual(["freakfortress/ff2_.cfg"]);
		expect(configsFor(DODGEBALL)).toEqual(["dodgeball/tfdb_.cfg"]);
	});

	test("vsh_dr_ maps run Deathrun only, never Freak Fortress first (#708)", () => {
		expect(configsFor("vsh_dr_bank_v13")).toEqual(["deathrun/vsh_dr_.cfg"]);
		const s = play("vsh_dr_bank_v13");
		expect(s.plugins.has(FF2_PLUGIN)).toBe(false);
		expect(s.plugins.has("disabled/deathrun/deathrun")).toBe(true);
	});

	test("x1000 -> Freak Fortress: x1000 off, its cvars back, FF2 on", () => {
		const s = play(X1000, FF2);
		expect(s.plugins.has(X1000_PLUGIN)).toBe(false);
		expect(s.plugins.has(FF2_PLUGIN)).toBe(true);
		expect(s.plugins.has(DB_PLUGIN)).toBe(false);
		expect(s.cvars.get("sv_airaccelerate")).toBe("10");
		expect(s.cvars.get("tf_grapplinghook_enable")).toBe("0");
		expect(s.cvars.get("tf_bot_quota")).toBe("2");
		expect(s.cvars.get("mp_timelimit")).toBe("60");
		expect(s.cvars.get("tf_arena_round_time")).toBe("450");
	});

	test("Freak Fortress -> Dodgeball: FF2 off, its round time and team names back", () => {
		const s = play(X1000, FF2, DODGEBALL);
		expect(s.plugins.has(X1000_PLUGIN)).toBe(false);
		expect(s.plugins.has(FF2_PLUGIN)).toBe(false);
		expect(s.plugins.has(DB_PLUGIN)).toBe(true);
		expect(s.cvars.get("tf_arena_round_time")).toBe("0");
		expect(s.cvars.get("mp_tournament_blueteamname")).toBe("BLU");
		expect(s.cvars.get("sv_airaccelerate")).toBe("10");
	});

	test("Dodgeball -> x1000: x1000 back on with its own cvars", () => {
		const s = play(X1000, FF2, DODGEBALL, X1000);
		expect(s.plugins.has(X1000_PLUGIN)).toBe(true);
		expect(s.plugins.has(FF2_PLUGIN)).toBe(false);
		expect(s.plugins.has(DB_PLUGIN)).toBe(false);
		expect(s.cvars.get("sv_airaccelerate")).toBe("150");
		expect(s.cvars.get("tf_grapplinghook_enable")).toBe("1");
		expect(s.cvars.get("tf_bot_quota")).toBe("10");
	});

	test("Slender Fortress (#43): every voted slender_ map loads SF2 with a boss pack that exists, the next mode unloads it", () => {
		const packs = readFileSync(
			join(ROOT, "game/tf/addons/sourcemod/configs/sf2/profiles_packs.cfg"),
			"utf8"
		);
		const slender = cycleMaps().filter((map) => map.startsWith("slender_"));
		expect(slender.length).toBeGreaterThan(20);
		for (const map of slender) {
			const s = play(X1000, map);
			expect(s.plugins.has(SF2_PLUGIN)).toBe(true);
			expect(s.plugins.has(X1000_PLUGIN)).toBe(false);
			const pack = s.cvars.get("sf2_boss_profile_pack");
			if (pack) {
				expect(packs).toContain(`"${pack}"`);
			}
			expect(play(map, X1000).plugins.has(SF2_PLUGIN)).toBe(false);
		}
		expect(
			play("slender_newfnaf3_b2_demonhamster").cvars.get(
				"sf2_boss_profile_pack"
			)
		).toBe("fnaf");
	});

	test("Zombie Mod (#110): every voted map runs it alone, the next mode unloads it", () => {
		const ZOMBIE = "disabled/zombiemod";
		const cycle = readFileSync(
			join(ROOT, "game/custom/hub/umc_mapcycle.txt"),
			"utf8"
		);
		const group = cycle.split('"Zombie Mod"')[1]?.split("\n    }")[0] ?? "";
		const voted = [...group.matchAll(/"((?:cp|zm|zom)_\w+)" \{/gu)].map(
			(m) => m[1]
		);
		expect(voted.length).toBeGreaterThan(5);
		for (const map of voted) {
			const file = CLASSIC_ZOMBIE.exec(map ?? "")?.[0] ?? map;
			expect(configsFor(map ?? "")).toEqual([`zombiemod/${file}.cfg`]);
			const s = play(X1000, map ?? "");
			expect(s.plugins.has(ZOMBIE)).toBe(true);
			expect(s.plugins.has(X1000_PLUGIN)).toBe(false);
			// titan-cosmetics and titan-law read the mode from this name.
			expect(s.cvars.get("sm_servertype")).toBe("Zombie Mod");
			const next = play(map ?? "", X1000);
			expect(next.plugins.has(ZOMBIE)).toBe(false);
			expect(next.cvars.get("mp_tournament_redteamname")).toBe("RED");
		}
		const own = ALL.filter(
			(rel) => rel.startsWith("zombiemod/") && !rel.includes("load_")
		);
		// zm_.cfg and zom_.cfg, and one for each of TF2's own maps
		expect(own.length).toBe(
			voted.filter((map) => map?.startsWith("cp_")).length + 2
		);
	});

	test("x1000 / x10 mode cvars are on only with their plugin (they outlive it)", () => {
		expect(play(DODGEBALL, X1000).cvars.get("tf2x1000_enabled")).toBe("1");
		const ff2 = play(X1000, FF2);
		expect(ff2.cvars.get("tf2x1000_enabled")).toBe("0");
		expect(ff2.cvars.get("tf2x10_enabled")).toBe("1");
		const db = play(X1000, FF2, DODGEBALL);
		expect(db.cvars.get("tf2x1000_enabled")).toBe("0");
		expect(db.cvars.get("tf2x10_enabled")).toBe("0");
		const vsh = play(FF2, "vsh_distillery");
		expect(vsh.plugins.has("disabled/tf2x10")).toBe(false);
		expect(vsh.cvars.get("tf2x10_enabled")).toBe("0");
	});

	test("every engine cvar a map config sets is reset by unload_gamemodes.cfg", () => {
		const reset = play().cvars;
		exec({ cvars: reset, plugins: new Set() }, "unload_gamemodes.cfg");
		const missing = new Set<string>();
		for (const rel of ALL) {
			const s: Server = { cvars: new Map(), plugins: new Set() };
			exec(s, rel);
			for (const name of s.cvars.keys()) {
				if (isEngineCvar(name) && !reset.has(name)) {
					missing.add(`${name} (${rel})`);
				}
			}
		}
		expect([...missing].sort()).toEqual([]);
	});

	test("after any mode, x1000, Freak Fortress and Dodgeball maps start as on a fresh server", () => {
		const before = new Map<string, string>();
		for (const map of cycleMaps()) {
			before.set(configsFor(map).join(" "), map);
		}
		const leaks: string[] = [];
		for (const target of [X1000, FF2, DODGEBALL]) {
			const fresh = play(target);
			for (const prev of before.values()) {
				const s = play(prev, target);
				if (
					JSON.stringify(engineCvars(s)) !== JSON.stringify(engineCvars(fresh))
				) {
					leaks.push(`cvars: ${prev} -> ${target}`);
				}
				const extra = [...s.plugins].filter((p) => !fresh.plugins.has(p));
				if (extra.length) {
					leaks.push(`plugins: ${prev} -> ${target}: ${extra.join(", ")}`);
				}
			}
		}
		expect(leaks).toEqual([]);
	});
});

describe("hub map-cfg: VScript modes keep the old mode plugins off", () => {
	const GUNGAME = "disabled/gungame/tfgungame";
	const HUNTED = "disabled/hunted/hunted";
	const ROYALE = "disabled/royale/royale";

	test("Gun Game: VScript gg_ maps run without the plugin, the plugin maps keep it", () => {
		const vscript = play("gg_badworks_v18");
		expect(vscript.plugins.has(GUNGAME)).toBe(false);
		expect(vscript.cvars.get("sm_servertype")).toBe("Gun Game");
		const plugin = play("gg_badworks_v18", "gg_2fort_a3");
		expect(plugin.plugins.has(GUNGAME)).toBe(true);
		expect(play("gg_2fort_a3", "gg_hydro_v18").plugins.has(GUNGAME)).toBe(
			false
		);
	});

	test("Mobster VIP: vip_ maps run without The Hunted's plugin, The Hunted keeps it", () => {
		const mobster = play("vip_vineyard_rc1l");
		expect(mobster.plugins.has(HUNTED)).toBe(false);
		expect(mobster.cvars.get("sm_servertype")).toBe("Mobster VIP");
		for (const map of ["vip_hunted_043", "vip_tfc_hunted"]) {
			const hunted = play(map);
			expect(hunted.plugins.has(HUNTED)).toBe(true);
			expect(hunted.cvars.get("sm_servertype")).toBe("The Hunted");
		}
		expect(play("vip_hunted_043", "vip_idol_b13l").plugins.has(HUNTED)).toBe(
			false
		);
	});

	test("Battle Royale BigCity runs without the Fortress Royale plugin", () => {
		const br = play("br_bigcity_royale_v5");
		expect(br.plugins.has(ROYALE)).toBe(false);
		expect(br.cvars.get("sm_servertype")).toBe("Battle Royale");
	});

	test("Crypto Forest has none of the trade map extras", () => {
		const crypto = play("crypto_forest_a2");
		expect(configsFor("crypto_forest_a2")).toEqual(["chill/crypto_.cfg"]);
		// Loaded on every map.
		const always = ["disabled/qswf", "disabled/tf_econ_data"];
		expect([...crypto.plugins].filter((p) => !always.includes(p))).toEqual([]);
		expect(crypto.cvars.get("sm_servertype")).toBe("Hangout");
	});
});

describe("hub map-cfg: Sandbox loads its build menu (issue #970)", () => {
	const AIO = "disabled/sandbox/TF2Sandbox-AIO";
	const NO_UPDATER = "disabled/sandbox-noupdater";
	const at = (rel: string, cmd: string) =>
		lines(rel).findIndex((line) => tokens(line.trim()).join(" ") === cmd);

	test("the Updater stand-in loads before TF2Sandbox-AIO and unloads after it", () => {
		const load = "sandbox/gm_.cfg";
		const stub = at(load, `sm plugins load ${NO_UPDATER}`);
		expect(stub).toBeGreaterThanOrEqual(0);
		expect(stub).toBeLessThan(at(load, `sm plugins load ${AIO}`));
		const unload = "unload_gamemodes.cfg";
		const aio = at(unload, `sm plugins unload ${AIO}`);
		expect(aio).toBeGreaterThanOrEqual(0);
		expect(at(unload, `sm plugins unload ${NO_UPDATER}`)).toBeGreaterThan(aio);
	});

	test("Sandbox maps load both; the next map has neither", () => {
		for (const map of [
			"gm_worldwide_tf2_v2",
			"gm_tropics_v3b",
			"pk_bigcity_tf",
		]) {
			const s = play(map);
			expect(s.plugins.has(NO_UPDATER)).toBe(true);
			expect(s.plugins.has(AIO)).toBe(true);
			const next = play(map, X1000);
			expect(next.plugins.has(NO_UPDATER)).toBe(false);
			expect(next.plugins.has(AIO)).toBe(false);
		}
	});
});

describe("hub map-cfg: mode plugins load after what they need (issue #593)", () => {
	const NOOP = "disabled/steamtools-noop";
	const GUN = "disabled/portalmod_gun";
	const at = (rel: string, cmd: string) =>
		lines(rel).findIndex((line) => tokens(line.trim()).join(" ") === cmd);
	const before = (rel: string, first: string, then: string) => {
		const a = at(rel, first);
		expect(a).toBeGreaterThanOrEqual(0);
		expect(a).toBeLessThan(at(rel, then));
	};

	test("the SteamTools stand-in loads before the portal gun, unloads after", () => {
		before(
			"chill/trade_.cfg",
			`sm plugins load ${NOOP}`,
			`sm plugins load ${GUN}`
		);
		before(
			"unload_gamemodes.cfg",
			`sm plugins unload ${GUN}`,
			`sm plugins unload ${NOOP}`
		);
		const map = "ach_villains_city_day_v3";
		const s = play(map);
		expect(s.plugins.has(NOOP)).toBe(true);
		expect(s.plugins.has(GUN)).toBe(true);
		expect(play(map, X1000).plugins.has(NOOP)).toBe(false);
	});

	test("jse_tracker loads before the jump plugins that need it", () => {
		for (const p of ["jse_scoreboard", "jse_teleport"]) {
			before(
				"jump/jump_.cfg",
				"sm plugins load disabled/jump/jse_tracker",
				`sm plugins load disabled/jump/${p}`
			);
		}
	});

	test("Gun Game loads tf_econ_data first", () => {
		before(
			"gungame/tfgungame.cfg",
			"sm plugins load disabled/tf_econ_data",
			"sm plugins load disabled/gungame/tfgungame"
		);
	});
});

describe("hub map-cfg: a map's own file ends what the mode before it left on (#2361 to #2364)", () => {
	const CLASS_WARS = "disabled/classwars/classwars";
	const TANK = "disabled/stopthattank/tank";

	test("x1000 payload race maps run x1000 only (#2361)", () => {
		const maps = groupMaps("x1000").filter((map) => map.startsWith("plr_"));
		expect(maps.length).toBeGreaterThan(2);
		const base = play(X1000);
		for (const map of maps) {
			const s = play(map);
			expect(s.plugins.has(X1000_PLUGIN)).toBe(true);
			expect(s.plugins.has(TANK)).toBe(false);
			expect([...s.plugins].filter((p) => !base.plugins.has(p))).toEqual([]);
		}
	});

	test("Prop Hunt maps keep their team names and 60 seconds to hide (#2362)", () => {
		const maps = groupMaps("Prop Hunt");
		expect(maps.length).toBeGreaterThan(10);
		for (const map of maps) {
			const s = play(X1000, map);
			expect(s.cvars.get("sm_servertype")).toBe("Prop Hunt");
			expect(s.cvars.get("mp_tournament_blueteamname")).toBe("HUNTERS");
			expect(s.cvars.get("mp_tournament_redteamname")).toBe("PROPS");
			expect(s.cvars.get("mp_waitingforplayers_time")).toBe("60");
			expect(s.plugins.has(CLASS_WARS)).toBe(false);
		}
	});

	test("The Hidden's maps wait 60 seconds for players (#2362)", () => {
		for (const map of groupMaps("The Hidden")) {
			const s = play(X1000, map);
			expect(s.cvars.get("sm_servertype")).toBe("The Hidden");
			expect(s.cvars.get("mp_waitingforplayers_time")).toBe("60");
			expect(s.plugins.has(CLASS_WARS)).toBe(false);
		}
	});

	test("the arena maps of Minigames and MW2 do not run Class Wars (#2363)", () => {
		for (const [map, mode] of [
			["arena_carfall", "Minigames"],
			["arena_nuketown", "Minigames"],
			["arena_tankwar", "Minigames"],
			["arena_mw2_highrise", "MW2"],
		] as const) {
			const real = cycleMaps().find((name) => name.startsWith(map));
			expect(real).toBeDefined();
			const s = play(X1000, real ?? "");
			expect(s.cvars.get("sm_servertype")).toBe(mode);
			expect(s.plugins.has(CLASS_WARS)).toBe(false);
		}
	});

	test("Official VSH maps run without the parts of Freak Fortress (#2363)", () => {
		for (const map of groupMaps("Official VS Saxton Hale")) {
			const s = play(FF2, map);
			expect(s.plugins.has(FF2_PLUGIN)).toBe(false);
			expect(
				[...s.plugins].filter((p) =>
					p.startsWith("disabled/freakfortress/ff2r_")
				)
			).toEqual([]);
			expect(s.cvars.get("tf_arena_round_time")).toBe("450");
		}
	});

	test("ctf_minetest runs Fort Wars, and no list has a map that runs another mode (#2364)", () => {
		const s = play(X1000, "ctf_minetest");
		expect(s.cvars.get("sm_servertype")).toBe("Fort Wars");
		expect(s.plugins.has("disabled/fortwars/fortwars")).toBe(true);
		expect([...s.plugins].filter((p) => p.includes("mannvsmann"))).toEqual([]);
		for (const group of ["Fort Wars", "Mann vs Mann", "Stop That Tank"]) {
			for (const map of groupMaps(group)) {
				expect(`${map}: ${play(map).cvars.get("sm_servertype")}`).toBe(
					`${map}: ${group}`
				);
			}
		}
	});
});
