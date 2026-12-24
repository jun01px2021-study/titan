/// <reference types="bun" />

// The community's Rafmod missions of this repo in the editor (#919): what
// they set has a real control, but for the few keys named here.
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { controlOf, nodesOf } from "./key-nodes";
import { type KvNode, parseKv } from "./keyvalues";
import { BOT_ATTRIBUTES } from "./mission";
import { templateKind } from "./templates";

const FOLDER = join(
	import.meta.dir,
	"../../../../../game/custom/mvm/potato-memes/scripts/population"
);

/** Blocks with a card of their own, by the key list they are read with. */
const CARDS: Readonly<Record<string, string>> = {
	mission: "mission",
	mob: "mob",
	randomchoice: "randomChoice",
	sentrygun: "sentryGun",
	squad: "squad",
	tank: "tank",
	tfbot: "bot",
	wave: "wave",
	wavespawn: "waveSpawn",
};

const ATTRIBUTES: ReadonlySet<string> = new Set(
	BOT_ATTRIBUTES.map((name) => name.toLowerCase())
);

/**
 * Keys that stay as typed text: typos and keys Rafmod does not read in that
 * place. The two outputs stand in templates of a squad that hold nothing else,
 * which the editor takes for a robot's.
 */
const TYPED = [
	"bot.DoneOutput",
	"bot.FirstSpawnOutput",
	"bot.ShootTemplate",
	"changeAttributes.health regen",
	"changeAttributes.move speed bonus",
	"changeAttributes.stop",
	"extendedUpgrade.Incremenet",
	"extraLoadoutItem.Name",
	"missionSpawnTemplate.scale",
	"pointTemplate.airblast vertical vulnerability multiplier",
	"pointTemplate.airblast vulnerability multiplier",
	"spawnTemplate.scale",
];

/** Whether the robot's card shows it: a switch of its list. */
const isSwitch = (block: string, key: string, value: string) =>
	(block === "bot" || block === "event") &&
	key === "attributes" &&
	ATTRIBUTES.has(value.trim().toLowerCase());

type Part = readonly [block: string, nodes: readonly KvNode[]];

/** The blocks to look into behind a key, null when it stays as typed text. */
function partsOf(block: string, node: KvNode): Part[] | null {
	const key = node.key.toLowerCase();
	const { value } = node;
	if (typeof value === "string") {
		return isSwitch(block, key, value) || controlOf(block, node) ? [] : null;
	}
	if (key === "templates") {
		return value.map((kept) => [templateKind(kept), nodesOf(kept)]);
	}
	const card = CARDS[key];
	if (card) {
		return [[card, value]];
	}
	const info = controlOf(block, node);
	if (!info) {
		return null;
	}
	return info.type === "block" || info.type === "itemAttributes"
		? [[info.block ?? info.type, value]]
		: [];
}

/** Notes the keys no control sets as `block.key`; says how many have one. */
function walk(block: string, nodes: readonly KvNode[], typed: Set<string>) {
	let set = 0;
	for (const node of nodes) {
		const inside = partsOf(block, node);
		if (inside) {
			set += 1;
		} else {
			typed.add(`${block}.${node.key}`);
		}
		for (const [name, children] of inside ?? []) {
			set += walk(name, children, typed);
		}
	}
	return set;
}

describe("the community's Rafmod missions", () => {
	test("open with their features in real controls", () => {
		const typed = new Set<string>();
		let set = 0;
		for (const file of readdirSync(FOLDER)) {
			const parsed = parseKv(readFileSync(join(FOLDER, file), "utf8"));
			if (!parsed.ok) {
				throw new Error(`${file}: ${parsed.error}`);
			}
			for (const { value } of parsed.file.nodes) {
				set += Array.isArray(value) ? walk("schedule", value, typed) : 0;
			}
		}
		expect([...typed].toSorted()).toEqual(TYPED);
		// The walk went into the blocks and not only past them.
		expect(set).toBeGreaterThan(90_000);
	}, 60_000);
});
