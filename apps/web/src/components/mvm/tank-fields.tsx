"use client";

// The settings of a tank (#919, #1303, #1618, #1951): health, speed and paint,
// and on the Advanced tab its path, its name and every other tank setting.

import { spotsOf } from "@/lib/mvm/map-spots";
import { newTank, type Tank } from "@/lib/mvm/mission";

import {
	ChoiceField,
	type ChoiceOption,
	Hint,
	ROBOT_GRID,
	TextField,
} from "./fields";
import { useMissionScene } from "./mission-scene";
import { NumberField } from "./number-field";
import { FieldLabel } from "./options/field-label";
import { KeyFields } from "./options/key-fields";
import { NameField } from "./options/name-field";
import { OnTab } from "./settings-tab";

/** The tank settings that have a place above the search. */
const OWN_KEYS: ReadonlySet<string> = new Set([
	"health",
	"name",
	"skin",
	"speed",
	"startingpathtracknode",
]);

const DEFAULT = "default";

const SKIN_OPTIONS: readonly ChoiceOption<string>[] = [
	{ group: "auto", label: "Default", value: DEFAULT },
	{ group: "tank", label: "Normal", value: "0" },
	{
		group: "boss",
		label: "Final wave",
		tip: "The darker tank of Valve's last waves.",
		value: "1",
	},
];

/** The paints there are, and the number a mission has that is none of them. */
const skinOptions = (skin: string): readonly ChoiceOption<string>[] =>
	!skin || SKIN_OPTIONS.some(({ value }) => value === skin)
		? SKIN_OPTIONS
		: [...SKIN_OPTIONS, { group: "look", label: `Skin ${skin}`, value: skin }];

const NEW = newTank();

/** The outputs every new tank has are not a change of the maker's. */
const USUAL: ReadonlySet<string> = new Set(
	NEW.extra.map((node) => JSON.stringify(node))
);

/** How many settings on the Advanced tab are not as a new tank has them. */
export function advancedTank(
	{ extra, name, startNode }: Tank,
	map: string
): number {
	const usual = spotsOf(map).tanks[0] ?? NEW.startNode;
	return (
		(name && name !== NEW.name ? 1 : 0) +
		(startNode && startNode !== usual ? 1 : 0) +
		extra.filter((node) => !USUAL.has(JSON.stringify(node))).length
	);
}

export function TankFields({
	onChange,
	tank,
}: {
	onChange: (tank: Tank) => void;
	tank: Tank;
}) {
	const { tanks } = spotsOf(useMissionScene().mission.map);
	const set = (patch: Partial<Tank>) => onChange({ ...tank, ...patch });
	return (
		<div className="@container grid min-w-0 gap-6">
			<OnTab tab="robot">
				{tanks.length === 0 ? (
					<Hint>
						This map has no path for tanks, so this one has nowhere to go. Pick
						another map or a robot.
					</Hint>
				) : null}
				<div className={ROBOT_GRID}>
					<NumberField
						group="health"
						label="Health"
						onChange={(health) => set({ health })}
						range={{ min: 1, step: 500 }}
						slider={{ max: 60_000, min: 1000, step: 500 }}
						start={20_000}
						value={tank.health}
					/>
					<NumberField
						group="speed"
						hint="Valve's tanks go at 75."
						label="Speed"
						onChange={(speed) => set({ speed })}
						range={{ min: 0, step: 5 }}
						slider={{ max: 300, min: 5, step: 5 }}
						start={75}
						value={tank.speed}
					/>
				</div>
				<ChoiceField
					group="look"
					label="Look"
					onChange={(skin) => set({ skin: skin === DEFAULT ? "" : skin })}
					options={skinOptions(tank.skin)}
					value={tank.skin || DEFAULT}
				/>
			</OnTab>
			<OnTab tab="advanced">
				<div className={ROBOT_GRID}>
					<NameField
						group="spawn"
						hint="The point of the map's tank path it starts on."
						kind="path"
						label="Starting path point"
						onChange={(startNode) => set({ startNode })}
						suits={({ name }) => tanks.includes(name)}
						value={tank.startNode}
					/>
					<TextField
						group="name"
						hint="What the map's own logic calls it."
						label="Name"
						onChange={(name) => set({ name })}
						value={tank.name}
					/>
				</div>
				<section className="grid gap-2">
					<FieldLabel
						group="tank"
						hint="Models, sounds, map events and everything else a tank can have."
						label="More tank settings"
					/>
					<KeyFields
						block="tank"
						nodes={tank.extra}
						onChange={(extra) => set({ extra })}
						own={OWN_KEYS}
					/>
				</section>
			</OnTab>
		</div>
	);
}
