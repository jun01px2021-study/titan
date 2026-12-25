// Consumables, weapon kits and blueprints on the Inventory page, and the Idle
// server on the Servers page: every number is read from the contracts, the
// items the server sells and the game plugins. Pure: no database.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { BLUEPRINT_ITEMS } from "@hype/contracts/blueprint-items";
import { MVM_ONLY_ITEMS } from "@hype/contracts/item-modes";
import {
	DURABILITY_LIMIT_PERCENT,
	REINFORCE_PERCENT,
	REPAIR_RESULTS,
	repairChances,
	WEAPON_KITS,
} from "@hype/contracts/weapon-kits";
import {
	CONSUMABLE_SLOT_IDS,
	FARM_PERK_RULES,
	SPELL_SESSION_GRACE_SECONDS,
} from "@hype/game-contract";
import { givesRandomItem } from "@/services/commerce/random-items";
import { deliverableItems } from "@/services/inventory/released-items";
import { doc } from "@/testing/docs";

const ROOT = join(import.meta.dir, "../../..");
const read = (path: string) =>
	readFileSync(join(ROOT, path), "utf8").replaceAll("\r\n", "\n");
const scripting = (path: string) =>
	read(`game/tf/addons/sourcemod/scripting/${path}`);
const consumables = (file: string) => scripting(`titan-consumables/${file}.sp`);

const inventory = doc("economy/inventory.mdx");
const servers = doc("servers/index.mdx");

const SPACES = /\s+/gu;
const NUMERAL = /^(Legend Egg|Be Legend) [IV]+$/u;
const GIANT_WAITS = /s_iGiantWait\[GIANT_KINDS\] = \{ (\d+), (\d+), (\d+) \}/u;
const FARM_RATES = /g_iFarmRates\[\] = \{ ([^}]+) \}/u;
const FARM_MINUTES = /g_iFarmMinutes\[\] = \{ ([^}]+) \}/u;
const FARM_WARN = /#define FARM_WARN\s+(\d+)/u;
const BOTS = /\{ "tf_bot_quota", "(\d+)" \}/u;
const TARGET_HEALTH = /SetEntityHealth\(client, (\d+)\)/u;

/** From one heading up to the next one of its level or higher. */
const section = (page: string, heading: string) => {
	const start = page.indexOf(`\n${heading}\n`);
	if (start === -1) {
		throw new Error(`No heading "${heading}"`);
	}
	const level = heading.split(" ", 1)[0]?.length ?? 1;
	const rest = page.slice(start + heading.length + 2);
	const end = rest.search(new RegExp(`^#{1,${level}} `, "mu"));
	return end === -1 ? rest : rest.slice(0, end);
};
/** As running text, so a line break never hides a sentence. */
const words = (text: string) => text.replaceAll(SPACES, " ");
const num = (value: number) => value.toLocaleString("en-US");

const found = (pattern: RegExp, source: string): string => {
	const value = pattern.exec(source)?.[1];
	if (value === undefined) {
		throw new Error(`Not in the plugin any more: ${pattern}`);
	}
	return value;
};
const convar = (name: string, source: string) =>
	Number(
		found(new RegExp(`CreateConVar\\("${name}", "([\\d.]+)"`, "u"), source)
	);
const define = (name: string, source: string) =>
	Number(found(new RegExp(`^#define ${name}\\s+([\\d.]+)`, "mu"), source));
const numbers = (list: string) => list.split(",").map(Number);

/** The page writes the seven of a kind as "**Legend Egg I** to **VII**". */
const written = (name: string) => name.replace(NUMERAL, "$1 I** to **VII");

const items = deliverableItems();
const uses = section(inventory, "## Consumables");

describe("weapon kits and blueprints", () => {
	test("the chances and results of a repair", () => {
		const repair = section(inventory, "### Repairing a weapon");
		for (const { chance, outcome } of repairChances("Rare")) {
			expect(repair).toContain(
				`| ${REPAIR_RESULTS[outcome].label} | ${chance}% |`
			);
		}
		expect(repair).toContain(
			`Repaired to ${REPAIR_RESULTS.masterwork.percent}%`
		);
		for (const outcome of ["success", "poor"] as const) {
			expect(repair).toContain(
				`| +${REPAIR_RESULTS[outcome].percent}% of the full durability |`
			);
		}
		const failed = (rarity: string) =>
			repairChances(rarity).find(({ outcome }) => outcome === "failed")?.chance;
		expect(words(repair)).toContain(
			`${failed("Mythic")}% for Mythic and ${failed("Exotic")}% for Exotic`
		);
	});

	test("what a reinforcement adds", () => {
		expect(words(section(inventory, "### Reinforcing a weapon"))).toContain(
			`adds ${REINFORCE_PERCENT}% on top of a custom weapon's full durability, up to ${DURABILITY_LIMIT_PERCENT}%`
		);
	});

	test("every blueprint, what it takes and what it makes", () => {
		const blueprints = section(inventory, "### Blueprints");
		for (const { kit, kits, name, quality, weapons } of BLUEPRINT_ITEMS) {
			const made = `${kits} ${WEAPON_KITS[kit].type}${kits === 1 ? "" : "s"}`;
			expect(blueprints).toContain(
				`| ${name} | ${quality} | ${weapons} | ${made} |`
			);
		}
	});

	test("both kits are in the list of tools", () => {
		for (const { type } of Object.values(WEAPON_KITS)) {
			expect(inventory).toContain(`[${type}](#`);
		}
	});
});

describe("consumables", () => {
	test("every consumable the game can deliver is in the table", () => {
		for (const { name } of items) {
			expect(uses).toContain(`**${written(name)}**`);
		}
	});

	test("the rows of one mode hold the items of that mode only", () => {
		const rowOf = (start: string) =>
			uses
				.split("\n")
				.filter((line) => line.startsWith(`| ${start} |`))
				.join("");
		const mvm = new Set<string>(MVM_ONLY_ITEMS.map((i) => i.function));
		for (const item of items) {
			const name = `**${written(item.name)}**`;
			expect(rowOf("MvM only").includes(name)).toBe(mvm.has(item.function));
			expect(rowOf("Servers with RTD only").includes(name)).toBe(
				item.description.includes("Only on servers that run RTD")
			);
		}
	});

	test("the ones the shop never sells", () => {
		const how = words(uses);
		const start = how.indexOf("Items that lead to a random item");
		const text = how.slice(start, how.indexOf("You find those", start));
		const unsold = items.filter((i) => givesRandomItem(i) || i.price === 0);
		let rest = text;
		for (const { name } of unsold) {
			const short = name.replace(NUMERAL, "$1");
			expect(text).toContain(short);
			rest = rest.replaceAll(short, "");
		}
		for (const { name } of items.filter((i) => !unsold.includes(i))) {
			expect(rest).not.toContain(name);
		}
	});

	test("slots and Halloween spells", () => {
		const slots = CONSUMABLE_SLOT_IDS.length;
		expect(define("CONS_SLOTS", consumables("globals"))).toBe(slots);
		expect(uses).toContain(`Put up to **${slots}** of them`);
		expect(uses).toContain(`\`!c 1\` to \`!c ${slots}\``);
		expect(words(uses)).toContain(
			`off our servers for **${SPELL_SESSION_GRACE_SECONDS / 60} minutes**`
		);
	});

	test("the share and the minimum of every cash pack", () => {
		const plugin = consumables("globals");
		for (const [size, name] of [
			["standard", "MvM Cash Pack"],
			["large", "MvM Cash Crate"],
			["huge", "MvM Cash Cart"],
			["jackpot", "MvM Cash Trolley"],
		]) {
			const share = convar(`titan_cashpack_${size}_share`, plugin) * 100;
			const least = convar(`titan_cashpack_${size}_min`, plugin);
			expect(uses).toContain(`| ${name} | ${share}% | ${num(least)} |`);
		}
	});

	test("the waiting times of the plugin", () => {
		const globals = consumables("globals");
		const cooldown = (name: string) =>
			convar(`titan_consumables_${name}_cooldown`, globals);
		const storm = consumables("conjure_storm");
		const [, titan, hulk] = (GIANT_WAITS.exec(consumables("giant")) ?? [])
			.slice(1)
			.map(Number);
		const waits: [string, number | undefined][] = [
			["Team Criticals", define("TEAMCRITS_COOLDOWN", consumables("luck"))],
			["Chain Lightning", define("CHAINLIGHTNING_COOLDOWN", storm)],
			["Chat Megaphone", cooldown("megaphone")],
			["Zombie Horde Egg", cooldown("zombiehorde")],
			["Meteor Shower", define("METEORSHOWER_COOLDOWN", storm)],
			[
				"Black Hole",
				define("BLACKHOLE_COOLDOWN", consumables("trick_blackhole")),
			],
			["Royal Titan", titan],
			["Moon Boots", define("MOONBOOTS_COOLDOWN", consumables("moonboots"))],
			[
				"Spin the Wheel",
				define("SPINWHEEL_COOLDOWN", consumables("spinwheel")),
			],
			["Royal Delivery", define("DELIVERY_COOLDOWN", consumables("spectacle"))],
			["Medal Shower", cooldown("medalshower")],
			["Crumpkin Patch", cooldown("crumpkinpatch")],
			["Piñata", cooldown("pinata")],
			["Duck Rain", define("DUCKRAIN_COOLDOWN", consumables("duckrain"))],
			["Hot Potato", cooldown("hotpotato")],
			["Simon Says", cooldown("simon")],
			["Conga Line", cooldown("congaline")],
			["Trivia Blitz", cooldown("triviablitz")],
			["Bounty Balloon", cooldown("bountyballoon")],
			["Bot Spawner", define("BOTSPAWNER_COOLDOWN", consumables("botspawner"))],
			["Horsemann Egg", define("HORSEMANN_COOLDOWN", consumables("horsemann"))],
			["Saxton Hale Egg", define("SAXTON_COOLDOWN", consumables("saxton"))],
			[
				'every "Be the" and "Be Legend" item',
				define("PLAYERBOSS_COOLDOWN", consumables("playerboss")),
			],
			["Deflator", cooldown("deflator")],
			["Mega Hulk", hulk],
			["Nuke, Dud Nuke and Armageddon together", cooldown("nuke")],
			[
				"Chaos RTD, Same RTD, Necro Smash Everyone and Grand Finale together",
				cooldown("rtdall"),
			],
			[
				"Fireworks Show",
				define(
					"TITAN_FIREWORKS_WAIT",
					scripting("include/titan/common/fireworks.inc")
				),
			],
		];
		const rows = section(inventory, "### Waiting times").split("\n");
		const missing = waits.filter(([name, seconds]) => {
			const minutes = Number(seconds) / 60;
			const start = `| ${minutes} minute${minutes === 1 ? "" : "s"} |`;
			return !rows.some(
				(line) => line.startsWith(start) && line.includes(name)
			);
		});
		expect(missing).toEqual([]);
		const egg = convar(
			"titan_legends_egg_cooldown",
			scripting("titan-legends/egg.sp")
		);
		expect(words(uses)).toContain(
			`After a Legend Egg only **you** wait: ${egg / 60} minutes`
		);
	});
});

describe("the Idle server", () => {
	const idle = words(section(servers, "## The Idle server"));
	const perks = section(servers, "### Farm perks");
	const farm = read("game/server/plugins/achievement_strange/farm_pure.sp");

	test("its maps, its bots and the health of a target", () => {
		const maps = read("game/server/rotations/idle.txt")
			.split("\n")
			.map((line) => line.trim())
			.filter((line) => line !== "" && !line.startsWith("//"));
		const rows = section(servers, "## The Idle server")
			.split("\n")
			.filter((line) => line.startsWith("| `"))
			.map((line) => line.split("`")[1]);
		expect(rows).toEqual(maps);
		expect(rows[0]).toBe("achievement_engineer");
		const settings = scripting("titan-server/idle.sp");
		expect(settings).toContain('{ "mp_timelimit", "0" }');
		expect(settings).toContain('{ "tf_bot_quota_mode", "fill" }');
		const bots = found(BOTS, settings);
		expect(idle).toContain(`Bots fill the match up to **${bots}**`);
		const health = found(
			TARGET_HEALTH,
			read("game/server/plugins/achievement_strange/idle.sp")
		);
		expect(idle).toContain(`in the enemy spawn with **${health}** health`);
	});

	test("only a vote changes its map", () => {
		expect(idle).toContain("The map changes only when players vote for it");
		expect(scripting("titan-server/idle.sp")).toContain(
			"if (g_cvIdle.BoolValue || !GetNextMap(map, maxlen)"
		);
		// An empty server, a plugin update and a new version reload the map.
		for (const file of ["join", "staged", "version"]) {
			const source = scripting(`titan-server/${file}.sp`);
			expect(source).toContain("Idle_ReloadMap(map, ");
			expect(source).not.toContain("GetNextMap(");
		}
		// A Map Ballot would wait for a next map that never comes.
		expect(consumables("ballot")).toContain('FindConVar("titan_idle")');
		expect(idle).toContain("cannot be used there");
	});

	test("the prices of the farm perks", () => {
		const { gemsPerMinute, gemsPerMinuteAll, maxMinutes } = FARM_PERK_RULES;
		for (const [label, minutes] of [
			["1 minute", 1],
			["1 hour", 60],
			["10 hours", maxMinutes],
		] as const) {
			expect(perks).toContain(
				`| ${label} | ${num(gemsPerMinute * minutes)} gems | ${num(gemsPerMinuteAll * minutes)} gems |`
			);
		}
		expect(maxMinutes).toBe(600);
		expect(numbers(found(FARM_MINUTES, farm))).toEqual([10, 30, 60, 600]);
		expect(perks).toContain("10 minutes, 30 minutes, 1 hour or 10 hours");
	});

	test("the speeds, the warning and what a target earns", () => {
		const rates = numbers(found(FARM_RATES, farm));
		expect(rates[0]).toBe(FARM_PERK_RULES.rateMin);
		expect(rates.at(-1)).toBe(FARM_PERK_RULES.rateMax);
		expect(perks).toContain(
			`Fire and reload ${rates.slice(0, -1).join(", ")} or ${rates.at(-1)} times faster`
		);
		expect(perks).toContain(
			`warns you ${Number(found(FARM_WARN, farm)) / 60} minutes before the end`
		);
		const { earnPerDay, earnSeconds, targetSeconds } = FARM_PERK_RULES;
		expect(earnSeconds).toBe(60);
		expect(words(perks)).toContain(
			`Every ${targetSeconds / 60} minutes on the target spot give you 1 minute of all perks, up to ${earnPerDay / 60} minutes a day (UTC)`
		);
	});
});
