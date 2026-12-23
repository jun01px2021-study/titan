// What a robot is known for (#1618): giant, crits, resistances, ÜberCharge, a
// weapon limit, the bomb and Rafmod settings, read from everything that is set
// on it and on the mission's own template it uses. Only for showing: nothing
// here is written to the .pop. It reads the key lists, so only the editor that
// loads after the page may import it.

import {
	isRafmodAttribute,
	type KeyInfo,
	keyInfo,
} from "@hype/contracts/mvm/catalog/keys";

import { anyNamed, nodesOf, textOf } from "./key-nodes";
import { isKey, type KvNode } from "./keyvalues";
import type {
	AttributeRow,
	Bot,
	RawSpawner,
	Spawner,
	WaveSpawn,
} from "./mission";
import { numberOf } from "./numbers";
import { readSpawner } from "./pop-import";
import { FLAG_GROUPS } from "./robot-flags";
import { faceOf } from "./robots";

export interface RobotTrait {
	/** The family its icon and colour come from (options/look.tsx). */
	group: string;
	label: string;
	/** Among the few a card has room for. */
	main: boolean;
	tip: string;
}

export interface TraitSum {
	/** The Rafmod settings it uses, by their labels. */
	rafmod: readonly string[];
	traits: readonly RobotTrait[];
}

/** Templates that use templates, and one that names itself. */
const MAX_DEPTH = 5;

/** The robot as it spawns: with what the mission's own template sets on it. */
export function fullRobot(
	bot: Bot,
	templates: readonly KvNode[],
	depth = 0
): Bot {
	const name = bot.template.trim();
	const node = name ? templates.find((entry) => isKey(entry, name)) : undefined;
	const read =
		node && depth < MAX_DEPTH ? readSpawner({ ...node, key: "TFBot" }) : null;
	if (read?.kind !== "bot") {
		return bot;
	}
	const base = fullRobot(read, templates, depth + 1);
	const own = new Set(
		bot.characterAttributes.map((row) => row.name.toLowerCase())
	);
	return {
		attributes: [...new Set([...base.attributes, ...bot.attributes])],
		behavior: bot.behavior || base.behavior,
		botClass: bot.botClass || base.botClass,
		characterAttributes: [
			...base.characterAttributes.filter(
				(row) => !own.has(row.name.toLowerCase())
			),
			...bot.characterAttributes,
		],
		classIcon: bot.classIcon || base.classIcon,
		extra: [...base.extra, ...bot.extra],
		health: bot.health || base.health,
		id: bot.id,
		itemAttributes: [...base.itemAttributes, ...bot.itemAttributes],
		items: [...base.items, ...bot.items],
		kind: "bot",
		name: bot.name || base.name,
		scale: bot.scale || base.scale,
		skill: bot.skill || base.skill,
		template: base.template || bot.template,
		weaponRestrictions: bot.weaponRestrictions || base.weaponRestrictions,
	};
}

const trait = (
	group: string,
	label: string,
	tip: string,
	main = true
): RobotTrait => ({ group, label, main, tip });

const GIANT = trait(
	"giant",
	"Giant",
	"Bigger and tougher than a normal robot."
);
const CRITS = trait("crit", "Always crits", "Every shot is a crit.");

/** Kinds of damage a robot can shrug off, by flag and by attribute. */
const DAMAGE = [
	{ flag: "BulletImmune", group: "bullet", name: "bullets", what: "bullet" },
	{ flag: "BlastImmune", group: "blast", name: "blast", what: "explosion" },
	{ flag: "FireImmune", group: "fire", name: "fire", what: "fire" },
	{ flag: "", group: "resist", name: "crit", what: "crit" },
] as const;

const IMMUNE_LABELS: Readonly<Record<string, string>> = {
	BlastImmune: "Immune to explosions",
	BulletImmune: "Immune to bullets",
	FireImmune: "Immune to fire",
};

/** What all the rows of an attribute come to; 1 without any. */
const timesOf = (rows: readonly AttributeRow[], name: string): number =>
	rows
		.filter((row) => row.name.trim().toLowerCase() === name)
		.reduce((product, row) => product * (numberOf(row.value) ?? 1), 1);

function resistances(bot: Bot): RobotTrait[] {
	return DAMAGE.flatMap(({ flag, group, name, what }) => {
		if (flag && bot.attributes.includes(flag)) {
			const label = IMMUNE_LABELS[flag] ?? flag;
			return [trait(group, label, `Takes no ${what} damage.`)];
		}
		const rows = bot.characterAttributes;
		const taken =
			timesOf(rows, `dmg taken from ${name} reduced`) *
			timesOf(rows, `dmg taken from ${name} increased`);
		const less = Math.round((1 - taken) * 100);
		return less > 0
			? [
					trait(
						group,
						`Resists ${what} damage`,
						`Takes ${less}% less ${what} damage.`
					),
				]
			: [];
	});
}

const isCritRow = ({ name, value }: AttributeRow) =>
	name.trim().toLowerCase() === "always crit" && numberOf(value) !== 0;

const critsAlways = (bot: Bot): boolean =>
	bot.attributes.includes("AlwaysCrit") ||
	bot.characterAttributes.some(isCritRow) ||
	bot.itemAttributes.some((entry) => entry.attributes.some(isCritRow));

const LIMITS: Readonly<
	Record<string, readonly [group: string, label: string]>
> = {
	buildingonly: ["sentry", "Buildings only"],
	meleeonly: ["melee", "Melee only"],
	pdaonly: ["build", "PDA only"],
	primaryonly: ["projectile", "Primary only"],
	secondaryonly: ["weapons", "Secondary only"],
};

/** Its weapon limit in lower case, Rafmod's included; "" without one. */
export const weaponLimitOf = (bot: Bot): string =>
	(
		textOf(bot.extra.findLast((node) => isKey(node, "WeaponRestrictions"))) ||
		bot.weaponRestrictions
	).toLowerCase();

/** The one weapon it keeps to. */
function weaponLimit(bot: Bot): RobotTrait[] {
	const limit = LIMITS[weaponLimitOf(bot)];
	return limit ? [trait(limit[0], limit[1], "The only weapons it uses.")] : [];
}

/** Flags shown some other way: the giant, crits and immunities. */
const SHOWN = new Set([
	"AlwaysCrit",
	"BlastImmune",
	"BulletImmune",
	"FireImmune",
	"MiniBoss",
]);

/** The other flags worth a place on a card. */
const MAIN_FLAGS = new Set([
	"IgnoreFlag",
	"ProjectileShield",
	"SpawnWithFullCharge",
	"UseBossHealthBar",
]);

const flagTraits = (bot: Bot): RobotTrait[] =>
	FLAG_GROUPS.flatMap(({ flags }) => flags)
		.filter(({ flag }) => bot.attributes.includes(flag) && !SHOWN.has(flag))
		.map(({ flag, group, hint = "", label }) =>
			trait(group, label, hint, MAIN_FLAGS.has(flag))
		);

function botTraits(bot: Bot, templates: readonly KvNode[]): TraitSum {
	const full = fullRobot(bot, templates);
	const giant = faceOf(bot).giant || faceOf(full).giant;
	const traits = [
		...(giant ? [GIANT] : []),
		...(critsAlways(full) ? [CRITS] : []),
		...resistances(full),
		...weaponLimit(full),
		...flagTraits(full),
	];
	const rows = [
		...full.characterAttributes,
		...full.itemAttributes.flatMap((entry) => entry.attributes),
	];
	return {
		rafmod: [
			...rafmodSettings("bot", full.extra),
			...rows.map((row) => row.name.trim()).filter(isRafmodAttribute),
		],
		traits: [
			...traits.filter(({ main }) => main),
			...traits.filter(({ main }) => !main),
		],
	};
}

const sameText = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** What stands inside a key the stock game reads. */
function insideOf(info: KeyInfo, node: KvNode): string[] {
	if (info.type === "attributes") {
		return nodesOf(node)
			.map(({ key }) => key)
			.filter(isRafmodAttribute);
	}
	return rafmodSettings(info.block ?? info.type, nodesOf(node));
}

/** The labels of the keys only Rafmod reads, in blocks inside these too. */
export function rafmodSettings(
	block: string,
	nodes: readonly KvNode[]
): string[] {
	return nodes.flatMap((node) => {
		const info = keyInfo(block, node.key) ?? anyNamed(block);
		if (!info) {
			return [];
		}
		if (info.type === "attribute") {
			return isRafmodAttribute(node.key) ? [node.key] : [];
		}
		const choice = info.choices?.find(({ value }) =>
			sameText(value, textOf(node))
		);
		return info.rafmod || choice?.rafmod ? [info.label] : insideOf(info, node);
	});
}

/** The key list of each group and gun, by the block's name in lower case. */
const GROUP_BLOCKS: Readonly<Record<string, string>> = {
	mob: "mob",
	randomchoice: "randomChoice",
	sentrygun: "sentryGun",
	squad: "squad",
};

/** Every trait once. One that only some of the robots have says so. */
function together(sums: readonly TraitSum[]): RobotTrait[] {
	const first = new Map<string, { count: number; trait: RobotTrait }>();
	for (const entry of sums.flatMap(({ traits }) => traits)) {
		const count = (first.get(entry.label)?.count ?? 0) + 1;
		first.set(entry.label, { count, trait: entry });
	}
	return [...first.values()].map(({ count, trait: entry }) =>
		count === sums.length
			? entry
			: { ...entry, tip: `${count} of ${sums.length} robots. ${entry.tip}` }
	);
}

function groupTraits(raw: RawSpawner, templates: readonly KvNode[]): TraitSum {
	const nodes = nodesOf(raw.node);
	const sums = nodes.flatMap((node) => {
		const inner = readSpawner(node);
		return inner ? [traitsOf(inner, templates)] : [];
	});
	const block = GROUP_BLOCKS[raw.node.key.toLowerCase()] ?? "";
	return {
		rafmod: [
			...rafmodSettings(block, nodes),
			...sums.flatMap(({ rafmod }) => rafmod),
		],
		traits: together(sums),
	};
}

/** The traits of what is sent: one robot, a tank or a whole group. */
export function traitsOf(
	spawner: Spawner | null,
	templates: readonly KvNode[] = []
): TraitSum {
	if (!spawner) {
		return { rafmod: [], traits: [] };
	}
	const { rafmod, traits } = sumOf(spawner, templates);
	return { rafmod: [...new Set(rafmod)], traits };
}

function sumOf(spawner: Spawner, templates: readonly KvNode[]): TraitSum {
	switch (spawner.kind) {
		case "bot":
			return botTraits(spawner, templates);
		case "tank":
			return { rafmod: rafmodSettings("tank", spawner.extra), traits: [] };
		default:
			return groupTraits(spawner, templates);
	}
}

/** The traits of a squad's robots, with the squad's own Rafmod settings. */
export function squadTraits(
	spawn: WaveSpawn,
	templates: readonly KvNode[] = []
): TraitSum {
	const { rafmod, traits } = traitsOf(spawn.spawner, templates);
	const own = rafmodSettings("waveSpawn", spawn.extra);
	return { rafmod: [...new Set([...own, ...rafmod])], traits };
}
