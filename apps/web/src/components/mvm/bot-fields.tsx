"use client";

// The robot builder of a TFBot (#919, #1303): skill, health and size, what it
// may do, its weapons and hats as pictures, and their attributes. The class
// comes from the robot grid. Keys without a control (rafmod's included) are
// typed as KeyValues in the fold at the end.

import { Button } from "@hype/ui/components/button";

import { hudIconLabel, hudIcons } from "@/lib/mvm/hud-icons";
import {
	BEHAVIORS,
	BOT_CLASSES,
	type Bot,
	SKILLS,
	WEAPON_RESTRICTIONS,
} from "@/lib/mvm/mission";
import { FLAG_GROUPS } from "@/lib/mvm/robot-flags";
import { CLASS_IDS, classLabel, classOf } from "@/lib/mvm/robots";

import { AttributeRows } from "./attribute-rows";
import { TypedName } from "./chip-field";
import {
	ChoiceField,
	FIELD_GRID,
	Fold,
	KvField,
	PickField,
	TextField,
	TOUCH_ROW,
} from "./fields";
import { ItemAttributesField } from "./item-attributes";
import { ItemsField } from "./item-pick";
import { useMissionScene } from "./mission-scene";
import { NumberField } from "./number-field";

const NONE = "none";

/** Options with a first one that leaves the key out. */
const withNone = (
	none: string,
	values: readonly string[],
	label: (value: string) => string = (value) => value
) => [
	{ label: none, value: NONE },
	...values.map((value) => ({ label: label(value), value })),
];

const SKILL_OPTIONS = withNone("Default", SKILLS);
const WEAPON_OPTIONS = withNone("Any", WEAPON_RESTRICTIONS, (value) =>
	value.replace("Only", " only")
);
const BEHAVIOR_LABELS: Readonly<Record<string, string>> = {
	Mobber: "Hunts players",
	Push: "Pushes on",
};
const BEHAVIOR_OPTIONS = withNone(
	"Default",
	BEHAVIORS,
	(value) => BEHAVIOR_LABELS[value] ?? value
);
const CLASS_OPTIONS = [
	{ label: "From its template", value: NONE },
	...BOT_CLASSES.map((value) => ({ label: classLabel(value), value })),
];

/** A picked option back to the field's value ("" for none). */
function picked<T extends string>(list: readonly T[], value: string): T | "" {
	return list.find((entry) => entry === value) ?? "";
}

type SetBot = (patch: Partial<Bot>) => void;

/** What the robot can and cannot do: the stock Attributes flags. */
function FlagsField({ bot, set }: { bot: Bot; set: SetBot }) {
	const toggle = (flag: string) =>
		set({
			attributes: bot.attributes.includes(flag)
				? bot.attributes.filter((other) => other !== flag)
				: [...bot.attributes, flag],
		});
	return (
		<div className="grid gap-x-4 gap-y-3 sm:grid-cols-2">
			{FLAG_GROUPS.map((group) => (
				<fieldset className="grid min-w-0 content-start" key={group.title}>
					<legend className="mb-1.5 font-medium text-sm">{group.title}</legend>
					<div className="flex flex-wrap gap-1">
						{group.flags.map(({ flag, hint, label }) => {
							const on = bot.attributes.includes(flag);
							return (
								<Button
									aria-pressed={on}
									className={TOUCH_ROW}
									key={flag}
									onClick={() => toggle(flag)}
									size="sm"
									title={hint}
									variant={on ? "default" : "outline"}
								>
									{label}
								</Button>
							);
						})}
					</div>
				</fieldset>
			))}
		</div>
	);
}

/** The icon the wave bar shows, among those TF2 has for the class. */
function HudIconField({ bot, set }: { bot: Bot; set: SetBot }) {
	const { templates } = useMissionScene();
	const icons = [
		...new Set([...hudIcons(classOf(bot, templates)), bot.classIcon]),
	].filter(Boolean);
	return (
		<fieldset className="grid min-w-0">
			<legend className="mb-1.5 font-medium text-sm">
				Icon in the wave bar
			</legend>
			<div className="flex flex-wrap items-center gap-1">
				{["", ...icons].map((icon) => {
					const on = bot.classIcon === icon;
					return (
						<Button
							aria-pressed={on}
							className={TOUCH_ROW}
							key={icon}
							onClick={() => set({ classIcon: icon })}
							size="sm"
							variant={on ? "default" : "outline"}
						>
							{icon ? hudIconLabel(icon) : "Default"}
						</Button>
					);
				})}
				<TypedName
					label="Another icon"
					onAdd={(classIcon) => set({ classIcon })}
				/>
			</div>
		</fieldset>
	);
}

export function BotFields({
	bot,
	onChange,
}: {
	bot: Bot;
	onChange: (bot: Bot) => void;
}) {
	const { templates } = useMissionScene();
	const set: SetBot = (patch) => onChange({ ...bot, ...patch });
	const botClass = classOf(bot, templates);
	const cls = botClass ? CLASS_IDS[botClass] : null;
	return (
		<div className="grid gap-6">
			<div className={FIELD_GRID}>
				<TextField
					hint="Shown to players who aim at it."
					label="Name"
					onChange={(name) => set({ name })}
					value={bot.name}
				/>
				<NumberField
					blank="Class default"
					label="Health"
					onChange={(health) => set({ health })}
					range={{ min: 1, step: 25 }}
					slider={{ max: 10_000, min: 100, step: 100 }}
					start={200}
					value={bot.health}
				/>
				<NumberField
					blank="Default"
					hint="Valve's giants are 1.75."
					label="Size"
					onChange={(scale) => set({ scale })}
					range={{ min: 0.1, step: 0.05 }}
					slider={{ max: 3, min: 0.5, step: 0.05 }}
					start={1}
					value={bot.scale}
				/>
				<ChoiceField
					label="Skill"
					onChange={(value) => set({ skill: picked(SKILLS, value) })}
					options={SKILL_OPTIONS}
					value={bot.skill || NONE}
				/>
				<ChoiceField
					label="Weapons it uses"
					onChange={(value) =>
						set({ weaponRestrictions: picked(WEAPON_RESTRICTIONS, value) })
					}
					options={WEAPON_OPTIONS}
					value={bot.weaponRestrictions || NONE}
				/>
				<ChoiceField
					label="Behaviour"
					onChange={(value) => set({ behavior: picked(BEHAVIORS, value) })}
					options={BEHAVIOR_OPTIONS}
					value={bot.behavior || NONE}
				/>
			</div>
			<FlagsField bot={bot} set={set} />
			<ItemsField
				cls={cls}
				items={bot.items}
				onChange={(items) => set({ items })}
			/>
			<ItemAttributesField
				cls={cls}
				entries={bot.itemAttributes}
				items={bot.items}
				onChange={(itemAttributes) => set({ itemAttributes })}
			/>
			<AttributeRows
				label="Robot attributes"
				onChange={(characterAttributes) => set({ characterAttributes })}
				rows={bot.characterAttributes}
			/>
			<Fold count={bot.extra.length} title="More about this robot">
				<HudIconField bot={bot} set={set} />
				<div className="grid gap-4 sm:grid-cols-2">
					<PickField
						label="Class"
						onChange={(value) => set({ botClass: picked(BOT_CLASSES, value) })}
						options={CLASS_OPTIONS}
						value={bot.botClass || NONE}
					/>
					<TextField
						hint="Set by the robot grid. A template from a file on the server can be named here."
						label="Template"
						onChange={(template) => set({ template })}
						value={bot.template}
					/>
				</div>
				<KvField
					hint="Any other TFBot key, written as typed: rafmod keys such as UseHumanModel or AddCond, Tag, EventChangeAttributes."
					label="Other keys"
					nodes={bot.extra}
					onChange={(extra) => set({ extra })}
				/>
			</Fold>
		</div>
	);
}
