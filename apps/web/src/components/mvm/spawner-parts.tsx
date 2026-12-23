"use client";

// The pieces of what a squad sends (#1618): the button that opens the robot
// grid, a block with all its settings, and one thing of a group as an icon.

import { Button } from "@hype/ui/components/button";
import { cn } from "@hype/ui/lib/utils";
import { RefreshCwIcon } from "lucide-react";
import { type ReactNode, useState } from "react";

import { nodesOf } from "@/lib/mvm/key-nodes";
import type { KvNode } from "@/lib/mvm/keyvalues";
import type { Spawner } from "@/lib/mvm/mission";
import { facesOf, type Single } from "@/lib/mvm/squad";

import { useMissionScene } from "./mission-scene";
import { KeyFields } from "./options/key-fields";
import { RafmodMark } from "./options/rafmod-mark";
import { OtherIcon } from "./other-icon";
import { RobotIcon } from "./robot-face";
import { type OtherSends, RobotGridDialog } from "./robot-grid";
import { TOUCH_ROW } from "./touch";

/** Robots shown of a group inside a group. */
const MAX_FACES = 3;

/** What can be picked in a place, besides robots. */
export interface Sends {
	allowTank: boolean;
	others: OtherSends;
}

/** A button that opens the robot grid. */
export function PickButton({
	className = TOUCH_ROW,
	icon,
	label,
	onPick,
	sends,
	title,
}: {
	className?: string;
	icon: ReactNode;
	label: string;
	onPick: (robot: Single) => void;
	sends: Sends;
	title: string;
}) {
	const [open, setOpen] = useState(false);
	return (
		<>
			<Button
				className={className}
				onClick={() => setOpen(true)}
				variant="outline"
			>
				{icon}
				{label}
			</Button>
			<RobotGridDialog
				allowTank={sends.allowTank}
				onOpenChange={setOpen}
				onPick={onPick}
				open={open}
				others={sends.others}
				title={title}
			/>
		</>
	);
}

export function SwapButton({
	onPick,
	sends,
}: {
	onPick: (robot: Single) => void;
	sends: Sends;
}) {
	return (
		<PickButton
			icon={<RefreshCwIcon data-icon="inline-start" />}
			label="Change to another"
			onPick={onPick}
			sends={sends}
			title="Change to"
		/>
	);
}

/** A sentry gun, a spawn template or a boss, with every setting it has. */
export function BlockFields({
	block,
	label,
	node,
	onChange,
	onPick,
	rafmod = false,
	sends,
}: {
	block: string;
	label: string;
	node: KvNode;
	onChange: (node: KvNode) => void;
	onPick: (robot: Single) => void;
	rafmod?: boolean;
	sends: Sends;
}) {
	return (
		<div className="grid min-w-0 gap-3" data-other-spawn={node.key}>
			<div className="flex flex-wrap items-center gap-3">
				<OtherIcon name={node.key} size="lg" />
				<span className="flex flex-1 items-center gap-1.5 font-semibold">
					{label}
					{rafmod ? <RafmodMark /> : null}
				</span>
				<SwapButton onPick={onPick} sends={sends} />
			</div>
			<KeyFields
				block={block}
				nodes={nodesOf(node)}
				onChange={(value) => onChange({ ...node, value })}
			/>
		</div>
	);
}

/** One thing of a group as a button; a group in it shows its robots. */
export function PartButton({
	label,
	on,
	onClick,
	robot,
}: {
	label: string;
	on: boolean;
	onClick: () => void;
	robot: Spawner;
}) {
	const { templates } = useMissionScene();
	const faces = facesOf(robot, templates)
		.slice(0, MAX_FACES)
		.map((face, place) => ({ face, key: `${place}:${face.look}` }));
	return (
		<button
			aria-label={label}
			aria-pressed={on}
			className={cn(
				"flex gap-0.5 rounded-xl p-1 transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring",
				on ? "bg-brand/40" : "hover:bg-tint-strong"
			)}
			onClick={onClick}
			title={label}
			type="button"
		>
			{faces.length > 0 ? (
				faces.map(({ face, key }) => (
					<RobotIcon face={face} key={key} size="lg" />
				))
			) : (
				<RobotIcon face={{ giant: false, look: "unknown" }} size="lg" />
			)}
		</button>
	);
}
