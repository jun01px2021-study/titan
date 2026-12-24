"use client";

import {
	AGENT_TAGS_TOTAL,
	isAgentTagsTag,
	withAgentTags,
} from "@hype/contracts/agent-tags";
import {
	type EventEffectKind,
	eventEffects,
	SUPPLY_MULTIPLIERS,
	supplyTag,
	withEffectTag,
} from "@hype/contracts/event-effects";
import { OptionSelect } from "@hype/ui/components/option-select";

import { FieldBox, SwitchField } from "./event-form-fields";

const OFF = "off";

const SUPPLY_OPTIONS = [
	{ label: "Off", value: OFF },
	...SUPPLY_MULTIPLIERS.map((m) => ({ label: `${m}x`, value: supplyTag(m) })),
];

/** The effects that are only on or off. */
const SWITCHES: {
	id: string;
	kind: EventEffectKind;
	label: string;
	note: string;
	tag: string;
}[] = [
	{
		id: "effect-all-crits",
		kind: "allCrits",
		label: "All crits",
		note: "Every hit is a critical hit. Works on Orange servers only.",
		tag: "all-crits",
	},
	{
		id: "effect-armageddon",
		kind: "armageddon",
		label: "Armageddon",
		note: "Every player on the server gets one free nuke.",
		tag: "armageddon",
	},
	{
		id: "effect-boss-fight",
		kind: "bossFight",
		label: "Boss fight",
		note: "Bosses attack from start to end. Works on Orange servers only.",
		tag: "boss-fight",
	},
];

/**
 * What the event switches on inside the game (#381, #391, #392, #338), for
 * staff: each effect is one of the event's tags (@hype/contracts/event-effects).
 * So are the numbered name tags of the first players (#384).
 */
export function EventEffectsField({
	tags,
	onChange,
}: {
	tags: string[];
	onChange: (tags: string[]) => void;
}) {
	const active = new Map(eventEffects(tags).map((e) => [e.kind, e.tag]));
	return (
		<>
			<FieldBox
				htmlFor="effect-supply"
				label="More supplies"
				note="Supply drops, supply chests and item drop boxes come this many times as often. This and the effects below run from the event's start to its end on the Titan server picked above, or on every server Titan runs when none is picked."
			>
				<OptionSelect
					id="effect-supply"
					onValueChange={(next) =>
						onChange(withEffectTag(tags, "supply", next === OFF ? null : next))
					}
					options={SUPPLY_OPTIONS}
					value={active.get("supply") ?? OFF}
				/>
			</FieldBox>
			{SWITCHES.map(({ id, kind, label, note, tag }) => (
				<SwitchField
					checked={active.has(kind)}
					id={id}
					key={id}
					label={label}
					note={note}
					onCheckedChange={(on) =>
						onChange(withEffectTag(tags, kind, on ? tag : null))
					}
				/>
			))}
			<SwitchField
				checked={tags.some(isAgentTagsTag)}
				id="effect-agent-tags"
				label="Agent name tags"
				note={`The first ${AGENT_TAGS_TOTAL} players who join while the event runs get a name tag with their number, Agent 001 to Agent ${AGENT_TAGS_TOTAL}. A repeating event gives out ${AGENT_TAGS_TOTAL} in all, not on every date.`}
				onCheckedChange={(on) => onChange(withAgentTags(tags, on))}
			/>
		</>
	);
}
