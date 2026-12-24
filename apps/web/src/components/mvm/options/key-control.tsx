"use client";

// One control for every kind of key a mission file can hold (#919, #1618).
// Blocks inside blocks come from ./key-fields, which draws these.

import { ColorPicker } from "@hype/ui/components/color-picker";
import { Input } from "@hype/ui/components/input";
import { Label } from "@hype/ui/components/label";
import { type ComponentType, useId, useState } from "react";

import { hexOfRgb, rgbOfHex } from "@/lib/mvm/colors";
import { textOf } from "@/lib/mvm/key-nodes";
import { BOT_CLASSES } from "@/lib/mvm/mission";
import { FLAG_GROUPS } from "@/lib/mvm/robot-flags";
import { classLabel } from "@/lib/mvm/robots";

import { ChipField } from "../chip-field";
import { ChoiceField, PickField, TextField, ToggleField } from "../fields";
import { AttributeItemDialog } from "../item-pick";
import { NumberField } from "../number-field";
import { TOUCH_ROW } from "../touch";
import { AttributePicker } from "./attribute-picker";
import { ConditionField } from "./condition-field";
import { FieldLabel } from "./field-label";
import {
	AttributesControl,
	LinesControl,
	PairsControl,
	RawControl,
} from "./key-block-controls";
import type { KeyControlProps } from "./key-look";
import { fieldSays } from "./key-units";
import { NameField, PickButton } from "./name-field";
import { nameKindOf } from "./name-kinds";
import { OutputControl } from "./output-control";

/** Choices up to this many stand side by side; more go in a menu. */
const TILES = 6;

const SLOTS = [
	["primary", "Primary"],
	["secondary", "Secondary"],
	["melee", "Melee"],
	["building", "Building"],
	["pda", "PDA"],
	["pda2", "Second PDA"],
	["utility", "Utility"],
	["action", "Action"],
	["head", "Hat"],
	["misc", "Cosmetic"],
	["misc2", "Second cosmetic"],
	["taunt", "Taunt"],
] as const;

interface Option {
	label: string;
	rafmod?: boolean;
	value: string;
}

/** The options with the value as the file has it, whatever its case. */
function optionsFor(options: readonly Option[], value: string): Option[] {
	let known = value === "";
	const own = options.map((option) => {
		const same = option.value.toLowerCase() === value.trim().toLowerCase();
		known ||= same;
		return same ? { ...option, value } : option;
	});
	return known ? own : [...own, { label: value, value }];
}

function FlagControl({ look, node, onChange }: KeyControlProps) {
	const value = textOf(node).trim();
	return (
		<ToggleField
			{...look}
			checked={value !== "" && value !== "0"}
			onChange={(on) => onChange(on ? "1" : "0")}
		/>
	);
}

function NumberControl({ info, look, node, onChange }: KeyControlProps) {
	const { fallback, max, min, step } = info;
	const by = step ?? (max !== undefined && max <= 1 ? 0.05 : 1);
	return (
		<NumberField
			{...look}
			blank={fallback || undefined}
			onChange={onChange}
			range={{ max, min, step: by }}
			says={(value) => fieldSays(info, value)}
			slider={
				max === undefined || min === undefined
					? undefined
					: { max, min, step: by }
			}
			start={Number(fallback) || min || 0}
			value={textOf(node)}
		/>
	);
}

function ChoiceControl({ info, look, node, onChange }: KeyControlProps) {
	const value = textOf(node);
	const options = optionsFor(info.choices ?? [], value);
	return options.length <= TILES ? (
		<ChoiceField
			{...look}
			onChange={onChange}
			options={options}
			value={value}
		/>
	) : (
		<PickField {...look} onChange={onChange} options={options} value={value} />
	);
}

/** More than one of a list, with a comma between them in the file. */
function SeveralControl({ info, look, node, onChange }: KeyControlProps) {
	const choices = info.choices ?? [];
	const value = textOf(node)
		.split(",")
		.map((name) => name.trim())
		.filter(Boolean);
	return (
		<ChipField
			{...look}
			addLabel="Another one"
			lookOf={(name) => ({
				group: info.group,
				label: choices.find((choice) => choice.value === name)?.label ?? name,
				tip: `In the file: ${name}`,
			})}
			onChange={(names) => onChange(names.join(","))}
			options={choices.map((choice) => choice.value)}
			value={value}
		/>
	);
}

const SLOT_OPTIONS = SLOTS.map(([value, label]) => ({ label, value }));
const CLASS_OPTIONS = BOT_CLASSES.map((value) => ({
	label: classLabel(value),
	value,
}));

function SlotControl({ look, node, onChange }: KeyControlProps) {
	const value = textOf(node);
	return (
		<PickField
			{...look}
			onChange={onChange}
			options={optionsFor(SLOT_OPTIONS, value)}
			value={value}
		/>
	);
}

function ClassControl({ look, node, onChange }: KeyControlProps) {
	const value = textOf(node);
	return (
		<PickField
			{...look}
			onChange={onChange}
			options={optionsFor(CLASS_OPTIONS, value)}
			value={value}
		/>
	);
}

const AXES = ["X", "Y", "Z"] as const;
/** Pitch, yaw and roll. */
const TURNS = ["Up or down", "Left or right", "Sideways"] as const;
const GAP = /\s+/;

/** One of three numbers; it keeps what is typed until it loses focus. */
function OneNumber({
	name,
	onChange,
	value,
}: {
	name: string;
	onChange: (text: string) => void;
	value: string;
}) {
	const id = useId();
	const [typed, setTyped] = useState<string | null>(null);
	return (
		<div className="grid min-w-0 gap-1">
			<Label className="text-muted-foreground text-xs" htmlFor={id}>
				{name}
			</Label>
			{/* No number pad: on an iPhone it has no minus. */}
			<Input
				className={TOUCH_ROW}
				id={id}
				onBlur={() => setTyped(null)}
				onChange={(event) => {
					setTyped(event.target.value);
					onChange(event.target.value);
				}}
				value={typed ?? value}
			/>
		</div>
	);
}

function ThreeNumbers({
	look,
	names,
	node,
	onChange,
	unit,
}: KeyControlProps & { names: readonly string[]; unit: string }) {
	const parts = textOf(node).trim().split(GAP);
	const set = (at: number, text: string) =>
		onChange(
			names
				.map((_, other) => (other === at ? text.trim() : parts[other]) || "0")
				.join(" ")
		);
	return (
		<fieldset className="grid min-w-0 gap-1.5">
			<legend className="mb-1.5">
				<FieldLabel {...look}>
					<span className="text-muted-foreground text-xs">{unit}</span>
				</FieldLabel>
			</legend>
			<div className="grid grid-cols-3 gap-1.5">
				{names.map((name, at) => (
					<OneNumber
						key={name}
						name={name}
						onChange={(text) => set(at, text)}
						value={parts[at] ?? ""}
					/>
				))}
			</div>
		</fieldset>
	);
}

const VectorControl = (props: KeyControlProps) => (
	<ThreeNumbers {...props} names={AXES} unit="Units" />
);
const AnglesControl = (props: KeyControlProps) => (
	<ThreeNumbers {...props} names={TURNS} unit="Degrees" />
);

function ColorControl({ look, node, onChange }: KeyControlProps) {
	return (
		<div className="flex flex-wrap items-center justify-between gap-2">
			<FieldLabel {...look} />
			<ColorPicker
				label={look.label}
				onValueChange={(hex) => onChange(rgbOfHex(hex))}
				value={hexOfRgb(textOf(node))}
			/>
		</div>
	);
}

const ConditionControl = ({ look, node, onChange }: KeyControlProps) => (
	<ConditionField
		{...look}
		onPick={(info) => onChange(`${info.number}`)}
		onType={onChange}
		value={textOf(node)}
	/>
);
const ConditionNameControl = ({ look, node, onChange }: KeyControlProps) => (
	<ConditionField
		{...look}
		onPick={(info) => onChange(info.name)}
		onType={onChange}
		value={textOf(node)}
	/>
);

function AttributeControl({ look, node, onChange }: KeyControlProps) {
	const [open, setOpen] = useState(false);
	return (
		<TextField {...look} onChange={onChange} value={textOf(node)}>
			<PickButton label={look.label} onClick={() => setOpen(true)} />
			<AttributePicker
				names={[textOf(node)]}
				onOpenChange={setOpen}
				onPick={onChange}
				open={open}
			/>
		</TextField>
	);
}

function ItemControl({ look, node, onChange }: KeyControlProps) {
	const [open, setOpen] = useState(false);
	return (
		<TextField {...look} onChange={onChange} value={textOf(node)}>
			<PickButton label={look.label} onClick={() => setOpen(true)} />
			<AttributeItemDialog
				cls={null}
				names={[textOf(node)]}
				onOpenChange={setOpen}
				onPick={onChange}
				open={open}
			/>
		</TextField>
	);
}

/** A name from one of the lists: icons, spawn points, map objects… */
function NameControl({ info, look, node, onChange }: KeyControlProps) {
	return (
		<NameField
			{...look}
			kind={nameKindOf(info) ?? "entity"}
			onChange={onChange}
			value={textOf(node)}
		/>
	);
}

const TRAIT_OPTIONS = FLAG_GROUPS.flatMap(({ flags }) =>
	flags.map(({ flag, label }) => ({ label, value: flag as string }))
);

/** A robot's trait, under the names the robot's own settings give it. */
function TraitControl({ look, node, onChange }: KeyControlProps) {
	const value = textOf(node);
	return (
		<PickField
			{...look}
			onChange={onChange}
			options={optionsFor(TRAIT_OPTIONS, value)}
			value={value}
		/>
	);
}

/** Plain text, or a name when the key says it holds one. */
function TextControl(props: KeyControlProps) {
	const { info, look, node, onChange } = props;
	if (nameKindOf(info)) {
		return <NameControl {...props} />;
	}
	if (info.key === "Attributes") {
		return <TraitControl {...props} />;
	}
	if (info.key.toLowerCase() === "item") {
		return <ItemControl {...props} />;
	}
	return <TextField {...look} onChange={onChange} value={textOf(node)} />;
}

/** The control of every kind but the blocks, which ./key-fields draws. */
export const CONTROLS = {
	angles: AnglesControl,
	attribute: AttributeControl,
	attributes: AttributesControl,
	choice: ChoiceControl,
	class: ClassControl,
	color: ColorControl,
	condition: ConditionControl,
	conditionName: ConditionNameControl,
	entity: NameControl,
	file: TextControl,
	flag: FlagControl,
	flag0: FlagControl,
	icon: NameControl,
	item: ItemControl,
	lines: LinesControl,
	model: NameControl,
	number: NumberControl,
	output: OutputControl,
	pairs: PairsControl,
	particle: NameControl,
	pointTemplate: NameControl,
	raw: RawControl,
	robotPreset: NameControl,
	several: SeveralControl,
	slot: SlotControl,
	sound: NameControl,
	soundscript: NameControl,
	spawnpoint: NameControl,
	template: NameControl,
	text: TextControl,
	vector: VectorControl,
} as const satisfies Record<string, ComponentType<KeyControlProps>>;
