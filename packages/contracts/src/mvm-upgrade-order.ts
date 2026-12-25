// biome-ignore-all lint/suspicious/noBitwiseOperators: the id of an upgrade is a 16-bit hash, the same as in the plugin.
/**
 * The account setting `mvmUpgradeOrder`: what MvM auto-upgrade buys first, per
 * class (#1327). The same rules as the plugin's
 * `game/tf/addons/sourcemod/scripting/titan-mvm/autoupgrade-order-pure.sp`.
 *
 * One entry per class with an order, commas between them, `6WBC1a2b3c4d,1C`:
 * TF2's class number, then W (weapons), B (body) and C (canteen) in the order
 * they are bought or nothing, then up to 10 upgrades of 4 hex digits each.
 * A class without an entry has Titan's order.
 */
import { MVM_NEVER_MORE, MVM_UPGRADE_MORE } from "./mvm-upgrade-extended";
import { MVM_UPGRADE_NAMES } from "./mvm-upgrade-names";
import { MVM_UPGRADE_NEVER, MVM_UPGRADE_PLANS } from "./mvm-upgrade-plans";

export const MVM_UPGRADE_PICKS = 10;

export type MvmUpgradeGroup = "B" | "C" | "W";

export const MVM_UPGRADE_GROUPS: readonly {
	id: MvmUpgradeGroup;
	label: string;
}[] = [
	{ id: "W", label: "Weapons" },
	{ id: "B", label: "Body" },
	{ id: "C", label: "Canteen" },
];

/** In the order of TF2's class menu, with TF2's class numbers. */
export const MVM_CLASSES: readonly { id: number; label: string }[] = [
	{ id: 1, label: "Scout" },
	{ id: 3, label: "Soldier" },
	{ id: 7, label: "Pyro" },
	{ id: 4, label: "Demoman" },
	{ id: 6, label: "Heavy" },
	{ id: 9, label: "Engineer" },
	{ id: 5, label: "Medic" },
	{ id: 2, label: "Sniper" },
	{ id: 8, label: "Spy" },
];

export interface MvmUpgradeOrder {
	/** Every group in its order; empty when the player set none. */
	groups: readonly MvmUpgradeGroup[];
	/** Ids of `upgradeId`, the first one is bought first. */
	picks: readonly string[];
}

export interface MvmUpgrade {
	group: MvmUpgradeGroup;
	id: string;
	label: string;
}

const ENGINEER = 9;
const HEX_ID = /^[0-9a-f]{4}$/;
const NAMES = new Map(
	MVM_UPGRADE_NAMES.map(
		([attribute, name]) => [attribute.toLowerCase(), name] as const
	)
);
/** The canteen charges TF2 sells; the last one is for the Engineer only. */
const CHARGES = [
	"canteen critboost",
	"canteen ubercharge",
	"canteen refill_ammo",
	"canteen recall",
	"canteen building instant upgrade",
];
const SLOT_GROUPS: Readonly<Record<string, MvmUpgradeGroup>> = {
	canteen: "C",
	player: "B",
};

/** The id of "<slot> <attribute>", in any letter case. */
export function upgradeId(upgrade: string): string {
	let hash = 5381;
	for (const letter of upgrade.toLowerCase()) {
		hash = ((hash * 33) ^ letter.charCodeAt(0)) & 0xff_ff;
	}
	return hash.toString(16).padStart(4, "0");
}

const lowerCase = (text: string): string => text.toLowerCase();

function upgradeOf(upgrade: string): MvmUpgrade {
	const space = upgrade.indexOf(" ");
	const slot = upgrade.slice(0, space);
	const attribute = upgrade.slice(space + 1).toLowerCase();
	const name = NAMES.get(attribute) ?? attribute.replaceAll("_", " ");
	const label = name.charAt(0).toUpperCase() + name.slice(1);
	const group = SLOT_GROUPS[slot] ?? "W";
	const item = slot === "pda" ? "buildings" : slot;
	return {
		group,
		id: upgradeId(upgrade),
		label: group === "W" ? `${label} (${item})` : label,
	};
}

/**
 * All that can be picked for a class, in Titan's order. The last ones are
 * skipped: auto-upgrade buys them only for who picked them (#1693). The
 * extended ones are for maps with the extended upgrade station (#1640). Their
 * ids have a word in front: without it, two of the Sniper's are the same.
 */
export function upgradesOf(classId: number): MvmUpgrade[] {
	const plan = MVM_UPGRADE_PLANS[classId] ?? [];
	const charges = classId === ENGINEER ? CHARGES : CHARGES.slice(0, -1);
	const others = charges.filter((charge) => !plan.includes(charge));
	const never = MVM_UPGRADE_NEVER[classId] ?? [];
	const skipped = never.map((upgrade) => {
		const { group, id, label } = upgradeOf(upgrade);
		return { group, id, label: `${label}, skipped` };
	});
	const named = new Set([...plan, ...others, ...never].map(lowerCase));
	const extended = (upgrades: readonly string[] = [], mark = "") =>
		upgrades
			.filter((upgrade) => !named.has(lowerCase(upgrade)))
			.map((upgrade) => ({
				...upgradeOf(upgrade),
				id: upgradeId(`extended ${upgrade}`),
				label: `${upgradeOf(upgrade).label}, extended${mark}`,
			}));
	return [
		...[...plan, ...others].map(upgradeOf),
		...skipped,
		...extended(MVM_UPGRADE_MORE[classId]),
		...extended(MVM_NEVER_MORE[classId], ", skipped"),
	];
}

const isGroup = (letter: string): letter is MvmUpgradeGroup =>
	MVM_UPGRADE_GROUPS.some(({ id }) => id === letter);

const entryOf = (text: string, classId: number): string =>
	text
		.split(",")
		.find((entry) => entry.startsWith(String(classId)))
		?.slice(1) ?? "";

/** The order of one class; what does not read as an order is left out. */
export function readUpgradeOrder(
	text: string,
	classId: number
): MvmUpgradeOrder {
	const entry = entryOf(text, classId);
	const count = MVM_UPGRADE_GROUPS.length;
	const letters = [...entry.slice(0, count)].filter(isGroup);
	const groups = new Set(letters).size === count ? letters : [];
	const picks: string[] = [];
	for (let at = groups.length; picks.length < MVM_UPGRADE_PICKS; at += 4) {
		const id = entry.slice(at, at + 4).toLowerCase();
		if (!HEX_ID.test(id)) {
			break;
		}
		if (!picks.includes(id)) {
			picks.push(id);
		}
	}
	return { groups, picks };
}

/** The setting with the order of one class put in, or taken out when it orders nothing. */
export function writeUpgradeOrder(
	text: string,
	classId: number,
	order: MvmUpgradeOrder
): string {
	return MVM_CLASSES.map(({ id }) => id)
		.sort((a, b) => a - b)
		.map((id) => {
			const { groups, picks } =
				id === classId ? order : readUpgradeOrder(text, id);
			const entry = [...groups, ...picks].join("");
			return entry && `${id}${entry}`;
		})
		.filter(Boolean)
		.join(",");
}

/** Picks an upgrade as the next one, or takes the pick back; unchanged when all picks are used. */
export function togglePick(
	order: MvmUpgradeOrder,
	id: string
): MvmUpgradeOrder {
	if (order.picks.includes(id)) {
		return { ...order, picks: order.picks.filter((pick) => pick !== id) };
	}
	return order.picks.length < MVM_UPGRADE_PICKS
		? { ...order, picks: [...order.picks, id] }
		: order;
}

/** The groups in the order they are bought; Titan's list mixes them when there is none. */
export const groupsOf = (order: MvmUpgradeOrder): readonly MvmUpgradeGroup[] =>
	order.groups.length > 0
		? order.groups
		: MVM_UPGRADE_GROUPS.map(({ id }) => id);

/** Moves a group to the front; the other two keep their order. */
export const groupFirst = (
	order: MvmUpgradeOrder,
	group: MvmUpgradeGroup
): MvmUpgradeOrder => ({
	...order,
	groups: [group, ...groupsOf(order).filter((id) => id !== group)],
});
