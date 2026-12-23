"use client";

// The one control for a TF2 item's skin, wear and unusual effect, used by the
// Outpost and the loadout builder. It offers only what exists for the item,
// and shows nothing for an item that has none of them. On an item someone is
// looking for ("wanted"), a field left alone means any.
//
//   <ItemLookFields
//     item={{ defindex: 200, kind: "weapon" }}
//     mode="wanted"
//     onChange={setLook}
//     value={look}
//   />

import {
	type LookItem,
	type SkinChoice,
	wearsOf,
	withSkin,
} from "@hype/contracts/tf2-items/look";
import {
	type ItemLook,
	WEAR_NAMES,
	WEARS,
	type Wear,
} from "@hype/contracts/tf2-items/skin";
import { Button } from "@hype/ui/components/button";
import { Label } from "@hype/ui/components/label";
import { OptionSelect } from "@hype/ui/components/option-select";
import { cn } from "@hype/ui/lib/utils";
import { type ReactNode, useId } from "react";

import { type LookOption, LookSelect } from "./look-select";
import { type ItemLookChoices, useItemLook } from "./use-item-look";

export type ItemLookField = keyof ItemLook;
/** "owned": an item someone has. "wanted": one to look for. */
export type ItemLookMode = "owned" | "wanted";

const ALL_FIELDS: readonly ItemLookField[] = ["skin", "wear", "effect"];

const WORDS = {
	owned: {
		effect: "No effect",
		skin: "No skin",
		wear: "Not set",
	},
	wanted: {
		effect: "Any effect",
		skin: "Any skin",
		wear: "Any wear",
	},
} as const satisfies Record<ItemLookMode, Record<ItemLookField, string>>;

const LOADING = "Loading";

/** The fields of an item side by side, as many as fit. */
export const LOOK_GRID =
	"grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(11rem,100%),1fr))] gap-3";

/** "elite" as "Elite grade". */
function gradeText({ grade }: SkinChoice): string | undefined {
	return grade
		? `${grade.charAt(0).toUpperCase()}${grade.slice(1)} grade`
		: undefined;
}

function skinOptions(skins: readonly SkinChoice[]): LookOption[] {
	const pictures = skins.some((skin) => skin.picture);
	return skins.map((skin) => ({
		id: skin.id,
		name: skin.name,
		note: gradeText(skin),
		picture: pictures ? skin.picture : undefined,
	}));
}

/** TF2 has a few effects under one name; their number tells them apart. */
function effectOptions(effects: readonly LookOption[]): LookOption[] {
	const seen = new Map<string, number>();
	for (const { name } of effects) {
		seen.set(name, (seen.get(name) ?? 0) + 1);
	}
	return effects.map((effect) => ({
		...effect,
		note: (seen.get(effect.name) ?? 0) > 1 ? `Effect ${effect.id}` : undefined,
	}));
}

/** The look with one field set, or taken off. */
function patched<K extends ItemLookField>(
	look: ItemLook,
	field: K,
	value: ItemLook[K]
): ItemLook {
	const next: ItemLook = { ...look };
	if (value === undefined) {
		delete next[field];
	} else {
		next[field] = value;
	}
	return next;
}

export function LookField({
	children,
	id,
	label,
}: {
	children: ReactNode;
	id: string;
	label: string;
}) {
	return (
		<div className="min-w-0 space-y-1.5">
			<Label htmlFor={id}>{label}</Label>
			{children}
		</div>
	);
}

/** A picked id the item data no longer lists stays on the control, so it can
 * be seen and taken off. */
function withPicked(
	options: LookOption[],
	id: number | undefined,
	what: string
): LookOption[] {
	return id === undefined || options.some((option) => option.id === id)
		? options
		: [{ id, name: `${what} ${id}` }, ...options];
}

interface ItemLookFieldsProps {
	/** Offers every effect of the item's kind, also where TF2 never puts one:
	 * Titan's servers show it (#1726). */
	anyEffect?: boolean;
	className?: string;
	/** The fields to show; all three when left out. */
	fields?: readonly ItemLookField[];
	/** Null while no item is picked. */
	item: LookItem | null;
	mode: ItemLookMode;
	onChange: (next: ItemLook) => void;
	value: ItemLook;
}

export function ItemLookFields({
	anyEffect,
	className,
	item,
	...props
}: ItemLookFieldsProps) {
	const choices = useItemLook(item, anyEffect);
	if (!item) {
		return null;
	}
	if (choices.state === "failed") {
		return (
			<div
				className={cn("flex flex-wrap items-center gap-2 text-sm", className)}
				role="alert"
			>
				<p className="text-muted-foreground">
					The skins and effects didn't load.
				</p>
				<Button onClick={choices.retry} size="sm" variant="secondary">
					Try again
				</Button>
			</div>
		);
	}
	return (
		<LoadedFields
			{...props}
			choices={choices}
			className={className}
			item={item}
		/>
	);
}

/** A war paint is one skin: there is nothing to pick, and it goes with
 * whatever else is picked. */
function onlySkin(
	item: LookItem,
	skins: readonly SkinChoice[]
): number | undefined {
	return item.kind === "warpaint" && skins.length === 1
		? skins[0]?.id
		: undefined;
}

/** The fields an item has something to pick for, or has a pick in. */
function hasField(
	field: ItemLookField,
	item: LookItem,
	{ effects, skins, state }: ItemLookChoices,
	value: ItemLook,
	wears: readonly Wear[]
): boolean {
	const loading = state === "loading";
	switch (field) {
		case "effect":
			return loading || effects.length > 0 || value.effect !== undefined;
		case "skin":
			return (
				(item.kind === "weapon" && loading) ||
				(onlySkin(item, skins) === undefined &&
					(skins.length > 0 || value.skin !== undefined))
			);
		default:
			return wears.length > 0;
	}
}

function LoadedFields({
	choices,
	className,
	fields = ALL_FIELDS,
	item,
	mode,
	onChange,
	value,
}: Omit<ItemLookFieldsProps, "anyEffect"> & {
	choices: ItemLookChoices;
	item: LookItem;
}) {
	const id = useId();
	const { effects, skins } = choices;
	const loading = choices.state === "loading";
	const words = WORDS[mode];
	const fixed = onlySkin(item, skins);
	const skin = fixed ?? value.skin;
	// A weapon someone has gets its wear with its skin.
	const wears =
		mode === "owned" && skin === undefined ? [] : wearsOf(skins, skin);
	const shown = ALL_FIELDS.filter(
		(field) =>
			fields.includes(field) && hasField(field, item, choices, value, wears)
	);
	const change = (next: ItemLook) =>
		onChange(fixed === undefined ? next : { ...next, skin: fixed });
	const pickSkin = (next: number | undefined) => {
		const look = withSkin(value, next, skins);
		const bare = mode === "owned" && next === undefined;
		change(bare ? patched(look, "wear", undefined) : look);
	};
	if (shown.length === 0) {
		return null;
	}

	return (
		<div
			aria-busy={loading}
			className={cn(LOOK_GRID, className)}
			data-slot="item-look"
		>
			{shown.includes("skin") ? (
				<LookField id={`${id}-skin`} label="Skin">
					<LookSelect
						disabled={loading}
						id={`${id}-skin`}
						label="Skin"
						none={words.skin}
						onPick={pickSkin}
						options={withPicked(skinOptions(skins), value.skin, "Skin")}
						placeholder={loading ? LOADING : words.skin}
						search="Search skins"
						value={loading ? undefined : value.skin}
					/>
				</LookField>
			) : null}
			{shown.includes("wear") ? (
				<LookField id={`${id}-wear`} label="Wear">
					<OptionSelect
						id={`${id}-wear`}
						onValueChange={(next) =>
							change(patched(value, "wear", wearOf(next)))
						}
						options={[
							{ label: words.wear, value: "" },
							...wears.map((wear) => ({
								label: WEAR_NAMES[wear],
								value: String(wear),
							})),
						]}
						value={value.wear === undefined ? "" : String(value.wear)}
					/>
				</LookField>
			) : null}
			{shown.includes("effect") ? (
				<LookField id={`${id}-effect`} label="Unusual effect">
					<LookSelect
						disabled={loading}
						id={`${id}-effect`}
						label="Unusual effect"
						none={words.effect}
						onPick={(effect) => change(patched(value, "effect", effect))}
						options={withPicked(effectOptions(effects), value.effect, "Effect")}
						placeholder={loading ? LOADING : words.effect}
						search="Search effects"
						value={loading ? undefined : value.effect}
					/>
				</LookField>
			) : null}
		</div>
	);
}

function wearOf(text: string): Wear | undefined {
	return WEARS.find((wear) => String(wear) === text);
}
