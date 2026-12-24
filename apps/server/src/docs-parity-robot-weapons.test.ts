// The Robot weapons page (apps/fumadocs/content/docs/servers/robot-weapons.mdx):
// every drop rate on it is read from the defaults of the game plugin
// (titan-robotweapons) and from the rules of the random weapons. No server
// config in the repo may set those convars, or the page would be wrong on that
// server. Pure: no database.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
	RANDOM_WEAPON_CHESTS,
	RANDOM_WEAPON_DEFAULTS,
	type RandomWeaponTierShares,
} from "@hype/contracts/random-weapons";
import { Glob } from "bun";
import { doc } from "@/testing/docs";

const GAME = join(import.meta.dir, "../../../game");
const SCRIPTING = join(GAME, "tf/addons/sourcemod/scripting");

const read = (path: string) =>
	readFileSync(join(SCRIPTING, path), "utf8").replaceAll("\r\n", "\n");

const plugin = [
	"titan-robotweapons.sp",
	"titan-robotweapons/drop.sp",
	"titan-robotweapons/kind-rules.sp",
	"titan-robotweapons/pure.sp",
]
	.map(read)
	.join("\n");

/** The one capture of `pattern` in `source`. */
const found = (pattern: RegExp, source = plugin): string => {
	const value = pattern.exec(source)?.[1];
	if (value === undefined) {
		throw new Error(`Not in the plugin any more: ${pattern}`);
	}
	return value;
};

/** The default of a `titan_robotweapons_*` convar. */
const convar = (name: string) =>
	Number(
		found(
			new RegExp(
				`CreateConVar\\("titan_robotweapons_${name}", "([\\d.]+)"`,
				"u"
			)
		)
	);

const define = (name: string) =>
	Number(found(new RegExp(`^#define ${name}\\s+"?([\\d.]+)`, "mu")));

const page = doc("servers/robot-weapons.mdx");
/** The page as running text, so a line break never hides a sentence. */
const words = page.replaceAll(/\s+/gu, " ");

const GOLD_ROW = /^\| [A-Z][a-z]+ \| (.+) \|$/gmu;
const GOLD_STYLED = /TITAN_GOLD_STYLED\[\] = \{ ([^}]+) \}/u;
const USE_GAP = /^#define ROBOTHOLD_USE_GAP\s+([\d.]+)/mu;

const row = (...cells: (string | number)[]) => `| ${cells.join(" | ")} |`;
/** 0.0875 as "8.75%". */
const percent = (chance: number) => `${Number((chance * 100).toFixed(4))}%`;

const ROBOTS = [
	{
		chance: convar("chance"),
		giant: convar("giant_chance"),
		name: "Normal robot",
		tiers: ["base", "mythic", "exotic"].map((tier) => convar(`tier_${tier}`)),
	},
	...["Overclocked", "Australium", "Cursed"].map((name) => {
		const kind = `ROBOTKIND_${name.toUpperCase()}`;
		return {
			chance: define(`${kind}_CHANCE`),
			giant: define(`${kind}_GIANT`),
			name,
			tiers: ["BASE", "MYTHIC", "EXOTIC"].map((tier) =>
				define(`${kind}_${tier}`)
			),
		};
	}),
];

describe("robot weapons: the drop rate", () => {
	test("no server config in the repo changes the numbers", () => {
		const files = [...new Glob("**/*.cfg").scanSync(GAME)];
		expect(files.length).toBeGreaterThan(0);
		const changed = files.filter((file) =>
			readFileSync(join(GAME, file), "utf8").includes("titan_robotweapons")
		);
		expect(changed).toEqual([]);
	});

	test("the kinds use the numbers of the rules as their defaults", () => {
		const kinds = read("titan-robotweapons/kinds.sp");
		for (const kind of ["OVERCLOCKED", "AUSTRALIUM", "CURSED"]) {
			const name = `titan_robotweapons_${kind.toLowerCase()}`;
			for (const [setting, rule] of [
				["chance", "CHANCE"],
				["giant_chance", "GIANT"],
				["tier_base", "BASE"],
				["tier_mythic", "MYTHIC"],
				["tier_exotic", "EXOTIC"],
			]) {
				expect(kinds).toContain(
					`CreateConVar("${name}_${setting}", ROBOTKIND_${kind}_${rule},`
				);
			}
		}
	});

	test("each robot, normal size and giant", () => {
		for (const { chance, giant, name } of ROBOTS) {
			expect(page).toContain(row(name, percent(chance), percent(giant)));
		}
	});

	test("the tiers, and the chance of an Exotic weapon", () => {
		for (const { chance, giant, name, tiers } of ROBOTS) {
			expect(tiers.reduce((sum, share) => sum + share, 0)).toBe(100);
			expect(page).toContain(
				row(name, ...tiers.map((share) => (share ? `${share}%` : "Never")))
			);
			const exotic = (tiers[2] ?? 0) / 100;
			expect(page).toContain(
				row(name, percent(chance * exotic), percent(giant * exotic))
			);
		}
	});
});

/** The weapons on the page that can be gold, with TF2's item numbers. */
const GOLD: Record<string, number> = {
	Ambassador: 61,
	Axtinguisher: 38,
	"Black Box": 228,
	Blutsauger: 36,
	Eyelander: 132,
	"Flame Thrower": 208,
	"Force-A-Nature": 45,
	"Frontier Justice": 141,
	"Grenade Launcher": 206,
	Knife: 194,
	"Medi Gun": 211,
	Minigun: 202,
	"Rocket Launcher": 205,
	SMG: 203,
	Scattergun: 200,
	"Sniper Rifle": 201,
	"Stickybomb Launcher": 207,
	Tomislav: 424,
	Wrench: 197,
};
/** Other numbers of the same weapons: SMG, Festive Eyelander, Festive Black Box. */
const SAME_WEAPONS = [16, 1082, 1085];

test("robot weapons: the page lists every weapon that can be gold", () => {
	const table = page.slice(
		page.indexOf("## Gold Australium weapons"),
		page.indexOf("## How to keep one")
	);
	const listed = [...table.matchAll(GOLD_ROW)]
		.flatMap((match) => (match[1] ?? "").split(", "))
		.filter((name) => name !== "Weapons");
	expect(listed.toSorted()).toEqual(Object.keys(GOLD).toSorted());
	const styled = found(GOLD_STYLED, read("include/titan/gold-items.inc"))
		.split(",")
		.map(Number);
	const byNumber = (a: number, b: number) => a - b;
	expect([...Object.values(GOLD), ...SAME_WEAPONS].toSorted(byNumber)).toEqual(
		styled.toSorted(byNumber)
	);
});

describe("robot weapons: keeping and using one", () => {
	test("time and room on the ground", () => {
		expect(words).toContain(
			`disappears after **${convar("lifetime")} seconds**`
		);
		expect(words).toContain(
			`At most **${define("ROBOTWEAPON_DROPS_MAX")}** lie on the ground at once`
		);
	});

	test("durability and wear", () => {
		expect(words).toContain(
			`starts with **${define("ROBOTWEAPON_DURABILITY_ROBOT")}** durability, one from a giant with **${define("ROBOTWEAPON_DURABILITY_GIANT")}**`
		);
		const lasts = define("ROBOTWEAPON_LASTS");
		expect(plugin).toContain(
			"#define ROBOTWEAPON_WEAR_SECONDS  (5 * ROBOTWEAPON_LASTS)"
		);
		expect(words).toContain(
			`Every **${lasts}** shots or hits cost 1 durability`
		);
		expect(words).toContain(`Every **${5 * lasts}** seconds in your hands`);
		expect(words).toContain(
			`at **${define("ROBOTWEAPON_WARN_LOW")}%** and at **${define("ROBOTWEAPON_WARN_CRITICAL")}%**`
		);
		const gap = Number(found(USE_GAP, read("titan-robotweapons/wear.sp")));
		expect(words).toContain(`counts at most **${1 / gap}** shots a second`);
	});

	test("where they are off", () => {
		expect(convar("loadout")).toBe(1);
		const rules = read("include/titan/loadout-off.inc");
		for (const mode of [
			"dodgeball",
			"jailbreak",
			"prop-hunt",
			"freakfortress",
			"slender-fortress",
		]) {
			expect(rules).toContain(`"${mode}"`);
		}
	});
});

describe("robot weapons: play time and chests", () => {
	const { badChancePct, chests, durability, finds, goodStats } =
		RANDOM_WEAPON_DEFAULTS;
	const tiers = ({ base, exotic, mythic }: RandomWeaponTierShares) =>
		[base, mythic, exotic].map((share) => `${share}%`);

	test("how often", () => {
		expect(RANDOM_WEAPON_DEFAULTS.enabled).toBe(true);
		expect(finds.enabled).toBe(true);
		expect(chests.enabled).toBe(true);
		expect(words).toContain(
			`every **${finds.blockSeconds / 60} minutes** of active play is a **${finds.chancePct}%** chance of a weapon, in every mode, up to **${finds.perDay}** a day`
		);
		expect(words).toContain(
			`has an **${chests.chancePct}%** chance to give a weapon`
		);
		expect(words).toContain(
			`have random stats and start with ${durability} durability`
		);
	});

	test("the tiers and their stats", () => {
		expect(page).toContain(row("Play time", ...tiers(finds.tiers)));
		for (const chest of RANDOM_WEAPON_CHESTS) {
			expect(page).toContain(
				row(`${chest} chest`, ...tiers(chests.tiers[chest]))
			);
		}
		const { base, exotic, mythic } = goodStats;
		expect(exotic.min).toBe(exotic.max);
		expect(words).toContain(
			`A Base weapon has ${base.min} to ${base.max} good stats, a Mythic one ${mythic.min} to ${mythic.max} and an Exotic one ${exotic.max}.`
		);
		expect(badChancePct).toBe(50);
		expect(words).toContain("Half of them also have one bad stat.");
	});
});
