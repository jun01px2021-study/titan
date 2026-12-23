// Every effect an Unusual item can have (#1449), read from the generated rows
// (./unusual-hat-rows.ts, ./unusual-taunt-weapon-rows.ts). The server names effects from this list; clients
// get the name with the item, so they never load it.
import {
	type UnusualDraw,
	type UnusualEffectView,
	unusualDraw,
} from "./unusual-effects";
import { UNUSUAL_HAT_ROWS } from "./unusual-hat-rows";
import { UNUSUAL_TAUNT_WEAPON_ROWS } from "./unusual-taunt-weapon-rows";

/** What TF2 puts the effect on. */
export type UnusualKind = "hat" | "taunt" | "weapon";

export interface UnusualEffect extends UnusualEffectView {
	kind: UnusualKind;
	/** No chest gives it (#1725): it is far wider than a title, or plays at the feet. A copy with it keeps it. */
	out: boolean;
	/** The game's particle system. */
	system: string;
}

export const UNUSUAL_EFFECTS: readonly UnusualEffect[] = [
	...UNUSUAL_HAT_ROWS,
	...UNUSUAL_TAUNT_WEAPON_ROWS,
].map((row) => {
	const [id, kind, system, name, mark] = row.split("|") as [
		string,
		UnusualKind,
		string,
		string,
		string | undefined,
	];
	return { id: Number(id), kind, name, out: mark === "out", system };
});

/** The effects a chest can give a title, building title or gravestone. */
export const UNUSUAL_ROLL_EFFECTS: readonly UnusualEffect[] =
	UNUSUAL_EFFECTS.filter((effect) => !effect.out);

/**
 * The effects of each draw. A dancing player is where TF2 plays a taunt effect
 * itself, so a custom taunt also gets those too wide for a title (`out`).
 */
const DRAWS: Readonly<Record<UnusualDraw, readonly UnusualEffect[]>> = {
	any: UNUSUAL_ROLL_EFFECTS,
	hat: UNUSUAL_ROLL_EFFECTS.filter((effect) => effect.kind === "hat"),
	taunt: UNUSUAL_EFFECTS.filter((effect) => effect.kind === "taunt"),
};

/** The effects a chest can give an item of `type` (#1727): the roll and its odds take these. */
export function unusualRollEffects(
	type: string | null | undefined
): readonly UnusualEffect[] {
	const draw = unusualDraw(type);
	return draw ? DRAWS[draw] : [];
}

const BY_ID = new Map(UNUSUAL_EFFECTS.map((effect) => [effect.id, effect]));

/** The effect with this id, or null for no effect or one not on the list. */
export const unusualEffect = (id: unknown): UnusualEffect | null =>
	(typeof id === "number" && BY_ID.get(id)) || null;

/**
 * The effect as the game snapshot sends it, "<kind> <particle system>"
 * (titan-hud/unusual-pure.sp reads it), or null. The game has a weapon effect
 * only per weapon model: the Scattergun's stands for all.
 */
export function unusualGameSpec(id: unknown): string | null {
	const effect = unusualEffect(id);
	if (!effect) {
		return null;
	}
	const suffix = effect.kind === "weapon" ? "_scattergun" : "";
	return `${effect.kind} ${effect.system}${suffix}`;
}

const viewOf = (effect: UnusualEffect | undefined): UnusualEffectView | null =>
	effect ? { id: effect.id, name: effect.name } : null;

/** The effect with this id as clients get it, or null. */
export const unusualView = (id: unknown): UnusualEffectView | null =>
	viewOf(unusualEffect(id) ?? undefined);

const BY_NAME = new Map(UNUSUAL_EFFECTS.map((effect) => [effect.name, effect]));

/** The effect of this name, for what stored only that: no two share a name. */
export const unusualByName = (name: string): UnusualEffectView | null =>
	viewOf(BY_NAME.get(name));
