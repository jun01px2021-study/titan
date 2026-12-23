// The damage cap of the MvM servers' x1000 list (titantf/titan#1517): works out what one hit and one
// second of every weapon in x1000.mvm.txt do to one robot, and lowers the damage factor of each weapon
// over a limit. Robots then need no health on top to keep up with a few weapons.
//
//   bun run x1000:cap            write x1000.mvm.txt
//   bun run x1000:cap --table    print old and new as a Markdown table, write nothing
//
// The limits are the BOOST_MOST_ defines of tf2x1000/boost-pure.sp, which caps weapons kept from robots,
// giants and Legends (the Titan loadout) the same way. Base damage: scripts/game/x1000-weapons.txt.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "..", "..");
const LIST = join(ROOT, "game/tf/addons/sourcemod/configs/x1000.mvm.txt");
const WEAPONS = join(import.meta.dir, "x1000-weapons.txt");
const BOOST = join(ROOT, "game/server/plugins/tf2x1000/boost-pure.sp");

const FACTOR = "damage bonus HIDDEN";
/** One server tick: no weapon attacks faster. */
const TICK = 0.015;
/** Seconds of a full charge. */
const CHARGE = 2;
/** Damage a second of a normal burn. */
const BURN = 8;
const RATES = [
	"fire rate bonus",
	"fire rate bonus HIDDEN",
	"fire rate penalty",
];
/** Count for every hit. */
const ALWAYS = [
	FACTOR,
	"damage bonus",
	"damage penalty",
	"bullets per shot bonus",
	"engy sentry damage bonus",
	"charge impact damage increased",
	"dmg penalty vs players",
];
/** Count for a normal hit only. */
const NORMAL = [
	"damage penalty on bodyshot",
	"dmg penalty vs nonburning",
	"dmg penalty while half alive",
];
/** Count for the best hit only. */
const BEST = [
	"damage bonus vs burning",
	"damage bonus while disguised",
	"dmg bonus while half dead",
	"sniper full charge damage bonus",
	"stickybomb_charge_damage_increase",
];

type Attributes = Map<string, string>;
export interface Weapon {
	extras: Map<string, number>;
	hit: number;
	ids: string[];
	name: string;
	seconds: number;
}
export interface Damage {
	bestHit: number;
	bestSecond: number;
	/** Part of both damages a second that the factor does not change. */
	burn: number;
	hit: number;
	second: number;
}

const read = (file: string) =>
	readFileSync(file, "utf8").replaceAll("\r\n", "\n");

/** The lines of x1000-weapons.txt. */
export function weapons(text = read(WEAPONS)): Weapon[] {
	return text
		.split("\n")
		.filter((line) => line && !line.startsWith("#"))
		.map((line) => {
			const [name = "", hit, seconds, extras = "", ids = ""] = line
				.split("|")
				.map((part) => part.trim());
			return {
				extras: new Map(
					extras
						.split(" ")
						.filter(Boolean)
						.map((extra) => {
							const [key = "", value = "1"] = extra.split("=");
							return [key, Number(value)];
						})
				),
				hit: Number(hit),
				ids: ids.split(" "),
				name,
				seconds: Number(seconds),
			};
		});
}

/** The limits, from boost-pure.sp. */
export function limits(text = read(BOOST)) {
	const most = (name: string) => {
		const value = text.match(
			new RegExp(`^#define BOOST_MOST_${name}\\s+([\\d.]+)$`, "mu")
		)?.[1];
		if (!value) {
			throw new Error(`boost-pure.sp has no BOOST_MOST_${name}`);
		}
		return Number(value);
	};
	return {
		best: most("BEST"),
		hit: most("HIT"),
		second: most("SECOND"),
		splash: most("SPLASH"),
	};
}

/** What a weapon does with the attributes of the list. */
export function damage(weapon: Weapon, attributes: Attributes): Damage {
	const product = (names: string[]) =>
		names.reduce((all, name) => all * Number(attributes.get(name) ?? 1), 1);
	const extra = (name: string, none: number) => weapon.extras.get(name) ?? none;

	const seconds = Math.max(
		TICK,
		weapon.seconds * product(RATES),
		extra("cycle", 0)
	);
	const base = weapon.hit * product(ALWAYS);
	const hit = base * product(NORMAL);
	const bestOne = base * product(BEST) * extra("crit", 1) * extra("charge", 1);
	const burn = extra("fire", 0) * BURN * product(["weapon burn dmg increased"]);
	const share = extra("share", 1);
	const wait = extra("wait", 0) + (weapon.extras.has("charge") ? CHARGE : 0);
	const second = (hit * extra("hits", 1)) / seconds + burn;
	return {
		bestHit: Math.max(hit, bestOne * extra("bombs", 1)),
		bestSecond: Math.max(
			second,
			((bestOne * share + hit * (1 - share)) * extra("hits", 1)) /
				(seconds + wait) +
				burn
		),
		burn,
		hit,
		second,
	};
}

/** 1 for a weapon within the limits, else what its damage is multiplied by. */
export function cut(
	weapon: Weapon,
	{ bestHit, bestSecond, burn, hit, second }: Damage,
	most = limits()
) {
	const mostSecond = weapon.extras.has("splash") ? most.splash : most.second;
	return Math.min(
		1,
		most.hit / hit,
		(most.hit * most.best) / bestHit,
		(mostSecond - burn) / (second - burn),
		(mostSecond * most.best - burn) / (bestSecond - burn)
	);
}

const BLOCK = /^\t"([^"]+)"[^\n]*\n\t\{\n([\s\S]*?)^\t\}$/gmu;
const LINE = /"([^"]+)"\s+"([^"]*)"/gu;

export function attributesOf(body: string): Attributes {
	return new Map([...body.matchAll(LINE)].map((m) => [m[1] ?? "", m[2] ?? ""]));
}

/** Rounded down to what the list can hold: 3 digits. */
function round(factor: number) {
	const step = 10 ** (Math.floor(Math.log10(factor)) - 2);
	return String(Number((Math.floor(factor / step + 1e-6) * step).toFixed(4)));
}

/** The list with every weapon within the limits, and what changed. */
export function capList(text: string, all = weapons(), most = limits()) {
	const byId = new Map(all.flatMap((w) => w.ids.map((id) => [id, w] as const)));
	const rows = new Map<string, { after: Damage; before: Damage }>();
	const list = text.replace(BLOCK, (block, id: string, body: string) => {
		const weapon = byId.get(id);
		if (!weapon) {
			throw new Error(`${id} has no line in x1000-weapons.txt`);
		}
		const attributes = attributesOf(body);
		const before = damage(weapon, attributes);
		const factor = cut(weapon, before, most);
		let next = body;
		if (factor < 0.9999) {
			// The charge of a shield is an attribute of its own.
			const name = attributes.has("charge impact damage increased")
				? "charge impact damage increased"
				: FACTOR;
			const value = round(Number(attributes.get(name) ?? 1) * factor);
			const line = `\t\t"${name}"\t"${value}"\n`;
			next = attributes.has(name)
				? body.replace(new RegExp(`^\\t\\t"${name}"[^\\n]*\\n`, "mu"), line)
				: body + line;
		}
		if (!rows.has(weapon.name)) {
			rows.set(weapon.name, {
				after: damage(weapon, attributesOf(next)),
				before,
			});
		}
		return block.replace(body, () => next);
	});
	return { list, rows };
}

if (import.meta.main) {
	const { list, rows } = capList(read(LIST));
	if (process.argv.includes("--table")) {
		const number = (value: number) => Math.round(value).toLocaleString("en-US");
		console.log(
			"| Weapon | Hit | Best hit | A second | Best second |\n| --- | ---: | ---: | ---: | ---: |"
		);
		for (const [name, { after, before }] of rows) {
			const cell = (key: "bestHit" | "bestSecond" | "hit" | "second") =>
				number(before[key]) === number(after[key])
					? number(after[key])
					: `${number(before[key])} → **${number(after[key])}**`;
			console.log(
				`| ${name} | ${cell("hit")} | ${cell("bestHit")} | ${cell("second")} | ${cell("bestSecond")} |`
			);
		}
	} else {
		writeFileSync(LIST, list);
	}
}
