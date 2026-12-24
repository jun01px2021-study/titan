// The poses that are not sold any more (#1968): on every class that can do it,
// the figure stands or moves the same as in another pose, which stays on sale.
// Who owns one keeps it, wears it and can trade it like before.

/** Each of them, with the poses that show the same: one, or one per class. */
const LOOKALIKES: Readonly<Record<string, readonly string[]>> = {
	"avatar-headfirst": ["taunt-1111"],
	"avatar-laugh": ["taunt-463"],
	"avatar-peace-talks": ["taunt-31492"],
	"avatar-tough-crowd": ["taunt-31348"],
	"avatar-trophy-speech": ["taunt-31518"],
	"stance-crouch_item1-pyro": ["stance-crouch_secondary"],
	"stance-crouch_item1-sniper": ["stance-2"],
	"stance-crouch_item1-spy": ["stance-2"],
	"stance-crouch_item2-scout": ["stance-crouch_primary"],
	"stance-crouch_melee_allclass": ["stance-2"],
	"stance-crouch_pda-engineer": ["stance-2"],
	"stance-stand_item1-engineer": ["stance-stand_pda-engineer"],
	"stance-stand_item1-pyro": ["stance-stand_secondary"],
	"stance-stand_item1-spy": ["stance-stand_melee_allclass"],
	"stance-stand_item2-scout": ["stance-stand_primary"],
	"stance-stand_item2-sniper": ["stance-stand_primary"],
	"stance-stand_melee": ["stance-stand_melee_allclass"],
	"stance-taunt-1107": ["stance-10"],
	"stance-taunt-1110": ["stance-12"],
	"stance-taunt-1174": ["stance-taunt-1175"],
	"stance-taunt-30672": ["stance-18"],
	"stance-taunt-31288": ["stance-15"],
	"stance-taunt-31577": ["stance-16"],
	"taunt-1174": ["taunt-1175"],
	"taunt-31381": ["avatar-solo-snap"],
	"taunt-house-style": [
		"taunt-30572",
		"taunt-30609",
		"taunt-30616",
		"taunt-30671",
		"taunt-30762",
		"taunt-30918",
		"taunt-30919",
		"taunt-31286",
		"taunt-31347",
	],
	"taunt-hr-incident": [
		"taunt-1108",
		"taunt-30673",
		"taunt-31414",
		"taunt-31439",
		"taunt-31440",
		"taunt-31465",
		"taunt-31520",
		"taunt-31576",
		"taunt-31630",
	],
	"taunt-load-bearing-air": [
		"taunt-1115",
		"taunt-1175",
		"taunt-30922",
		"taunt-31153",
		"taunt-31154",
		"taunt-31237",
		"taunt-31322",
		"taunt-31578",
		"taunt-31603",
	],
	"taunt-no-license": [
		"taunt-30672",
		"taunt-31155",
		"taunt-31160",
		"taunt-31203",
		"taunt-31233",
		"taunt-31239",
		"taunt-31290",
		"taunt-31291",
		"taunt-31352",
	],
	"taunt-protagonist-syndrome": [
		"taunt-1109",
		"taunt-1116",
		"taunt-1120",
		"taunt-30618",
		"taunt-31491",
		"taunt-31547",
		"taunt-31631",
		"taunt-31632",
	],
};

/** The ids of all of them. */
export const LOOKALIKE_IDS: readonly string[] = Object.keys(LOOKALIKES);

/** Whether a Wardrobe item is a pose that is not sold any more. */
export const isLookalike = (id: string): boolean =>
	Object.hasOwn(LOOKALIKES, id);

/** The poses on sale that look the same as this one; none for any other item. */
export const sameLookAs = (id: string): readonly string[] =>
	isLookalike(id) ? (LOOKALIKES[id] ?? []) : [];
