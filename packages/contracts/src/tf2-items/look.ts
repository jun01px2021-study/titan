// Which skins, wears and unusual effects an item can have, read from
// skins.json and unusuals.json (./skin). The shared skin, wear and effect
// control offers exactly these, and the server refuses anything else, so both
// use the functions here.

import {
	type ItemLook,
	type SkinGrade,
	type SkinsFile,
	type UnusualsFile,
	WEAR_NAMES,
	WEARS,
	type Wear,
} from "./skin";

/** Items the control and the checks know. */
export const LOOK_ITEM_KINDS = [
	"weapon",
	"cosmetic",
	"taunt",
	"warpaint",
] as const;
export type LookItemKind = (typeof LOOK_ITEM_KINDS)[number];

export interface LookItem {
	/** The item's defindex; a war paint's is that of its tool. */
	defindex: number;
	kind: LookItemKind;
}

/** One skin an item can have. */
export interface SkinChoice {
	grade: SkinGrade | null;
	id: number;
	name: string;
	/** Its picture on this item, or its own; null while there is none. */
	picture: string | null;
	wears: readonly Wear[];
}

/** One unusual effect an item can have. */
export interface EffectChoice {
	id: number;
	name: string;
}

/**
 * TF2 lists each stock weapon twice or more: as the class starts with it and
 * as the copy that can be renamed and skinned (the Scattergun is 13 and 200).
 * The skin data may name either, so they count as one weapon here.
 */
const SAME_WEAPON: readonly (readonly number[])[] = [
	[0, 190],
	[1, 191],
	[2, 192],
	[3, 193],
	[4, 194],
	[5, 195],
	[6, 196],
	[7, 197],
	[8, 198],
	[9, 10, 11, 12, 199],
	[13, 200],
	[14, 201],
	[15, 202],
	[16, 203],
	[17, 204],
	[18, 205],
	[19, 206],
	[20, 207],
	[21, 208],
	[22, 23, 209],
	[24, 210],
	[29, 211],
	[30, 212],
];

/** Every defindex that is the same weapon as this one, itself included. */
export function sameWeapon(defindex: number): readonly number[] {
	return (
		SAME_WEAPON.find((weapons) => weapons.includes(defindex)) ?? [defindex]
	);
}

const byName = (a: { name: string }, b: { name: string }) =>
	a.name.localeCompare(b.name, "en");

/** The skins an item can have, by name. */
export function skinsOf(
	file: Pick<SkinsFile, "legacy" | "skins">,
	item: LookItem
): SkinChoice[] {
	if (item.kind === "cosmetic" || item.kind === "taunt") {
		return [];
	}
	const old = file.legacy[String(item.defindex)];
	const weapons =
		item.kind === "weapon" ? sameWeapon(old?.weapon ?? item.defindex) : [];
	return Object.entries(file.skins)
		.filter(([, skin]) =>
			item.kind === "warpaint"
				? skin.warPaint === item.defindex
				: skin.weapons.some((weapon) => weapons.includes(weapon))
		)
		.map(([id, skin]) => {
			const onWeapon = weapons.find((weapon) => skin.pictures?.[weapon]);
			return {
				grade: skin.grade,
				id: Number(id),
				name: skin.name,
				picture:
					(onWeapon === undefined ? undefined : skin.pictures?.[onWeapon]) ??
					skin.picture,
				wears: skin.wears,
			};
		})
		.sort(byName);
}

/** The wears on offer, best first: those of the picked skin, or every wear
 * any of the skins comes in while none is picked. */
export function wearsOf(
	skins: readonly SkinChoice[],
	skin: number | undefined
): Wear[] {
	const from =
		skin === undefined ? skins : skins.filter((choice) => choice.id === skin);
	return WEARS.filter((wear) =>
		from.some((choice) => choice.wears.includes(wear))
	);
}

/**
 * The unusual effects an item can have, by name. A weapon with no skin has no
 * effect either: TF2 only gives them to skinned weapons and war paints.
 */
export function effectsOf(
	file: Pick<UnusualsFile, "hat" | "taunt" | "weapon">,
	item: LookItem,
	skins: readonly SkinChoice[]
): EffectChoice[] {
	return item.kind === "weapon" && skins.length === 0
		? []
		: effectsOfKind(file, item.kind);
}

/** Every effect TF2 has for this kind of item. Titan's servers put any of
 * them on any item of the kind (#1726), also where TF2 never did. */
export function effectsOfKind(
	file: Pick<UnusualsFile, "hat" | "taunt" | "weapon">,
	kind: LookItemKind
): EffectChoice[] {
	const kinds = {
		cosmetic: file.hat,
		taunt: file.taunt,
		warpaint: file.weapon,
		weapon: file.weapon,
	};
	return Object.entries(kinds[kind])
		.map(([id, name]) => ({ id: Number(id), name }))
		.sort(byName);
}

const HAT_REGIONS: readonly string[] = ["hat", "whole_head"];

/**
 * Whether an effect sits where TF2 itself never puts one, so it only shows on
 * Titan's servers and can't be traded: on a weapon without a skin, or on a
 * cosmetic that is no hat. `regions` is where a cosmetic sits; one whose
 * place isn't known is given the benefit of the doubt.
 */
export function onlyOnTitan(
	kind: LookItemKind,
	{ effect, skin }: ItemLook,
	regions?: readonly string[]
): boolean {
	if (effect === undefined) {
		return false;
	}
	if (kind === "weapon") {
		return skin === undefined;
	}
	return (
		kind === "cosmetic" &&
		regions !== undefined &&
		!regions.some((region) => HAT_REGIONS.includes(region))
	);
}

/** The look with a new skin (undefined takes it off), without a wear the new
 * skin does not come in. */
export function withSkin(
	look: ItemLook,
	skin: number | undefined,
	skins: readonly SkinChoice[]
): ItemLook {
	const { skin: _old, wear, ...rest } = look;
	const kept =
		wear !== undefined && wearsOf(skins, skin).includes(wear) ? { wear } : {};
	return { ...rest, ...kept, ...(skin === undefined ? {} : { skin }) };
}

export interface LookProblem {
	field: keyof ItemLook;
	message: string;
}

/** What is wrong with the skin and wear of an item one player has. */
export function skinProblems(
	look: ItemLook,
	skins: readonly SkinChoice[]
): LookProblem[] {
	const { skin, wear } = look;
	if (skin === undefined) {
		return wear === undefined
			? []
			: [{ field: "wear", message: "A wear needs a skin" }];
	}
	const picked = skins.find((choice) => choice.id === skin);
	if (!picked) {
		return [
			{ field: "skin", message: `This item doesn't come in skin ${skin}` },
		];
	}
	if (wear !== undefined && !picked.wears.includes(wear)) {
		return [
			{
				field: "wear",
				message: `${picked.name} doesn't come in ${WEAR_NAMES[wear]}`,
			},
		];
	}
	return [];
}
