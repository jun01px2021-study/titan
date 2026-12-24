"use client";

// The robot builder of a TFBot (#919, #1303, #1618, #1951, #1961), a tab at a
// time: name, health, size, skill and power; what it carries; what it wears;
// and on Advanced how it behaves, attributes, its class and template, and every
// other robot setting in one search, Rafmod's included.

import type { Bot } from "@/lib/mvm/mission";
import { FLAG_GROUPS } from "@/lib/mvm/robot-flags";
import { fullRobot } from "@/lib/mvm/robot-traits";
import { CLASS_IDS, classOf } from "@/lib/mvm/robots";

import { AttributeRows } from "./attribute-rows";
import {
	BehaviorField,
	BotChoices,
	ClassField,
	splitExtra,
} from "./bot-choices";
import { FlagsField, HudIconField, type SetBot } from "./bot-traits";
import { CheckedField } from "./check-notes";
import { CosmeticsField } from "./cosmetics-field";
import { ROBOT_GRID, TextField } from "./fields";
import { ItemAttributesField } from "./item-attributes";
import { ItemsField } from "./item-pick";
import { useMissionScene } from "./mission-scene";
import { NumberField } from "./number-field";
import { FieldLabel } from "./options/field-label";
import { KeyFields } from "./options/key-fields";
import { NameField } from "./options/name-field";
import { RobotUseProvider, robotUse } from "./options/robot-use";
import { OnTab } from "./settings-tab";
import { useKnownItems } from "./use-item-look";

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

const ADVANCED_FLAGS: ReadonlySet<string> = new Set(
	FLAG_GROUPS.filter(({ advanced }) => advanced).flatMap(({ flags }) =>
		flags.map(({ flag }) => flag)
	)
);

/**
 * How many settings on the Advanced tab are set. The class and template are
 * what the robot was picked as, so they do not count.
 */
export const advancedBot = (bot: Bot): number =>
	[bot.behavior, bot.classIcon].filter(Boolean).length +
	bot.attributes.filter((flag) => ADVANCED_FLAGS.has(flag)).length +
	bot.characterAttributes.length +
	splitExtra(bot.extra).rest.length;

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
	const full = fullRobot(bot, templates);
	const knownOf = useKnownItems(cls, [
		...full.items,
		...bot.itemAttributes.map((entry) => entry.item),
	]);
	const isHat = (name: string) => knownOf(name)?.hat === true;
	return (
		<RobotUseProvider value={robotUse(cls)}>
			<div className="@container grid min-w-0 gap-6">
				<OnTab tab="robot">
					<div className={ROBOT_GRID}>
						<TextField
							group="name"
							hint="Shown to players who aim at it."
							label="Name"
							onChange={(name) => set({ name })}
							value={bot.name}
						/>
						<CheckedField field="health">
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
						</CheckedField>
						<CheckedField field="scale">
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
						</CheckedField>
					</div>
					<BotChoices bot={bot} set={set} />
					<FlagsField advanced={false} bot={bot} set={set} />
				</OnTab>
				<OnTab tab="items">
					<ItemsField
						cls={cls}
						isHat={isHat}
						items={bot.items}
						onChange={(items) => set({ items })}
					/>
					<ItemAttributesField
						cls={cls}
						entries={bot.itemAttributes}
						isHat={isHat}
						items={bot.items}
						onChange={(itemAttributes) => set({ itemAttributes })}
					/>
				</OnTab>
				<OnTab tab="cosmetics">
					<CosmeticsField
						bot={bot}
						cls={cls}
						full={full}
						knownOf={knownOf}
						set={set}
					/>
				</OnTab>
				<OnTab tab="advanced">
					<BehaviorField bot={bot} set={set} />
					<FlagsField advanced bot={bot} set={set} />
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
					<HudIconField bot={bot} set={set} />
					<ClassField bot={bot} set={set} />
					<NameField
						group="template"
						hint="Set by the robot grid. A template from a file on the server can be named here."
						kind="template"
						label="Template"
						onChange={(template) => set({ template })}
						value={bot.template}
					/>
				</OnTab>
			</div>
		</RobotUseProvider>
	);
}
