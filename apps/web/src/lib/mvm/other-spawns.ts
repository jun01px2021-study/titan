// What a squad can send besides robots and tanks (#919, #1618): a sentry gun,
// a spawn template, a Halloween boss or a map character. A sentry gun is read
// as the squad's spawner; the others stand among its other keys and stay there.
// It reads the key lists, so only the editor that loads after the page may
// import it.

import { keyInfo } from "@hype/contracts/mvm/catalog/keys";

import { replaceMatching, startNode } from "./key-nodes";
import type { KvNode } from "./keyvalues";
import type { RawSpawner } from "./mission";

export interface OtherPick {
	group: string;
	/** Its name in the file. */
	key: string;
	label: string;
	rafmod: boolean;
	/** The block as it is when it was just picked. */
	start: () => KvNode;
	tip: string;
}

export const SENTRY_KEY = "SentryGun";

const SENTRY: OtherPick = {
	group: "spawn",
	key: SENTRY_KEY,
	label: "Sentry gun",
	rafmod: false,
	start: () => ({ key: SENTRY_KEY, value: [{ key: "Level", value: "1" }] }),
	tip: "A robot sentry gun without an Engineer.",
};

const OTHERS = ["PointTemplate", "HalloweenBoss", "BotNPC"] as const;

/** The same names in lower case, for the lists of keys that have a place. */
export const OTHER_SPAWN_KEYS: readonly string[] = OTHERS.map((key) =>
	key.toLowerCase()
);

/** Whether a key among the others sends something. */
export const isOtherSpawn = ({ key, value }: KvNode): boolean =>
	Array.isArray(value) && OTHER_SPAWN_KEYS.includes(key.toLowerCase());

const isSetting = (node: KvNode) => !isOtherSpawn(node);

/** The other keys without those that send something. */
export const settingsOf = (nodes: readonly KvNode[]): KvNode[] =>
	nodes.filter(isSetting);

/** The other keys with new settings; what sends something stays in place. */
export const withSettings = (
	nodes: readonly KvNode[],
	next: readonly KvNode[]
): KvNode[] => replaceMatching(nodes, isSetting, next);

/** What can be sent from a block, as the key list names the block. */
export function otherPicks(block: string, sentry: boolean): OtherPick[] {
	const others = OTHERS.flatMap((key): OtherPick[] => {
		const info = keyInfo(block, key);
		return info
			? [
					{
						group: info.group,
						key,
						label: info.label,
						rafmod: info.rafmod,
						start: () => startNode(info),
						tip: `${info.means}.`,
					},
				]
			: [];
	});
	return sentry ? [SENTRY, ...others] : others;
}

/** The pick a key among the others came from, for its name and settings. */
export const otherInfo = (block: string, node: KvNode) =>
	isOtherSpawn(node) ? keyInfo(block, node.key) : null;

const GROUP_BLOCKS: Readonly<Record<string, string>> = {
	mob: "mob",
	randomchoice: "randomChoice",
	sentrygun: "sentryGun",
	squad: "squad",
};

/** The key list of a group or a sentry gun, by the block's name. */
export const blockOf = ({ node }: RawSpawner): string =>
	GROUP_BLOCKS[node.key.toLowerCase()] ?? "";
