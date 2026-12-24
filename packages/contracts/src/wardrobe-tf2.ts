// TF2's own Unusual effects, taunts and standing poses as Wardrobe items
// (#1888). They are far too many to write down, and new ones come with TF2's
// item data, so none is listed here: the id of one says what it shows, and the
// server says which there are (`GET /api/wardrobe/catalog`).
//
//   unusual-<effect id>          an Unusual effect ("unusual-34")
//   taunt-<item definition>      a taunt item ("taunt-1118")
//   stance-<clip>                a pose of every class that has the clip
//   stance-<clip>-<class>        a pose of one class, by its own weapon
//   stance-taunt-<definition>    one held moment of a taunt
//
// The items sold before (./wardrobe-catalog) keep their ids. Those that show
// one of these effects or taunts stand for it: it has no second item.

/** What a TF2 look shows. */
export type Tf2Wardrobe =
	| { effect: number; kind: "unusual" }
	| { kind: "taunt"; taunt: number }
	| { kind: "stance"; taunt: number }
	| { clip: string; kind: "stance"; only?: string };

/** The TF2 effect of each item sold before the full list. */
export const CLASSIC_EFFECTS: Readonly<Record<string, number>> = {
	"unusual-blizzardy-storm": 30,
	"unusual-burning-flames": 13,
	"unusual-circling-heart": 19,
};

/** The taunt item (Kazotsky Kick) of the taunt sold before the full list. */
export const CLASSIC_TAUNTS: Readonly<Record<string, number>> = {
	"taunt-kazotsky": 1157,
};

/** The pose of each stance sold before the full list: a clip, or a moment of
 * a taunt item. At Ease holds a moment nothing else does. */
export const CLASSIC_STANCES: Readonly<
	Record<string, { clip?: string; taunt?: number }>
> = {
	"stance-2": { clip: "crouch_melee" },
	"stance-3": { taunt: 1118 },
	"stance-4": { taunt: 1157 },
	"stance-5": { taunt: 31_467 },
	"stance-6": { taunt: 31_519 },
	"stance-7": { taunt: 1162 },
	"stance-8": { taunt: 167 },
};

/** What TF2 puts an effect on: a hat, a taunt or a weapon. */
export const EFFECT_GROUPS = ["hat", "taunt", "weapon"] as const;
export type EffectGroup = (typeof EFFECT_GROUPS)[number];

/** What TF2 puts the effect with this id on, by the ranges TF2 numbers them in:
 * a page that draws one never loads the whole list for it. */
export function effectGroupOf(effect: number): EffectGroup {
	if (effect > 3000) {
		return "taunt";
	}
	return effect > 700 && effect < 800 ? "weapon" : "hat";
}

const EFFECT_ID = /^unusual-([1-9]\d{0,4})$/;
const TAUNT_ID = /^taunt-([1-9]\d{0,5})$/;
const HELD_ID = /^stance-taunt-([1-9]\d{0,5})$/;
const CLIP_ID = /^stance-([a-z][a-z0-9_]{2,31})(?:-([a-z]{3,8}))?$/;

const classicOf = (table: Readonly<Record<string, number>>, value: number) =>
	Object.keys(table).find((id) => table[id] === value);

/** The item id of a TF2 look: the older item's where there is one. */
export function tf2WardrobeId(look: Tf2Wardrobe): string {
	if (look.kind === "unusual") {
		return classicOf(CLASSIC_EFFECTS, look.effect) ?? `unusual-${look.effect}`;
	}
	if (look.kind === "taunt") {
		return classicOf(CLASSIC_TAUNTS, look.taunt) ?? `taunt-${look.taunt}`;
	}
	const sold = (is: (pose: { clip?: string; taunt?: number }) => boolean) =>
		Object.keys(CLASSIC_STANCES).find((id) => is(CLASSIC_STANCES[id] ?? {}));
	if ("taunt" in look) {
		return (
			sold(({ taunt }) => taunt === look.taunt) ?? `stance-taunt-${look.taunt}`
		);
	}
	return look.only
		? `stance-${look.clip}-${look.only}`
		: (sold(({ clip }) => clip === look.clip) ?? `stance-${look.clip}`);
}

function parse(id: string): Tf2Wardrobe | null {
	const effect = EFFECT_ID.exec(id)?.[1];
	if (effect) {
		return { effect: Number(effect), kind: "unusual" };
	}
	const taunt = TAUNT_ID.exec(id)?.[1];
	if (taunt) {
		return { kind: "taunt", taunt: Number(taunt) };
	}
	const held = HELD_ID.exec(id)?.[1];
	if (held) {
		return { kind: "stance", taunt: Number(held) };
	}
	const [, clip, only] = CLIP_ID.exec(id) ?? [];
	return clip ? { clip, kind: "stance", ...(only ? { only } : {}) } : null;
}

/**
 * What the item with this id shows, or null for any other id, also for what
 * an older item shows. That TF2 has it is not said here.
 */
export function tf2Wardrobe(id: string | null | undefined): Tf2Wardrobe | null {
	const look = id ? parse(id) : null;
	return look && tf2WardrobeId(look) === id ? look : null;
}

/** The TF2 effect id a worn Unusual item shows; undefined for no such item. */
export function unusualEffectId(
	id: string | null | undefined
): number | undefined {
	if (!id) {
		return;
	}
	if (Object.hasOwn(CLASSIC_EFFECTS, id)) {
		return CLASSIC_EFFECTS[id];
	}
	const look = tf2Wardrobe(id);
	return look?.kind === "unusual" ? look.effect : undefined;
}

const PLACE: Record<EffectGroup, string> = {
	hat: "over your head",
	taunt: "around you",
	weapon: "on your weapon",
};

const titled = (cls: string) => `${cls.charAt(0).toUpperCase()}${cls.slice(1)}`;

/** What a player reads under the name of a TF2 look. */
export function tf2WardrobeBlurb(item: {
	/** The classes that can do it; none for all of them. */
	classes?: readonly string[];
	group?: EffectGroup;
	id: string;
	name: string;
}): string {
	const look = tf2Wardrobe(item.id);
	const only = item.classes?.length
		? ` ${new Intl.ListFormat("en").format(item.classes.map(titled))} only.`
		: "";
	if (look?.kind === "unusual") {
		return `TF2's ${item.name} effect ${PLACE[item.group ?? "hat"]}.`;
	}
	if (look?.kind === "taunt") {
		return `Your figure does this TF2 taunt on a loop.${only}`;
	}
	return look && "taunt" in look
		? `One moment of the taunt, held.${only}`
		: `One of TF2's own poses.${only}`;
}

const PICTURE = "/site-look/";

/** The stored picture of a TF2 effect or stance: the site draws it itself. */
export const tf2WardrobeImage = (id: string): string => `${PICTURE}${id}`;

/** The TF2 look a stored picture shows, or null. */
export function tf2WardrobeOfImage(
	image: string | null | undefined
): string | null {
	const at = image?.lastIndexOf(PICTURE) ?? -1;
	const id = at < 0 ? null : (image ?? "").slice(at + PICTURE.length);
	return id && tf2Wardrobe(id) ? id : null;
}
