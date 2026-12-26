"use client";

// The name of a loadout preset, and the classes that use it by themselves
// (#2024).
import type { LoadoutPresetView } from "@hype/contracts/loadout-presets";
import { PRESET_NAME_MAX, presetLetter } from "@hype/contracts/preset-ids";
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
import { Field, FieldDescription, FieldLabel } from "@hype/ui/components/field";
import { Input } from "@hype/ui/components/input";
import { Spinner } from "@hype/ui/components/spinner";
import { useId, useState } from "react";

import { ClassTicks } from "@/components/tf2/class-picker";

import { presetTitle } from "./equip-words";
import { useEditPreset } from "./use-presets";

const ALL_CLASSES = WEAPON_CLASSES.map(({ id }) => id);

const idsOf = (classTypes: readonly number[]): WeaponClassId[] =>
	WEAPON_CLASSES.filter(({ classType }) => classTypes.includes(classType)).map(
		({ id }) => id
	);

function PresetForm({
	onDone,
	preset,
}: {
	onDone: () => void;
	preset: LoadoutPresetView;
}) {
	const id = useId();
	const [name, setName] = useState(preset.named ? preset.name : "");
	const [classes, setClasses] = useState(() => idsOf(preset.classes));
	const save = useEditPreset();
	return (
		<form
			className="space-y-5"
			onSubmit={(event) => {
				event.preventDefault();
				save.mutate(
					{
						change: {
							classes: WEAPON_CLASSES.filter((c) => classes.includes(c.id)).map(
								({ classType }) => classType
							),
							name: name.trim() || null,
						},
						id: preset.id,
					},
					{ onSuccess: onDone }
				);
			}}
		>
			<Field>
				<FieldLabel htmlFor={id}>Name</FieldLabel>
				<Input
					autoComplete="off"
					id={id}
					maxLength={PRESET_NAME_MAX}
					onChange={(event) => setName(event.target.value)}
					placeholder={presetLetter(preset.id)}
					value={name}
				/>
				<FieldDescription>
					In game, type !preset and the name to use it.
				</FieldDescription>
			</Field>
			<div className="space-y-2">
				<p className="font-medium text-sm">Use it by itself on</p>
				<ClassTicks can={ALL_CLASSES} onChange={setClasses} ticked={classes} />
				<p className="text-muted-foreground text-sm">
					You switch to this preset when you play one of these classes. A preset
					you picked for a server goes first.
				</p>
			</div>
			<DialogFooter>
				<Button disabled={save.isPending} type="submit">
					{save.isPending ? <Spinner /> : null}
					Save
				</Button>
			</DialogFooter>
		</form>
	);
}

export function PresetSettingsDialog({
	onOpenChange,
	open,
	preset,
}: {
	onOpenChange: (open: boolean) => void;
	open: boolean;
	preset: LoadoutPresetView;
}) {
	return (
		<Dialog onOpenChange={onOpenChange} open={open}>
			<DialogContent className="sm:max-w-lg">
				<DialogHeader>
					<DialogTitle>{presetTitle(preset.name)}</DialogTitle>
					<DialogDescription>
						Give it a name, and pick the classes that use it.
					</DialogDescription>
				</DialogHeader>
				<PresetForm
					key={preset.id}
					onDone={() => onOpenChange(false)}
					preset={preset}
				/>
			</DialogContent>
		</Dialog>
	);
}
