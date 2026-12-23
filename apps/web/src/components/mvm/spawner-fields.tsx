"use client";

// What a squad or a support mission sends (#919, #1303): one robot or tank, or
// a group of them sent together or picked by chance. Every robot is an icon to
// tap, and the open one has its settings below.

import { Button } from "@hype/ui/components/button";
import { cn } from "@hype/ui/lib/utils";
import { CopyIcon, PlusIcon, RefreshCwIcon, Trash2Icon } from "lucide-react";
import { useState } from "react";

import type { RawSpawner, Spawner, Tank } from "@/lib/mvm/mission";
import { swapRobot } from "@/lib/mvm/robot-picks";
import { traitsOf } from "@/lib/mvm/robot-traits";
import { faceOf } from "@/lib/mvm/robots";
import {
	addMember,
	facesOf,
	GROUP_KINDS,
	type GroupKind,
	groupLabel,
	groupOf,
	isGroup,
	membersOf,
	onlyMember,
	regroup,
	repeatMember,
	type Single,
	setMember,
} from "@/lib/mvm/squad";

import { BotFields } from "./bot-fields";
import { ChoiceField, FIELD_GRID, Fold, KvField, TextField } from "./fields";
import { useMissionScene } from "./mission-scene";
import { NumberField } from "./number-field";
import { FieldLabel } from "./options/field-label";
import { KeyFields } from "./options/key-fields";
import { RobotIcon } from "./robot-face";
import { RobotGridDialog } from "./robot-grid";
import { TOUCH_ICON, TOUCH_ROW } from "./touch";
import { TraitIcons } from "./trait-icons";

/** The tank settings that have a place above the search. */
const TANK_KEYS: ReadonlySet<string> = new Set([
	"health",
	"name",
	"skin",
	"speed",
	"startingpathtracknode",
]);

type SendMode = GroupKind | "one";

const MODE_LABELS: Readonly<Record<SendMode, string>> = {
	one: "One kind",
	RandomChoice: "One of several, by chance",
	Squad: "A squad together",
};

const MODE_GROUPS: Readonly<Record<SendMode, string>> = {
	one: "spawn",
	RandomChoice: "random",
	Squad: "players",
};

const modeOptions = (modes: readonly SendMode[]) =>
	modes.map((value) => ({
		group: MODE_GROUPS[value],
		label: MODE_LABELS[value],
		value,
	}));

function TankFields({
	onChange,
	tank,
}: {
	onChange: (tank: Tank) => void;
	tank: Tank;
}) {
	const set = (patch: Partial<Tank>) => onChange({ ...tank, ...patch });
	return (
		<div className="grid gap-6">
			<div className={FIELD_GRID}>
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
				<TextField
					group="spawn"
					hint="The point of the map's tank path it starts on."
					label="Starting path point"
					onChange={(startNode) => set({ startNode })}
					value={tank.startNode}
				/>
				<TextField
					group="name"
					hint="What the map's own logic calls it."
					label="Name"
					onChange={(name) => set({ name })}
					value={tank.name}
				/>
				<NumberField
					blank="Default"
					group="look"
					hint="1 is the final wave's tank."
					label="Skin"
					onChange={(skin) => set({ skin })}
					value={tank.skin}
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
					own={TANK_KEYS}
				/>
			</section>
		</div>
	);
}

/** One robot or tank: its picture, a button to swap it, its settings. */
function SingleFields({
	allowTank,
	onChange,
	robot,
}: {
	allowTank: boolean;
	onChange: (robot: Single) => void;
	robot: Single;
}) {
	const { templates } = useMissionScene();
	const [picking, setPicking] = useState(false);
	const face = faceOf(robot, templates);
	return (
		<div className="grid min-w-0 gap-5">
			<div className="flex flex-wrap items-center gap-3">
				<RobotIcon face={face} size="lg" />
				<span className="grid min-w-32 flex-1 gap-1">
					<span className="truncate font-semibold">{face.label}</span>
					<TraitIcons sum={traitsOf(robot, templates)} />
				</span>
				<Button
					className={TOUCH_ROW}
					onClick={() => setPicking(true)}
					variant="outline"
				>
					<RefreshCwIcon data-icon="inline-start" />
					{allowTank ? "Change robot or tank" : "Change robot"}
				</Button>
			</div>
			{robot.kind === "bot" ? (
				<BotFields bot={robot} onChange={onChange} />
			) : (
				<TankFields onChange={onChange} tank={robot} />
			)}
			<RobotGridDialog
				allowTank={allowTank}
				onOpenChange={setPicking}
				onPick={(pick) => onChange(swapRobot(robot, pick, templates))}
				open={picking}
				title="Change to"
			/>
		</div>
	);
}

/** The robots of a group as icons, and the open one's settings. */
function GroupFields({
	allowTank,
	onChange,
	raw,
}: {
	allowTank: boolean;
	onChange: (raw: RawSpawner) => void;
	raw: RawSpawner;
}) {
	const { templates } = useMissionScene();
	const [at, setAt] = useState<number | null>(null);
	const [adding, setAdding] = useState(false);
	const members = membersOf(raw);
	const open = members.find((member) => member.at === at) ?? members[0];
	const add = (robot: Single) => {
		const next = addMember(raw, robot);
		onChange(next);
		setAt(membersOf(next).at(-1)?.at ?? null);
	};
	const label = open ? faceOf(open.robot, templates).label : "";
	return (
		<div className="grid min-w-0 gap-5">
			<div className="flex flex-wrap items-center gap-1.5">
				{members.map((member) => {
					const face = faceOf(member.robot, templates);
					const on = member.at === open?.at;
					return (
						<button
							aria-label={face.label}
							aria-pressed={on}
							className={cn(
								"rounded-xl p-1 transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring",
								on ? "bg-brand/40" : "hover:bg-tint-strong"
							)}
							key={member.robot.id}
							onClick={() => setAt(member.at)}
							title={face.label}
							type="button"
						>
							<RobotIcon face={face} size="lg" />
						</button>
					);
				})}
				<Button
					className="h-14 rounded-xl"
					onClick={() => setAdding(true)}
					variant="outline"
				>
					<PlusIcon data-icon="inline-start" />
					Add
				</Button>
				{open ? (
					<span className="ml-auto flex items-center gap-0.5">
						<Button
							aria-label={`Copy ${label}`}
							className={TOUCH_ICON}
							onClick={() => {
								onChange(repeatMember(raw, open.at));
								setAt(open.at + 1);
							}}
							size="icon-sm"
							variant="ghost"
						>
							<CopyIcon />
						</Button>
						<Button
							aria-label={`Take ${label} out`}
							className={TOUCH_ICON}
							onClick={() => {
								onChange(setMember(raw, open.at, null));
								setAt(null);
							}}
							size="icon-sm"
							variant="ghost"
						>
							<Trash2Icon />
						</Button>
					</span>
				) : null}
			</div>
			{open ? (
				<SingleFields
					allowTank={allowTank}
					key={open.robot.id}
					onChange={(robot) => onChange(setMember(raw, open.at, robot))}
					robot={open.robot}
				/>
			) : null}
			<RobotGridDialog
				allowTank={allowTank}
				onOpenChange={setAdding}
				onPick={add}
				open={adding}
				title="Add to the group"
			/>
		</div>
	);
}

function RawField({
	onChange,
	raw,
}: {
	onChange: (spawner: Spawner | null) => void;
	raw: RawSpawner;
}) {
	return (
		<KvField
			hint="The whole block as the .pop file has it."
			label={groupLabel(raw)}
			nodes={[raw.node]}
			onChange={([node]) => onChange(node ? { ...raw, node } : null)}
			rows={8}
		/>
	);
}

/** A block the editor shows as pictures and changes as text. */
function OtherFields({
	onChange,
	raw,
}: {
	onChange: (spawner: Spawner | null) => void;
	raw: RawSpawner;
}) {
	const { templates } = useMissionScene();
	const [face] = facesOf(raw, templates);
	return (
		<div className="grid gap-3">
			<div className="flex items-center gap-3">
				{face ? <RobotIcon face={face} size="lg" /> : null}
				<span className="font-semibold">{groupLabel(raw)}</span>
			</div>
			<RawField onChange={onChange} raw={raw} />
		</div>
	);
}

/** Which ways of sending fit what is there now. */
function modesFor(spawner: Spawner): readonly SendMode[] {
	if (spawner.kind !== "raw" || onlyMember(spawner)) {
		return ["one", ...GROUP_KINDS];
	}
	return GROUP_KINDS;
}

function modeOf(spawner: Spawner): SendMode | null {
	if (spawner.kind !== "raw") {
		return "one";
	}
	const key = spawner.node.key.toLowerCase();
	return GROUP_KINDS.find((kind) => kind.toLowerCase() === key) ?? null;
}

function sendAs(spawner: Spawner, mode: SendMode): Spawner {
	if (spawner.kind !== "raw") {
		return mode === "one" ? spawner : groupOf(spawner, mode);
	}
	return mode === "one"
		? (onlyMember(spawner) ?? spawner)
		: regroup(spawner, mode);
}

export function SpawnerFields({
	allowTank,
	onChange,
	spawner,
}: {
	allowTank: boolean;
	onChange: (spawner: Spawner | null) => void;
	spawner: Spawner | null;
}) {
	const [picking, setPicking] = useState(false);
	if (!spawner) {
		return (
			<div>
				<Button
					className={TOUCH_ROW}
					onClick={() => setPicking(true)}
					variant="outline"
				>
					<PlusIcon data-icon="inline-start" />
					Pick a robot
				</Button>
				<RobotGridDialog
					allowTank={allowTank}
					onOpenChange={setPicking}
					onPick={onChange}
					open={picking}
					title="Pick a robot"
				/>
			</div>
		);
	}
	if (spawner.kind === "raw" && !isGroup(spawner)) {
		return <OtherFields onChange={onChange} raw={spawner} />;
	}
	const mode = modeOf(spawner);
	return (
		<div className="grid min-w-0 gap-5">
			{mode ? (
				<ChoiceField
					group="spawn"
					label="What comes"
					onChange={(next) => onChange(sendAs(spawner, next))}
					options={modeOptions(modesFor(spawner))}
					value={mode}
				/>
			) : null}
			{spawner.kind === "raw" ? (
				<>
					<GroupFields
						allowTank={allowTank}
						onChange={onChange}
						raw={spawner}
					/>
					<Fold title="Group as text">
						<RawField onChange={onChange} raw={spawner} />
					</Fold>
				</>
			) : (
				<SingleFields
					allowTank={allowTank}
					onChange={onChange}
					robot={spawner}
				/>
			)}
		</div>
	);
}
