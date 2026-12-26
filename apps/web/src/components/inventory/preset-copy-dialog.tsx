"use client";

// "Copy to" of a loadout preset (#2024): one class to other classes, or the
// whole preset over other presets.
import type { LoadoutPresetView } from "@hype/contracts/loadout-presets";
import { loadoutLayer, PRESET_CLASS_MAX } from "@hype/contracts/preset-ids";
import {
	WEAPON_CLASSES,
	type WeaponClassId,
} from "@hype/contracts/weapon-loadout";
import { Button } from "@hype/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { OptionSelect } from "@hype/ui/components/option-select";
import { Spinner } from "@hype/ui/components/spinner";
import { useState } from "react";

import { RollChoices } from "@/components/studio/randomize/roll-choices";
import { Choice } from "@/components/tf2/choice";
import { ClassTicks } from "@/components/tf2/class-picker";

import { presetTitle } from "./equip-words";
import { type PresetCopy, useCopyPreset } from "./use-presets";

/** The server takes this many targets at a time. */
const TARGETS_MAX = PRESET_CLASS_MAX + 1;

const KINDS = [
	{ id: "presets", name: "To other presets" },
	{ id: "classes", name: "To other classes" },
] as const;

const list = new Intl.ListFormat("en");

const typeOf = (id: WeaponClassId | ""): number =>
	WEAPON_CLASSES.find((c) => c.id === id)?.classType ?? 0;

export function PresetCopyDialog({
	cls,
	onOpenChange,
	open,
	preset,
	presets,
}: {
	/** The class on screen, "" for all of them. */
	cls: WeaponClassId | "";
	onOpenChange: (open: boolean) => void;
	open: boolean;
	preset: LoadoutPresetView;
	presets: readonly LoadoutPresetView[];
}) {
	const [kind, setKind] = useState<"classes" | "presets">(
		cls ? "classes" : "presets"
	);
	const [picked, setPicked] = useState<WeaponClassId | "" | null>(null);
	const [classes, setClasses] = useState<WeaponClassId[]>([]);
	const [ids, setIds] = useState<number[]>([]);
	const copy = useCopyPreset();

	const from = picked ?? cls;
	const others = presets.filter(({ id }) => id !== preset.id);
	const toClasses = WEAPON_CLASSES.filter(
		({ id }) => id !== from && classes.includes(id)
	);
	const toPresets = others.filter(({ id }) => ids.includes(id));
	const vars: PresetCopy =
		kind === "classes"
			? {
					from: loadoutLayer(preset.id, typeOf(from)),
					to: toClasses.map(({ classType }) =>
						loadoutLayer(preset.id, classType)
					),
					what: list.format(toClasses.map(({ name }) => name)),
				}
			: {
					from: preset.id,
					to: toPresets.map(({ id }) => id),
					what: list.format(toPresets.map(({ name }) => presetTitle(name))),
				};

	return (
		<Dialog onOpenChange={onOpenChange} open={open}>
			<DialogContent className="sm:max-w-lg">
				<DialogHeader>
					<DialogTitle>Copy {presetTitle(preset.name)}</DialogTitle>
					<DialogDescription>
						What is there now is replaced. You can undo it.
					</DialogDescription>
				</DialogHeader>
				<div className="space-y-4">
					<RollChoices
						choices={KINDS}
						label="Copy"
						onChange={setKind}
						value={kind}
					/>
					{kind === "classes" ? (
						<>
							<div className="space-y-1.5">
								<p className="font-medium text-muted-foreground text-xs">
									From
								</p>
								<OptionSelect
									aria-label="Copy from"
									className="w-full"
									onValueChange={(value) =>
										setPicked(
											WEAPON_CLASSES.find(({ id }) => id === value)?.id ?? ""
										)
									}
									options={[
										{ label: "The items for all classes", value: "all" },
										...WEAPON_CLASSES.map(({ id, name }) => ({
											label: name,
											value: id,
										})),
									]}
									value={from || "all"}
								/>
							</div>
							<ClassTicks
								can={WEAPON_CLASSES.map(({ id }) => id).filter(
									(id) => id !== from
								)}
								onChange={setClasses}
								ticked={toClasses.map(({ id }) => id)}
							/>
							<p className="text-muted-foreground text-xs">
								TF2 weapons, hats and taunts are not copied here: each class has
								its own.
							</p>
						</>
					) : (
						<fieldset
							aria-label="Copy to these presets"
							className="flex flex-wrap gap-1"
						>
							{others.length === 0 ? (
								<p className="text-muted-foreground text-sm">
									This is your only preset. Use Duplicate to make a second one.
								</p>
							) : null}
							{others.map(({ id, name }) => {
								const on = ids.includes(id);
								return (
									<Choice
										className="h-9 max-w-full truncate bg-muted px-3 text-sm pointer-coarse:h-11"
										disabled={!on && ids.length >= TARGETS_MAX}
										key={id}
										on={on}
										onClick={() =>
											setIds(
												on ? ids.filter((one) => one !== id) : [...ids, id]
											)
										}
									>
										{presetTitle(name)}
									</Choice>
								);
							})}
						</fieldset>
					)}
				</div>
				<DialogFooter>
					<Button
						disabled={copy.isPending || vars.to.length === 0}
						onClick={() =>
							copy.mutate(vars, { onSuccess: () => onOpenChange(false) })
						}
					>
						{copy.isPending ? <Spinner /> : null}
						Copy
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
