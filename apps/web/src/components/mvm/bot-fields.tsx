"use client";

// The robot builder of a TFBot spawner (#919): class, skill, health, scale,
// behaviour, the stock Attributes flags, items (typed, or picked from the TF2
// item list) and their attributes. Keys without a field (rafmod's included)
// are typed as KeyValues below them.

import { Button } from "@hype/ui/components/button";
import type { PickOptions } from "@hype/ui/components/option-select";
import { PlusIcon, Trash2Icon } from "lucide-react";

import {
	BEHAVIORS,
	BOT_ATTRIBUTES,
	BOT_CLASSES,
	type Bot,
	type ItemAttributes,
	newId,
	SKILLS,
	WEAPON_RESTRICTIONS,
} from "@/lib/mvm/mission";

import { AttributeRows, KvField, PickField, TextField } from "./fields";
import { ItemNameField, ItemsField } from "./item-pick";

const NONE = "none";

/** Options with a first "none" entry that leaves the key out. */
function withNone(
	none: string,
	values: readonly string[],
	label: (value: string) => string = (value) => value
): PickOptions {
	return [
		{ label: none, value: NONE },
		...values.map((value) => ({ label: label(value), value })),
	];
}

const CLASS_OPTIONS = withNone("From the template", BOT_CLASSES, (value) =>
	value === "Heavyweapons" ? "Heavy" : value
);
const SKILL_OPTIONS = withNone("From the template", SKILLS);
const WEAPON_OPTIONS = withNone("Any weapon", WEAPON_RESTRICTIONS, (value) =>
	value.replace("Only", " only")
);
const BEHAVIOR_OPTIONS = withNone("Default", BEHAVIORS);

/** A picked option back to the field's value ("" for none). */
function picked<T extends string>(list: readonly T[], value: string): T | "" {
	return list.find((entry) => entry === value) ?? "";
}

export function BotFields({
	bot,
	onChange,
}: {
	bot: Bot;
	onChange: (bot: Bot) => void;
}) {
	const set = (patch: Partial<Bot>) => onChange({ ...bot, ...patch });
	const toggle = (attribute: string) =>
		set({
			attributes: bot.attributes.includes(attribute)
				? bot.attributes.filter((a) => a !== attribute)
				: [...bot.attributes, attribute],
		});
	const setItemAttributes = (id: string, patch: Partial<ItemAttributes>) =>
		set({
			itemAttributes: bot.itemAttributes.map((entry) =>
				entry.id === id ? { ...entry, ...patch } : entry
			),
		});
	return (
		<div className="grid gap-4">
			<div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
				<PickField
					label="Class"
					onChange={(value) => set({ botClass: picked(BOT_CLASSES, value) })}
					options={CLASS_OPTIONS}
					value={bot.botClass || NONE}
				/>
				<TextField
					label="Template"
					onChange={(template) => set({ template })}
					placeholder="T_TFBot_Giant_Soldier"
					value={bot.template}
				/>
				<TextField
					label="Name"
					onChange={(name) => set({ name })}
					placeholder="Giant Soldier"
					value={bot.name}
				/>
				<PickField
					label="Skill"
					onChange={(value) => set({ skill: picked(SKILLS, value) })}
					options={SKILL_OPTIONS}
					value={bot.skill || NONE}
				/>
				<TextField
					label="Health"
					numeric
					onChange={(health) => set({ health })}
					placeholder="Class default"
					value={bot.health}
				/>
				<TextField
					label="Scale"
					numeric
					onChange={(scale) => set({ scale })}
					placeholder="1.75 for a giant"
					value={bot.scale}
				/>
				<TextField
					label="HUD icon"
					onChange={(classIcon) => set({ classIcon })}
					placeholder="soldier_giant"
					value={bot.classIcon}
				/>
				<PickField
					label="Weapons"
					onChange={(value) =>
						set({ weaponRestrictions: picked(WEAPON_RESTRICTIONS, value) })
					}
					options={WEAPON_OPTIONS}
					value={bot.weaponRestrictions || NONE}
				/>
				<PickField
					label="Behaviour"
					onChange={(value) => set({ behavior: picked(BEHAVIORS, value) })}
					options={BEHAVIOR_OPTIONS}
					value={bot.behavior || NONE}
				/>
			</div>
			<fieldset className="grid gap-2">
				<legend className="mb-1.5 font-medium text-sm">Attributes</legend>
				<div className="flex flex-wrap gap-1.5">
					{BOT_ATTRIBUTES.map((attribute) => {
						const on = bot.attributes.includes(attribute);
						return (
							<Button
								aria-pressed={on}
								key={attribute}
								onClick={() => toggle(attribute)}
								size="xs"
								variant={on ? "default" : "outline"}
							>
								{attribute}
							</Button>
						);
					})}
				</div>
			</fieldset>
			<ItemsField
				botClass={bot.botClass}
				items={bot.items}
				onChange={(items) => set({ items })}
			/>
			<div className="grid gap-3">
				{bot.itemAttributes.map((entry) => (
					<div className="grid gap-3 rounded-lg border p-3" key={entry.id}>
						<div className="flex items-end gap-2">
							<ItemNameField
								botClass={bot.botClass}
								onChange={(item) => setItemAttributes(entry.id, { item })}
								value={entry.item}
							/>
							<Button
								aria-label="Remove item attributes"
								onClick={() =>
									set({
										itemAttributes: bot.itemAttributes.filter(
											(other) => other.id !== entry.id
										),
									})
								}
								size="icon"
								variant="ghost"
							>
								<Trash2Icon />
							</Button>
						</div>
						<AttributeRows
							label="Attributes"
							onChange={(attributes) =>
								setItemAttributes(entry.id, { attributes })
							}
							rows={entry.attributes}
						/>
					</div>
				))}
				<Button
					className="justify-self-start"
					onClick={() =>
						set({
							itemAttributes: [
								...bot.itemAttributes,
								{ attributes: [], id: newId(), item: "" },
							],
						})
					}
					size="sm"
					variant="outline"
				>
					<PlusIcon data-icon="inline-start" />
					Add item attributes
				</Button>
			</div>
			<AttributeRows
				label="Character attributes"
				onChange={(characterAttributes) => set({ characterAttributes })}
				rows={bot.characterAttributes}
			/>
			<KvField
				hint="Any other TFBot key, written as typed: rafmod keys such as UseHumanModel or AddCond, Tag, EventChangeAttributes."
				label="Other keys"
				nodes={bot.extra}
				onChange={(extra) => set({ extra })}
			/>
		</div>
	);
}
