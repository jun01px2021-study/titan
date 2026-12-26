// Words and defaults of the equip step (equip-panel.tsx, #1498).
import {
	DEATH_RAGDOLL_SLOT_ID,
	KILL_RAGDOLL_SLOT_ID,
} from "@hype/contracts/death-ragdolls";
import type { WornSlot } from "@hype/contracts/inventory";
import { presetLetter } from "@hype/contracts/loadout-presets";
import { isMiniHatSlot } from "@hype/contracts/mini-hat-type";
import type { LoadoutSlotDef, LoadoutSlotView } from "./types";

/** A preset as the lists know it (#2024). */
export interface NamedPreset {
	id: number;
	name: string;
}

/** The player's name for a preset, or its letter while that is not known. */
export const presetName = (
	presets: readonly NamedPreset[] | undefined,
	preset: number
): string =>
	presets?.find(({ id }) => id === preset)?.name ?? presetLetter(preset);

/** A letter needs a word before it, a name of the player's own does not. */
const withWord = (word: string, name: string): string =>
	name.length === 1 ? `${word} ${name}` : name;

/** "Loadout A", or the name the player gave it. */
export const loadoutName = (name: string): string => withWord("Loadout", name);

/** "Preset A", or the name the player gave it. */
export const presetTitle = (name: string): string => withWord("Preset", name);

/** When a pick is worn, in words. */
export function wornWhen(
	enabled: boolean,
	inUse: boolean,
	name: string
): string {
	const free = "Every TF2 item is free here, and a pick is saved at once.";
	if (!enabled) {
		return `${free} Loadouts are switched off on our servers right now; your picks are kept.`;
	}
	return inUse
		? `${free} You wear it from your next spawn on Titan's servers.`
		: `${free} You wear it once you use ${presetTitle(name)}.`;
}

/** A Death Ragdoll goes on your own body, your kills, or both (#1485). */
export const isRagdoll = (slots: LoadoutSlotDef[]): boolean =>
	slots.some((s) => s.slot === DEATH_RAGDOLL_SLOT_ID);
export const BOTH_RAGDOLL_SLOTS = [DEATH_RAGDOLL_SLOT_ID, KILL_RAGDOLL_SLOT_ID];

const isFree = (view: LoadoutSlotView | undefined): boolean =>
	Boolean(view && !(view.item || view.random));

/**
 * Is this item in the slot? In a mini hat slot (#1998) it is the very copy,
 * when its serial is known: another copy of the hat can go beside it.
 */
export const holdsItem = (
	view: LoadoutSlotView | undefined,
	itemId: string,
	serial?: number | null
): boolean => {
	if (!view?.item || view.item.itemId !== itemId) {
		return false;
	}
	const held = view.item.serial;
	return !(isMiniHatSlot(view.slot) && serial && held) || held === serial;
};

/**
 * The slot picked at first: where the item already is, the only one, a
 * ragdoll's own body, or else the first free slot of its first group. None
 * when that group is full: then the player picks what to replace.
 */
export function suggestSlots(
	slots: LoadoutSlotDef[],
	views: LoadoutSlotView[] | undefined,
	itemId: string,
	serial?: number | null
): number[] {
	const viewOf = (slot: number) => views?.find((v) => v.slot === slot);
	const here = slots.find((s) => holdsItem(viewOf(s.slot), itemId, serial));
	if (here) {
		return [here.slot];
	}
	const [first] = slots;
	if (first && (slots.length === 1 || isRagdoll(slots))) {
		return [first.slot];
	}
	const free = slots.find(
		(s) => s.group === first?.group && isFree(viewOf(s.slot))
	);
	return free ? [free.slot] : [];
}

/** The equip button: "Equip in Loadout A, Emote 3". */
export function equipLabel({
	already,
	name,
	picked,
}: {
	/** The item is in the picked slots now. */
	already: boolean;
	/** The name of the preset it goes in. */
	name: string;
	picked: LoadoutSlotDef[];
}): string {
	const [first] = picked;
	if (!first) {
		return "Pick a slot";
	}
	const where = picked.length > 1 ? "both slots" : first.label;
	return `${already ? "Equipped" : "Equip"} in ${loadoutName(name)}, ${where}`;
}

/** "A, Emote 3 +1": the loadout in use first, then how many more places. */
export function wornText(
	worn: WornSlot[],
	activePreset: number,
	presets?: readonly NamedPreset[]
): string {
	const first = worn.find((w) => w.preset === activePreset) ?? worn[0];
	if (!first) {
		return "";
	}
	const more = worn.length > 1 ? ` +${worn.length - 1}` : "";
	return `${presetName(presets, first.preset)}, ${first.label}${more}`;
}

export interface InGameUse {
	/** A console line that binds it to a key. */
	bind: string;
	/** What to type, and where. */
	text: string;
}

/** Loadout groups used by a command, with the slot's number from 1 to 8. */
const COMMANDS: Record<string, (n: number) => InGameUse> = {
	"Battle Cries": (n) => ({
		bind: `bind f1 "bc ${n}"`,
		text: `In game: type bc ${n} in the console.`,
	}),
	"Chat Bubbles": (n) => ({
		bind: `bind f1 "sm_cb ${n}"`,
		text: `In game: type !cb ${n} in the chat, or !cb and then press ${n}.`,
	}),
	Emotes: (n) => ({
		bind: `bind f1 "em ${n}"`,
		text: `In game: type em ${n} in the console, or em to pick from a list.`,
	}),
	Sprays: () => ({
		bind: 'bind f1 "sprays"',
		text: "In game: type sprays in the console, then pick one.",
	}),
	// TF2's own menus: Thanks! is key 2 of the first, the other seven are keys
	// 2 to 8 of the third.
	"Voice Lines": (n) =>
		n === 1
			? {
					bind: 'bind f1 "voicemenu 0 1"',
					text: "In game: press z, then 2.",
				}
			: {
					bind: `bind f1 "voicemenu 2 ${n - 1}"`,
					text: `In game: press c, then ${n}.`,
				},
};

/** How to use the item in game once it is in `slot`. Null: nothing to type. */
export function inGameUse(
	slots: LoadoutSlotDef[],
	slot: number | undefined
): InGameUse | null {
	const target = slots.find((s) => s.slot === slot) ?? slots[0];
	const command = target ? COMMANDS[target.group] : undefined;
	if (!(target && command)) {
		return null;
	}
	const group = slots.filter((s) => s.group === target.group);
	return command(group.indexOf(target) + 1);
}
