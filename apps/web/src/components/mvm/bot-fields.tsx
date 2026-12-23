"use client";

// The robot builder of a TFBot (#919, #1303, #1618): skill, health and size,
// what it may do, its weapons and hats as pictures, their attributes, and
// every other robot setting in one search, Rafmod's included. The class comes
// from the robot grid.

import type { Bot } from "@/lib/mvm/mission";
import { CLASS_IDS, classOf } from "@/lib/mvm/robots";

import { AttributeRows } from "./attribute-rows";
import { BotChoices, ClassField, splitExtra } from "./bot-choices";
import { FlagsField, HudIconField, type SetBot } from "./bot-traits";
import { FIELD_GRID, Fold, TextField } from "./fields";
import { ItemAttributesField } from "./item-attributes";
import { ItemsField } from "./item-pick";
import { useMissionScene } from "./mission-scene";
import { NumberField } from "./number-field";
import { FieldLabel } from "./options/field-label";
import { KeyFields } from "./options/key-fields";
import { RobotUseProvider, robotUse } from "./options/robot-use";

/** The robot settings that have a place above the search. */
const OWN_KEYS: ReadonlySet<string> = new Set([
	"attributes",
	"behaviormodifiers",
	"characterattributes",
	"class",
	"classicon",
	"health",
	"item",
	"itemattributes",
	"name",
	"scale",
	"skill",
	"template",
	"weaponrestrictions",
]);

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
	const { limits, rest } = splitExtra(bot.extra);
	return (
		<RobotUseProvider value={robotUse(cls)}>
			<div className="grid gap-6">
				<div className={FIELD_GRID}>
					<TextField
						group="name"
						hint="Shown to players who aim at it."
						label="Name"
						onChange={(name) => set({ name })}
						value={bot.name}
					/>
					<NumberField
						blank="Class default"
						group="health"
						label="Health"
						onChange={(health) => set({ health })}
						range={{ min: 1, step: 25 }}
						slider={{ max: 10_000, min: 100, step: 100 }}
						start={200}
						value={bot.health}
					/>
					<NumberField
						blank="Default"
						group="size"
						hint="Valve's giants are 1.75."
						label="Size"
						onChange={(scale) => set({ scale })}
						range={{ min: 0.1, step: 0.05 }}
						slider={{ max: 3, min: 0.5, step: 0.05 }}
						start={1}
						value={bot.scale}
					/>
				</div>
				<BotChoices bot={bot} set={set} />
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
					group="attributes"
					label="Robot attributes"
					onChange={(characterAttributes) => set({ characterAttributes })}
					rows={bot.characterAttributes}
				/>
				<section className="grid gap-2">
					<FieldLabel
						group="other"
						hint="Everything else a robot can have: glow, sounds, models, conditions, weapons that switch."
						label="More settings"
					/>
					<KeyFields
						block="bot"
						nodes={rest}
						onChange={(extra) => set({ extra: [...limits, ...extra] })}
						own={OWN_KEYS}
					/>
				</section>
				<Fold title="Class, template and icon">
					<HudIconField bot={bot} set={set} />
					<ClassField bot={bot} set={set} />
					<TextField
						group="template"
						hint="Set by the robot grid. A template from a file on the server can be named here."
						label="Template"
						onChange={(template) => set({ template })}
						value={bot.template}
					/>
				</Fold>
			</div>
		</RobotUseProvider>
	);
}
