"use client";

import { Button } from "@hype/ui/components/button";
import { cn } from "@hype/ui/lib/utils";
import { ItemTile } from "@/components/items/item-tile";
import { useT } from "@/i18n/provider";
import type { Translate } from "@/i18n/translate";
import {
	BOTH_RAGDOLL_SLOTS,
	isRagdoll,
	type NamedPreset,
	presetName,
} from "./equip-words";
import { EmptySlotMark, slotItem, slotText } from "./loadout-slot-tile";
import type { LoadoutSlotDef, LoadoutSlotView } from "./types";

const LEGEND = "mb-1.5 font-medium text-sm";
/** "Emote 3" is drawn as its number: the key pressed in game. */
const NUMBERED = /\s(\d+)$/;

/** A preset without a name of the player's own shows its letter (#2024). */
const isLetter = ({ name }: Pick<NamedPreset, "name">): boolean =>
	name.length === 1;

/** "Loadout B, in use", or the player's own name for it. */
function choiceLabel(t: Translate, name: string, inUse: boolean): string {
	if (isLetter({ name })) {
		return inUse
			? t("Loadout {letter}, in use", { letter: name })
			: t("Loadout {letter}", { letter: name });
	}
	return inUse ? t("{name}, in use", { name }) : name;
}

/** "You use Loadout B now.", or the player's own name for it. */
export const nowInUse = (t: Translate, name: string): string =>
	isLetter({ name })
		? t("You use Loadout {letter} now.", { letter: name })
		: t("You use {name} now.", { name });

/** The player's loadouts, one tap each; the dot marks the one in use. */
export function LoadoutChoice({
	active,
	onPick,
	preset,
	presets,
}: {
	active: number;
	onPick: (preset: number) => void;
	preset: number;
	presets: readonly NamedPreset[];
}) {
	const t = useT();
	const letters = presets.length <= 8 && presets.every(isLetter);
	return (
		<fieldset className="min-w-0 shrink-0">
			<legend className={LEGEND}>{t("Loadout")}</legend>
			<div
				className={
					letters
						? "grid grid-cols-8 gap-1.5"
						: "flex max-h-32 flex-wrap gap-1.5 overflow-y-auto"
				}
			>
				{presets.map(({ id, name }) => (
					<Button
						aria-label={choiceLabel(t, name, id === active)}
						aria-pressed={id === preset}
						className={cn(
							"relative h-10 sm:h-9",
							letters ? "px-0" : "min-w-10 max-w-full px-3"
						)}
						key={id}
						onClick={() => onPick(id)}
						variant={id === preset ? "default" : "outline"}
					>
						<span className="truncate">{name}</span>
						{id === active ? (
							<span
								aria-hidden="true"
								className="absolute top-1 right-1 size-1.5 rounded-full bg-success"
							/>
						) : null}
					</Button>
				))}
			</div>
			<p className="mt-1.5 text-muted-foreground text-xs">
				{nowInUse(t, presetName(presets, active))}
			</p>
		</fieldset>
	);
}

function SlotButton({
	def,
	onPick,
	picked,
	view,
}: {
	def: LoadoutSlotDef;
	onPick: () => void;
	picked: boolean;
	/** What is in the slot now; undefined while that is not known. */
	view: LoadoutSlotView | undefined;
}) {
	const number = NUMBERED.exec(def.label)?.[1];
	const shown = view ? slotItem(view) : null;
	const text = view ? slotText(view) : def.label;
	const key = number ? (
		<span className="absolute top-0.5 left-1.5 font-semibold text-xs tabular-nums">
			{number}
		</span>
	) : null;
	const ring = picked && "outline-2 outline-primary";
	return (
		<button
			aria-label={text}
			aria-pressed={picked}
			className="grid min-w-0 content-start gap-1 rounded-[13px] text-center outline-none focus-visible:ring-2 focus-visible:ring-ring"
			onClick={onPick}
			title={text}
			type="button"
		>
			{shown ? (
				<ItemTile
					badge={key}
					className={cn(ring)}
					item={shown}
					preview={false}
					size="fill"
					tooltip={false}
				/>
			) : (
				<span
					className={cn(
						"relative flex aspect-square items-center justify-center rounded-[13px] border-2 border-border border-dashed p-1.5",
						ring
					)}
				>
					{view ? <EmptySlotMark slot={view} /> : null}
					{key}
				</span>
			)}
			{number ? null : (
				<span className="text-[11px] text-muted-foreground leading-tight">
					{def.label}
				</span>
			)}
		</button>
	);
}

/**
 * The slots an item fits, each with what is in it now. An item with one slot
 * has nothing to pick: it only says what it replaces.
 */
export function SlotChoice({
	onPick,
	picked,
	slots,
	views,
}: {
	onPick: (slots: number[]) => void;
	picked: number[];
	slots: LoadoutSlotDef[];
	views: LoadoutSlotView[] | undefined;
}) {
	const t = useT();
	const viewOf = (slot: number) => views?.find((v) => v.slot === slot);
	const now = picked.flatMap((slot) => viewOf(slot) ?? []);
	const groups = [...new Set(slots.map((s) => s.group))].map((name) => ({
		defs: slots.filter((s) => s.group === name),
		name,
	}));
	const both = picked.length > 1;
	return (
		<>
			{slots.length > 1
				? groups.map(({ defs, name }) => (
						<fieldset className="min-w-0 shrink-0" key={name}>
							<legend className={LEGEND}>
								{groups.length > 1 ? name : t("Slot")}
							</legend>
							<div
								className={cn(
									"grid grid-cols-4 gap-2",
									defs.length > 4 && "sm:grid-cols-8"
								)}
							>
								{defs.map((def) => (
									<SlotButton
										def={def}
										key={def.slot}
										onPick={() => onPick([def.slot])}
										picked={picked.includes(def.slot)}
										view={viewOf(def.slot)}
									/>
								))}
							</div>
							{isRagdoll(defs) ? (
								<Button
									aria-pressed={both}
									className="mt-2"
									onClick={() => onPick(BOTH_RAGDOLL_SLOTS)}
									size="sm"
									variant={both ? "default" : "outline"}
								>
									{t("Use both slots")}
								</Button>
							) : null}
						</fieldset>
					))
				: null}
			{now.length > 0 ? (
				<p className="shrink-0 text-muted-foreground text-sm" role="status">
					{t("Now in {items}", { items: now.map(slotText).join(" · ") })}
				</p>
			) : null}
		</>
	);
}
