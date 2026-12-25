// The one-time job `switch-items-on` (#530): eight shop items were made while
// a new item started with its three trade switches off, and nobody turned
// them on. Now that the switches are enforced (market/tradable.ts), these
// eight get them on. The owner approved this list; nothing else is touched.
import {
	ALL_ON,
	type SwitchItemsReport,
	switchItemsOnce,
} from "./switch-items";

/** `data_migrations` marker of the job. */
export const SWITCH_ITEMS_ON_ID = "item-switches-on-530";

export const SWITCH_ITEMS_ON_REASON = "Switches start on, #530";

/** The items, by their stored name and type. */
export const SWITCH_ON_ITEMS: readonly { name: string; type: string }[] = [
	{ name: "Lego IG-88", type: "Death Cry" },
	{
		name: "Dispenser Music: Rhythm Heaven Fever - Karate Man 2 (JP)",
		type: "Dispenser Theme",
	},
	{ name: "pepega", type: "Emote" },
	{ name: "Medic Call: AUUUUUGH", type: "Medic Cry" },
	{ name: "#42e0ffJ#70ffcfu#00ffaan", type: "Name Tag" },
	{ name: "*The Larper", type: "Name Tag" },
	{ name: "Prin#c24b50✘#ffffffe", type: "Name Tag" },
	{ name: "✘", type: "Name Tag" },
];

/** Turns the three switches of the listed items on, once (switch-items.ts). */
export const switchItemsOnOnce = (): Promise<SwitchItemsReport | null> =>
	switchItemsOnce({
		id: SWITCH_ITEMS_ON_ID,
		items: SWITCH_ON_ITEMS.map((item) => ({ ...item, set: ALL_ON })),
		reason: SWITCH_ITEMS_ON_REASON,
	});
