"use client";

// What a squad or a support mission sends (#919, #1303, #1618): one robot or
// tank, a group sent together or picked by chance, or something that is no
// robot. Everything in a group is an icon to tap, on every tab about the robots,
// and the open one has its settings of that tab below (#1951).

import { Button } from "@hype/ui/components/button";
import { CopyIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { useState } from "react";

import { nodesOf, replaceMatching } from "@/lib/mvm/key-nodes";
import type { KvNode } from "@/lib/mvm/keyvalues";
import type { RawSpawner, Spawner } from "@/lib/mvm/mission";
import {
	blockOf,
	type OtherPick,
	otherInfo,
	otherPicks,
} from "@/lib/mvm/other-spawns";
import { spawnerNodes } from "@/lib/mvm/pop-export";
import { readSpawner } from "@/lib/mvm/pop-import";
import { swapRobot } from "@/lib/mvm/robot-picks";
import { faceOf } from "@/lib/mvm/robots";
import {
	addNodes,
	GROUP_KINDS,
	type GroupKind,
	groupLabel,
	groupOf,
	isGroup,
	onlyMember,
	partsOf,
	putNodes,
	regroup,
	repeatMember,
	type Single,
	setMember,
} from "@/lib/mvm/squad";

import { advancedBot, BotFields } from "./bot-fields";
import { ChoiceField, Fold, Hint, KvField } from "./fields";
import { useMissionScene } from "./mission-scene";
import { FieldLabel } from "./options/field-label";
import { KeyFields } from "./options/key-fields";
import { BotPreview, TankPreview } from "./robot-preview";
import { OnTab } from "./settings-tab";
import {
	BlockFields,
	PartButton,
	PickButton,
	type Sends,
	SwapButton,
} from "./spawner-parts";
import { advancedTank, TankFields } from "./tank-fields";
import { TOUCH_ICON } from "./touch";

/** How many settings on the Advanced tab are set, for all it sends. */
export function advancedIn(spawner: Spawner | null, map: string): number {
	if (!spawner) {
		return 0;
	}
	if (spawner.kind === "raw") {
		return partsOf(spawner).reduce(
			(sum, { robot }) => sum + advancedIn(robot, map),
			0
		);
	}
	return spawner.kind === "bot"
		? advancedBot(spawner)
		: advancedTank(spawner, map);
}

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

/** One robot or tank: how it looks now, a button to swap it, its settings. */
export function SingleFields({
	onChange,
	robot,
	sends,
}: {
	onChange: (robot: Single) => void;
	robot: Single;
	sends: Sends;
}) {
	const { templates } = useMissionScene();
	const swap = (
		<SwapButton
			onPick={(pick) => onChange(swapRobot(robot, pick, templates))}
			sends={sends}
		/>
	);
	return (
		<div className="@container min-w-0">
			<div className="grid min-w-0 @3xl:grid-cols-[minmax(0,1fr)_13rem] @3xl:items-start gap-5">
				{robot.kind === "bot" ? (
					<>
						<BotPreview action={swap} bot={robot} />
						<BotFields bot={robot} onChange={onChange} />
					</>
				) : (
					<>
						<TankPreview action={swap} tank={robot} />
						<TankFields onChange={onChange} tank={robot} />
					</>
				)}
			</div>
		</div>
	);
}

const isSetting = (node: KvNode) => readSpawner(node) === null;

/** What a group sends as icons, the open one's settings, and its own. */
function GroupFields({
	allowTank,
	onChange,
	raw,
}: {
	allowTank: boolean;
	onChange: (spawner: Spawner) => void;
	raw: RawSpawner;
}) {
	const { templates } = useMissionScene();
	const [at, setAt] = useState<number | null>(null);
	const parts = partsOf(raw);
	const open = parts.find((part) => part.at === at) ?? parts[0];
	const block = blockOf(raw);
	const picks = otherPicks(block, allowTank);
	const nodes = nodesOf(raw.node);
	const add = (added: readonly KvNode[]) => {
		const next = addNodes(raw, added);
		onChange(next);
		setAt(partsOf(next).at(-1)?.at ?? null);
	};
	const labelOf = (robot: Spawner) =>
		robot.kind === "raw" ? groupLabel(robot) : faceOf(robot, templates).label;
	const label = open ? labelOf(open.robot) : "";
	const hasItems =
		!open ||
		open.robot.kind === "bot" ||
		(open.robot.kind === "raw" && isGroup(open.robot));
	return (
		<div className="grid min-w-0 gap-5">
			<div className="flex flex-wrap items-center gap-1.5">
				{parts.map((part) => (
					<PartButton
						key={part.robot.id}
						label={labelOf(part.robot)}
						on={part.at === open?.at}
						onClick={() => setAt(part.at)}
						robot={part.robot}
					/>
				))}
				<PickButton
					className="h-14 rounded-xl"
					icon={<PlusIcon data-icon="inline-start" />}
					label="Add"
					onPick={(robot) => add(spawnerNodes(robot))}
					sends={{
						allowTank,
						others: { onPick: (pick) => add([pick.start()]), picks },
					}}
					title="Add to the group"
				/>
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
				<OneSpawner
					key={open.robot.id}
					nested
					onChange={(robot) => onChange(setMember(raw, open.at, robot))}
					sends={{
						allowTank,
						others: {
							onPick: (pick) =>
								onChange(putNodes(raw, open.at, [pick.start()])),
							picks,
						},
					}}
					spawner={open.robot}
				/>
			) : null}
			{hasItems ? null : (
				<>
					<OnTab tab="items">
						<Hint>{label} carries no items.</Hint>
					</OnTab>
					<OnTab tab="cosmetics">
						<Hint>{label} wears no cosmetics.</Hint>
					</OnTab>
				</>
			)}
			<OnTab tab="advanced">
				<section className="grid gap-2">
					<FieldLabel
						group="players"
						hint="What holds for the whole group."
						label="Group settings"
					/>
					<KeyFields
						block={block}
						nodes={nodes.filter(isSetting)}
						onChange={(next) =>
							onChange({
								...raw,
								node: {
									...raw.node,
									value: replaceMatching(nodes, isSetting, next),
								},
							})
						}
					/>
				</section>
				<Fold group="files" title="Group as text">
					<KvField
						group="files"
						hint="The whole block as the .pop file has it."
						label={groupLabel(raw)}
						nodes={[raw.node]}
						onChange={([node]) => {
							const typed = node && readSpawner(node);
							if (typed) {
								onChange({ ...typed, id: raw.id });
							}
						}}
						rows={8}
					/>
				</Fold>
			</OnTab>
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

/** The settings of one spawner; a robot in a group has no way of its own. */
function OneSpawner({
	nested = false,
	onChange,
	sends,
	spawner,
}: {
	nested?: boolean;
	onChange: (spawner: Spawner) => void;
	sends: Sends;
	spawner: Spawner;
}) {
	if (spawner.kind === "raw" && !isGroup(spawner)) {
		return (
			<OnTab tab="robot">
				<BlockFields
					block={blockOf(spawner)}
					label={groupLabel(spawner)}
					node={spawner.node}
					onChange={(node) => onChange({ ...spawner, node })}
					onPick={onChange}
					sends={sends}
				/>
			</OnTab>
		);
	}
	const mode = nested && spawner.kind !== "raw" ? null : modeOf(spawner);
	return (
		<div className="grid min-w-0 gap-5">
			{mode ? (
				<OnTab tab="robot">
					<ChoiceField
						group="spawn"
						label="What comes"
						onChange={(next) => onChange(sendAs(spawner, next))}
						options={modeOptions(modesFor(spawner))}
						value={mode}
					/>
				</OnTab>
			) : null}
			{spawner.kind === "raw" ? (
				<GroupFields
					allowTank={sends.allowTank}
					onChange={onChange}
					raw={spawner}
				/>
			) : (
				<SingleFields onChange={onChange} robot={spawner} sends={sends} />
			)}
		</div>
	);
}

export function SpawnerFields({
	allowTank,
	block,
	extra,
	onChange,
	spawner,
}: {
	allowTank: boolean;
	/** The block it stands in, as the key list names it. */
	block: string;
	/** The other keys of that block; some of them send something too. */
	extra: readonly KvNode[];
	onChange: (patch: { extra?: KvNode[]; spawner?: Spawner | null }) => void;
	spawner: Spawner | null;
}) {
	const picks = otherPicks(block, allowTank);
	const sent = extra.flatMap((node, at) => {
		const info = otherInfo(block, node);
		return info ? [{ at, info, node }] : [];
	});
	const without = (at: number) => extra.filter((_, i) => i !== at);
	const put = (at: number, next: KvNode) =>
		extra.map((node, i) => (i === at ? next : node));
	/** In the place of the robot, or of the other key at `at`. */
	const sendOther = (pick: OtherPick, at: number | null) => {
		const node = pick.start();
		const gun = readSpawner(node);
		if (gun) {
			onChange(
				at === null ? { spawner: gun } : { extra: without(at), spawner: gun }
			);
		} else if (at === null) {
			onChange({ extra: [...extra, node], spawner: null });
		} else {
			onChange({ extra: put(at, node) });
		}
	};
	const sendsAt = (at: number | null): Sends => ({
		allowTank,
		others: { onPick: (pick) => sendOther(pick, at), picks },
	});
	return (
		<div className="grid min-w-0 gap-5">
			<OnTab tab="robot">
				{sent.map(({ at, info, node }) => (
					<BlockFields
						block={info.block ?? ""}
						key={`${at}-${info.key}`}
						label={info.label}
						node={node}
						onChange={(next) => onChange({ extra: put(at, next) })}
						onPick={(robot) => onChange({ extra: without(at), spawner: robot })}
						rafmod={info.rafmod}
						sends={sendsAt(at)}
					/>
				))}
			</OnTab>
			{spawner ? (
				<OneSpawner
					onChange={(next) => onChange({ spawner: next })}
					sends={sendsAt(null)}
					spawner={spawner}
				/>
			) : null}
			{spawner || sent.length > 0 ? null : (
				<OnTab tab="robot">
					<div>
						<PickButton
							icon={<PlusIcon data-icon="inline-start" />}
							label="Pick what comes"
							onPick={(robot) => onChange({ spawner: robot })}
							sends={sendsAt(null)}
							title="Pick what comes"
						/>
					</div>
				</OnTab>
			)}
		</div>
	);
}
