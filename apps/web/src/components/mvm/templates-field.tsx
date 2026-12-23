"use client";

// The mission's own templates (#1618): each a robot, a tank or a squad with
// its picture, to add, name, copy, delete and set up like one in a wave.

import { Button } from "@hype/ui/components/button";
import { PlusIcon } from "lucide-react";
import { useMemo, useState } from "react";

import { nodesOf, replaceMatching } from "@/lib/mvm/key-nodes";
import type { KvNode } from "@/lib/mvm/keyvalues";
import type { Mission } from "@/lib/mvm/mission";
import { settingsOf, withSettings } from "@/lib/mvm/other-spawns";
import { spawnerNodes } from "@/lib/mvm/pop-export";
import { readSpawner } from "@/lib/mvm/pop-import";
import { insertAfter } from "@/lib/mvm/reorder";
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
import { NamedRow } from "./options/named-row";
import { RobotIcon } from "./robot-face";
import { RobotGridDialog } from "./robot-grid";
import { SingleFields, SpawnerFields } from "./spawner-fields";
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
	const nodes = nodesOf(node);
	const sent = nodes.find(isSpawner);
	const isOther = (one: KvNode) => one !== sent;
	const extra = nodes.filter(isOther);
	const setExtra = (next: readonly KvNode[]) =>
		replaceMatching(nodes, isOther, next);
	return (
		<>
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
			<section className="grid min-w-0 gap-2">
				<FieldLabel group="other" label="Squad settings" />
				<KeyFields
					block="waveSpawn"
					nodes={settingsOf(extra)}
					onChange={(next) => onChange(setExtra(withSettings(extra, next)))}
				/>
			</section>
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
			label="As text"
			nodes={[node]}
			onChange={([next]) => next && onChange(next)}
		/>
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
	const [openAt, setOpenAt] = useState<number | null>(null);
	const [adding, setAdding] = useState(false);
	const uses = useMemo(() => templateUses(mission), [mission]);
	const names = templates.map(({ key }) => key);
	const set = (next: KvNode[]) => onChange({ ...mission, templates: next });
	const add = (robot: Single) => {
		set([...templates, newTemplate(robot, names)]);
		setOpenAt(templates.length);
	};
	const duplicate = (node: KvNode, at: number) => {
		set(
			insertAfter(templates, at, { ...node, key: freshName(names, node.key) })
		);
		setOpenAt(at + 1);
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
					{templates.map((node, at) => {
						const isTaken = (name: string) =>
							templates.some(
								(other, i) => i !== at && sameName(other.key, name)
							);
						return (
							// biome-ignore lint/suspicious/noArrayIndexKey: the place is all a template has
							<li className="min-w-0" key={at}>
								<NamedRow
									icon={<RobotIcon face={templateFace(node, templates)} />}
									isTaken={isTaken}
									name={node.key}
									note={noteOf(node, uses.get(node.key.toLowerCase()) ?? 0)}
									onDuplicate={() => duplicate(node, at)}
									onOpenChange={(open) => setOpenAt(open ? at : null)}
									onRemove={() => {
										set(templates.filter((_, i) => i !== at));
										setOpenAt(null);
									}}
									onRename={(name) =>
										onChange(renameTemplate(mission, at, name))
									}
									open={openAt === at}
								>
									<TemplateFields
										id={`template-${at}`}
										node={node}
										onChange={(next) =>
											set(templates.map((old, i) => (i === at ? next : old)))
										}
									/>
								</NamedRow>
							</li>
						);
					})}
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
			<RobotGridDialog
				onOpenChange={setAdding}
				onPick={add}
				open={adding}
				title="Start from"
			/>
			<Fold title="Templates as text">
				<KvField
					group="template"
					hint="All of them as the .pop file has them. Paste more here."
					label="Templates"
					nodes={templates}
					onChange={(next) => {
						set(next);
						setOpenAt(null);
					}}
					rows={8}
				/>
			</Fold>
		</section>
	);
}
