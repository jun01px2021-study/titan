"use client";

// The choices of a robot as options with a picture each (#1618): its skill,
// the weapons it may use, its behaviour and its class.

import { cn } from "@hype/ui/lib/utils";

import {
	BEHAVIORS,
	BOT_CLASSES,
	type Bot,
	SKILLS,
	WEAPON_RESTRICTIONS,
} from "@/lib/mvm/mission";
import { CLASS_IDS, classLabel } from "@/lib/mvm/robots";

import type { SetBot } from "./bot-traits";
import { ChoiceField, type ChoiceOption } from "./fields";
import { RobotIcon } from "./robot-face";

const NONE = "none";
const RESTRICTION_KEY = "weaponrestrictions";

/** Bars that fill up with the skill. */
function SkillBars({ level }: { level: number }) {
	return (
		<span
			aria-hidden
			className="flex size-6 items-end justify-center gap-0.5 rounded-md bg-sky-500/15 p-1 text-sky-700 dark:text-sky-300"
		>
			{SKILLS.map((skill, at) => (
				<span
					className={cn(
						"w-0.75 rounded-full bg-current",
						at >= level && "opacity-25"
					)}
					key={skill}
					style={{ height: `${40 + at * 20}%` }}
				/>
			))}
		</span>
	);
}

const SKILL_TIPS: Readonly<Record<string, string>> = {
	Easy: "Slow to react and misses a lot.",
	Expert: "Reacts at once and rarely misses.",
	Hard: "Reacts fast and aims well.",
	Normal: "Reacts and aims like a new player.",
};

const SKILL_OPTIONS: readonly ChoiceOption<string>[] = [
	{ group: "auto", label: "Default", value: NONE },
	...SKILLS.map((value, at) => ({
		icon: <SkillBars level={at + 1} />,
		label: value,
		tip: SKILL_TIPS[value],
		value,
	})),
];

const WEAPON_OPTIONS: readonly ChoiceOption<string>[] = [
	{ group: "auto", label: "Any", value: NONE },
	{ group: "melee", label: "Melee only", value: "MeleeOnly" },
	{ group: "projectile", label: "Primary only", value: "PrimaryOnly" },
	{ group: "weapons", label: "Secondary only", value: "SecondaryOnly" },
	{
		group: "build",
		label: "PDA only",
		rafmod: true,
		tip: "Engineers and Spies: only their build or disguise kit.",
		value: "PDAOnly",
	},
	{
		group: "sentry",
		label: "Buildings only",
		rafmod: true,
		tip: "Engineers: only placing and hauling buildings.",
		value: "BuildingOnly",
	},
];

const BEHAVIOR_OPTIONS: readonly ChoiceOption<string>[] = [
	{ group: "auto", label: "Default", value: NONE },
	{
		group: "players",
		label: "Hunts players",
		tip: "Goes for players instead of the bomb.",
		value: "Mobber",
	},
	{
		group: "movement",
		label: "Pushes on",
		tip: "Keeps walking its path while it fights.",
		value: "Push",
	},
];

const CLASS_OPTIONS: readonly ChoiceOption<string>[] = [
	{ group: "template", label: "From its template", value: NONE },
	...BOT_CLASSES.map((value) => ({
		icon: (
			<RobotIcon face={{ giant: false, look: CLASS_IDS[value] }} size="sm" />
		),
		label: classLabel(value),
		value,
	})),
];

/** A picked option back to the field's value ("" for none). */
function picked<T extends string>(list: readonly T[], value: string): T | "" {
	return list.find((entry) => entry === value) ?? "";
}

/** The limits only Rafmod reads stay among the robot's other keys. */
const isRafmodLimit = ({ key, value }: Bot["extra"][number]) =>
	key.toLowerCase() === RESTRICTION_KEY &&
	WEAPON_OPTIONS.some((option) => option.rafmod && option.value === value);

/** The robot's other keys without the weapon limit that has a control. */
export const splitExtra = (extra: Bot["extra"]) => ({
	limits: extra.filter(isRafmodLimit),
	rest: extra.filter((node) => !isRafmodLimit(node)),
});

function WeaponsField({ bot, set }: { bot: Bot; set: SetBot }) {
	const { limits, rest } = splitExtra(bot.extra);
	const limit = limits[0]?.value;
	const pick = (value: string) => {
		const stock = picked(WEAPON_RESTRICTIONS, value);
		set({
			extra:
				stock || value === NONE
					? rest
					: [...rest, { key: "WeaponRestrictions", value }],
			weaponRestrictions: stock,
		});
	};
	return (
		<ChoiceField
			group="weapons"
			label="Weapons it uses"
			onChange={pick}
			options={WEAPON_OPTIONS}
			value={
				bot.weaponRestrictions || (typeof limit === "string" ? limit : NONE)
			}
		/>
	);
}

/** How well it plays and what it plays with. */
export function BotChoices({ bot, set }: { bot: Bot; set: SetBot }) {
	return (
		<div className="grid gap-5">
			<ChoiceField
				group="senses"
				hint="How well it aims and how fast it reacts."
				label="Skill"
				onChange={(value) => set({ skill: picked(SKILLS, value) })}
				options={SKILL_OPTIONS}
				value={bot.skill || NONE}
			/>
			<WeaponsField bot={bot} set={set} />
		</div>
	);
}

export function BehaviorField({ bot, set }: { bot: Bot; set: SetBot }) {
	return (
		<ChoiceField
			group="ai"
			label="Behaviour"
			onChange={(value) => set({ behavior: picked(BEHAVIORS, value) })}
			options={BEHAVIOR_OPTIONS}
			value={bot.behavior || NONE}
		/>
	);
}

export function ClassField({ bot, set }: { bot: Bot; set: SetBot }) {
	return (
		<ChoiceField
			group="players"
			label="Class"
			onChange={(value) => set({ botClass: picked(BOT_CLASSES, value) })}
			options={CLASS_OPTIONS}
			value={bot.botClass || NONE}
		/>
	);
}
