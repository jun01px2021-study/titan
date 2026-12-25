"use client";

// The mission's own templates (#1618): each a robot, a tank or a squad with
// its picture, to add, name, copy, delete and set up like one in a wave, in a
// dialog of the same kind (#1951).

import { Button } from "@hype/ui/components/button";
import { Dialog } from "@hype/ui/components/dialog";
import { PlusIcon } from "lucide-react";
import { useMemo, useState } from "react";

import { nodesOf, replaceMatching } from "@/lib/mvm/key-nodes";
import type { KvNode } from "@/lib/mvm/keyvalues";
import type { Mission } from "@/lib/mvm/mission";
import { settingsOf, withSettings } from "@/lib/mvm/other-spawns";
import { spawnerNodes } from "@/lib/mvm/pop-export";
import { readSpawner } from "@/lib/mvm/pop-import";
import { insertAfter } from "@/lib/mvm/reorder";
import { type SettingsTab, tabsOf } from "@/lib/mvm/settings-tabs";
import type { Single } from "@/lib/mvm/squad";
import {
	freshName,
	newTemplate,
	renameTemplate,
	sameName,
	spawnerAt,
	templateRobot,
	templateUses,
	withRobot,
} from "@/lib/mvm/template-edit";
import {
	type TemplateKind,
	templateFace,
	templateKind,
} from "@/lib/mvm/templates";

import { Fold, KvField } from "./fields";
import { FieldLabel } from "./options/field-label";
import { KeyFields } from "./options/key-fields";
import { NameBox, NamedActions, NamedLine } from "./options/named-row";
import { RobotIcon } from "./robot-face";
import { RobotGridDialog } from "./robot-grid";
import { SettingsPanel, useShown } from "./settings-dialog";
import { OnTab, useSettingsTab } from "./settings-tab";
import { advancedIn, SingleFields, SpawnerFields } from "./spawner-fields";
import type { Sends } from "./spawner-parts";
import { TOUCH_ROW } from "./touch";

const KIND_LABELS: Readonly<Record<TemplateKind, string>> = {
	bot: "Robot",
	tank: "Tank",
	waveSpawn: "Squad",
};

const isSpawner = (node: KvNode) => readSpawner(node) !== null;

const NO_OTHERS = { onPick: () => undefined, picks: [] };
const ROBOT_ONLY: Sends = { allowTank: false, others: NO_OTHERS };
const TANK_OR_ROBOT: Sends = { allowTank: true, others: NO_OTHERS };

/** "Robot, used 3 times" */
function noteOf(node: KvNode, uses: number): string {
	const kind = KIND_LABELS[templateKind(node)];
	if (uses === 0) {
		return `${kind}, not used`;
	}
	return `${kind}, used ${uses === 1 ? "once" : `${uses} times`}`;
}

const OWN_TAB = { advanced: false, label: "Squad" };

/** What a template sends; null for a squad without robots, or plain text. */
function sentBy(node: KvNode, id: string) {
	const robot = templateRobot(node, id);
	if (robot) {
		return robot;
	}
	const sent = nodesOf(node).find(isSpawner);
	return sent ? spawnerAt(sent, id) : null;
}

/** The settings of a squad and what it sends. */
function SquadTemplate({
	id,
	node,
	onChange,
}: {
	id: string;
	node: KvNode;
	onChange: (value: KvNode[]) => void;
}) {
	const tab = useSettingsTab();
	const nodes = nodesOf(node);
	const sent = nodes.find(isSpawner);
	const isOther = (one: KvNode) => one !== sent;
	const extra = nodes.filter(isOther);
	const setExtra = (next: readonly KvNode[]) =>
		replaceMatching(nodes, isOther, next);
	return (
		<>
			<div className="min-w-0" hidden={tab === "squad"}>
				<SpawnerFields
					allowTank
					block="waveSpawn"
					extra={extra}
					onChange={(patch) => {
						const next = setExtra(patch.extra ?? extra);
						onChange(
							patch.spawner === undefined
								? next
								: replaceMatching(
										next,
										(one) => one === sent,
										spawnerNodes(patch.spawner)
									)
						);
					}}
					spawner={sent ? spawnerAt(sent, id) : null}
				/>
			</div>
			<OnTab tab="squad">
				<section className="grid min-w-0 gap-2">
					<FieldLabel group="other" label="Squad settings" />
					<KeyFields
						block="waveSpawn"
						nodes={settingsOf(extra)}
						onChange={(next) => onChange(setExtra(withSettings(extra, next)))}
					/>
				</section>
			</OnTab>
		</>
	);
}

function TemplateFields({
	id,
	node,
	onChange,
}: {
	id: string;
	node: KvNode;
	onChange: (node: KvNode) => void;
}) {
	const robot = templateRobot(node, id);
	if (robot) {
		const set = (next: Single) => {
			// The game never gets to the end of a template that starts from itself.
			const isLoop =
				next.kind === "bot" &&
				sameName(next.template, node.key) &&
				!(robot.kind === "bot" && sameName(robot.template, node.key));
			if (!isLoop) {
				onChange(withRobot(node, next));
			}
		};
		return (
			<SingleFields
				onChange={set}
				robot={robot}
				sends={robot.kind === "tank" ? TANK_OR_ROBOT : ROBOT_ONLY}
			/>
		);
	}
	return Array.isArray(node.value) ? (
		<SquadTemplate
			id={id}
			node={node}
			onChange={(value) => onChange({ ...node, value })}
		/>
	) : (
		<KvField
			group="files"
			label="As text"
			nodes={[node]}
			onChange={([next]) => next && onChange(next)}
		/>
	);
}

interface TemplateItem {
	id: string;
	node: KvNode;
}

interface OpenTemplate {
	id: string | null;
	tab: SettingsTab;
}

/** The open template's settings, with the ones before and after it. */
function TemplateSettings({
	items,
	mission,
	onChange,
	onDuplicate,
	onOpen,
	onRemove,
	onRename,
	opened,
	uses,
}: {
	items: readonly TemplateItem[];
	mission: Mission;
	onChange: (at: number, node: KvNode) => void;
	onDuplicate: (at: number) => void;
	onOpen: (id: string | null, tab?: SettingsTab) => void;
	onRemove: (at: number) => void;
	onRename: (at: number, name: string) => void;
	opened: OpenTemplate;
	uses: ReadonlyMap<string, number>;
}) {
	const { index, item, open } = useShown(items, opened.id, () => onOpen(null));
	if (!item) {
		return null;
	}
	const { id, node } = item;
	const sent = sentBy(node, id);
	const isSquad = Array.isArray(node.value) && !templateRobot(node, id);
	const count = Math.max(items.length, index + 1);
	return (
		<Dialog
			onOpenChange={(next) => {
				if (!next) {
					onOpen(null);
				}
			}}
			open={open}
		>
			<SettingsPanel
				actions={
					<NamedActions
						name={node.key}
						onDuplicate={() => onDuplicate(index)}
						onRemove={() => onRemove(index)}
					/>
				}
				advanced={advancedIn(sent, mission.map)}
				count={count}
				id={id}
				index={index}
				line={() =>
					document.querySelector<HTMLElement>(`[data-template="${id}"] button`)
				}
				onStep={(to) => onOpen(items[to]?.id ?? id, opened.tab)}
				onTab={(tab) => onOpen(id, tab)}
				place={`Template ${index + 1} of ${count}. ${noteOf(
					node,
					uses.get(node.key.toLowerCase()) ?? 0
				)}`}
				tab={opened.tab}
				tabs={tabsOf(sent, isSquad ? OWN_TAB : undefined)}
				title={node.key}
				what="template"
			>
				<OnTab tab="robot">
					<div className="grid min-w-0 gap-2">
						<FieldLabel group="name" label="Template name" />
						<NameBox
							isTaken={(name) =>
								items.some(
									(other) => other.id !== id && sameName(other.node.key, name)
								)
							}
							name={node.key}
							onChange={(name) => onRename(index, name)}
						/>
					</div>
				</OnTab>
				<TemplateFields
					id={id}
					node={node}
					onChange={(next) => onChange(index, next)}
				/>
			</SettingsPanel>
		</Dialog>
	);
}

export function TemplatesField({
	mission,
	onChange,
}: {
	mission: Mission;
	onChange: (mission: Mission) => void;
}) {
	const { templates } = mission;
	const [opened, setOpened] = useState<OpenTemplate>({
		id: null,
		tab: "robot",
	});
	const [adding, setAdding] = useState(false);
	const uses = useMemo(() => templateUses(mission), [mission]);
	// A template has no id of its own, only its place.
	const items = useMemo(
		() => templates.map((node, at) => ({ id: `template-${at}`, node })),
		[templates]
	);
	const open = (id: string | null, tab?: SettingsTab) =>
		setOpened((old) => ({
			id,
			tab: tab ?? (id === null ? old.tab : "robot"),
		}));
	const names = templates.map(({ key }) => key);
	const set = (next: KvNode[]) => onChange({ ...mission, templates: next });
	const add = (robot: Single) => {
		set([...templates, newTemplate(robot, names)]);
		open(`template-${templates.length}`);
	};
	const duplicate = (at: number) => {
		const node = templates[at];
		if (node) {
			set(
				insertAfter(templates, at, { ...node, key: freshName(names, node.key) })
			);
			open(`template-${at + 1}`);
		}
	};
	return (
		<section className="grid min-w-0 gap-3" data-templates="">
			<FieldLabel
				group="template"
				hint="Robots, tanks and squads set up once and used in many places. A change here changes all of them."
				label="Templates"
			/>
			{templates.length > 0 ? (
				<ul className="grid min-w-0 gap-1.5">
					{items.map(({ id, node }) => (
						<li
							className="grid min-w-0 rounded-xl bg-tint p-1.5"
							data-template={id}
							key={id}
						>
							<NamedLine
								dialog
								icon={<RobotIcon face={templateFace(node, templates)} />}
								name={node.key}
								note={noteOf(node, uses.get(node.key.toLowerCase()) ?? 0)}
								onClick={() => open(id)}
								open={opened.id === id}
							/>
						</li>
					))}
				</ul>
			) : null}
			<div>
				<Button
					className={TOUCH_ROW}
					onClick={() => setAdding(true)}
					variant="outline"
				>
					<PlusIcon data-icon="inline-start" />
					Add a template
				</Button>
			</div>
			<TemplateSettings
				items={items}
				mission={mission}
				onChange={(at, next) =>
					set(templates.map((old, i) => (i === at ? next : old)))
				}
				onDuplicate={duplicate}
				onOpen={open}
				onRemove={(at) => {
					set(templates.filter((_, i) => i !== at));
					open(null);
				}}
				onRename={(at, name) => onChange(renameTemplate(mission, at, name))}
				opened={opened}
				uses={uses}
			/>
			<RobotGridDialog
				onOpenChange={setAdding}
				onPick={add}
				open={adding}
				title="Start from"
			/>
			<Fold group="files" title="Templates as text">
				<KvField
					group="template"
					hint="All of them as the .pop file has them. Paste more here."
					label="Templates"
					nodes={templates}
					onChange={(next) => {
						set(next);
						open(null);
					}}
					rows={8}
				/>
			</Fold>
		</section>
	);
}
