"use client";

// The robot grid (#1303): every class, the tank and the robots TF2 ships, as
// icons to pick from. It adds a squad, adds a robot to one, or puts another
// robot in the place of one.

import { Button } from "@hype/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { cn } from "@hype/ui/lib/utils";
import { type ReactNode, useState } from "react";

import { BOT_CLASSES, type BotClass, newTank } from "@/lib/mvm/mission";
import { classBot, templateBot } from "@/lib/mvm/robot-picks";
import {
	CLASS_IDS,
	classLabel,
	faceOf,
	READY_ROBOTS,
	type RobotFace,
} from "@/lib/mvm/robots";
import type { Single } from "@/lib/mvm/squad";

import { TOUCH_ICON, TOUCH_ROW } from "./fields";
import { useMissionScene } from "./mission-scene";
import { RobotIcon } from "./robot-face";

const TILES = "grid grid-cols-3 gap-2 sm:grid-cols-5";
const BUSTER = "T_TFBot_SentryBuster";
const TANK_FACE = { giant: false, look: "tank" } as const;
const BUSTER_FACE = { giant: false, look: "buster" } as const;

function Tile({
	children,
	face,
	onPick,
}: {
	children: ReactNode;
	face: Pick<RobotFace, "giant" | "look">;
	onPick: () => void;
}) {
	return (
		<button
			className="flex min-w-0 flex-col items-center gap-2 rounded-xl bg-tint p-2.5 text-center text-xs transition-colors hover:bg-tint-strong focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring"
			onClick={onPick}
			type="button"
		>
			<RobotIcon face={face} size="lg" />
			<span className="line-clamp-2 min-w-0 max-w-full break-words font-medium">
				{children}
			</span>
		</button>
	);
}

function Section({ children, title }: { children: ReactNode; title: string }) {
	return (
		<section className="grid gap-2">
			<h3 className="font-semibold text-sm">{title}</h3>
			<div className={TILES}>{children}</div>
		</section>
	);
}

/** Narrows the ready robots to one class, or none for all of them. */
function ClassFilter({
	onChange,
	value,
}: {
	onChange: (value: BotClass | null) => void;
	value: BotClass | null;
}) {
	return (
		<div className="flex flex-wrap gap-1">
			<Button
				aria-pressed={value === null}
				className={TOUCH_ROW}
				onClick={() => onChange(null)}
				variant={value === null ? "default" : "outline"}
			>
				All
			</Button>
			{BOT_CLASSES.map((botClass) => {
				const on = value === botClass;
				return (
					<Button
						aria-label={classLabel(botClass)}
						aria-pressed={on}
						className={cn("p-0.5", TOUCH_ICON, on && "bg-brand/40")}
						key={botClass}
						onClick={() => onChange(on ? null : botClass)}
						size="icon"
						title={classLabel(botClass)}
						variant="outline"
					>
						<RobotIcon
							face={{ giant: false, look: CLASS_IDS[botClass] }}
							size="sm"
						/>
					</Button>
				);
			})}
		</div>
	);
}

export function RobotGridDialog({
	allowTank = true,
	onOpenChange,
	onPick,
	open,
	title,
}: {
	allowTank?: boolean;
	onOpenChange: (open: boolean) => void;
	onPick: (robot: Single) => void;
	open: boolean;
	title: string;
}) {
	const { templates } = useMissionScene();
	const [only, setOnly] = useState<BotClass | null>(null);
	const pick = (robot: Single) => {
		onOpenChange(false);
		onPick(robot);
	};
	const ready = READY_ROBOTS.filter(
		(robot) =>
			robot.template !== BUSTER && (only === null || robot.botClass === only)
	);
	const own = templates.map((node) => {
		const robot = templateBot(node.key);
		return { face: faceOf(robot, templates), robot };
	});
	const groups = [
		{ robots: ready.filter((robot) => !robot.giant), title: "Ready robots" },
		{ robots: ready.filter((robot) => robot.giant), title: "Ready giants" },
	];
	return (
		<Dialog onOpenChange={onOpenChange} open={open}>
			<DialogContent className="sm:max-w-2xl">
				<DialogHeader>
					<DialogTitle>{title}</DialogTitle>
					<DialogDescription>
						A plain class to set up yourself, or a robot TF2 already has.
					</DialogDescription>
				</DialogHeader>
				<div className="grid gap-5" data-robot-grid="">
					<Section title="Classes">
						{BOT_CLASSES.map((botClass) => (
							<Tile
								face={{ giant: false, look: CLASS_IDS[botClass] }}
								key={botClass}
								onPick={() => pick(classBot(botClass))}
							>
								{classLabel(botClass)}
							</Tile>
						))}
						{allowTank ? (
							<Tile face={TANK_FACE} onPick={() => pick(newTank())}>
								Tank
							</Tile>
						) : null}
						<Tile face={BUSTER_FACE} onPick={() => pick(templateBot(BUSTER))}>
							Sentry Buster
						</Tile>
					</Section>
					{own.length > 0 ? (
						<Section title="This mission's own robots">
							{own.map(({ face, robot }) => (
								<Tile
									face={face}
									key={robot.template}
									onPick={() => pick(robot)}
								>
									{face.label}
								</Tile>
							))}
						</Section>
					) : null}
					<ClassFilter onChange={setOnly} value={only} />
					{groups.map((group) =>
						group.robots.length > 0 ? (
							<Section key={group.title} title={group.title}>
								{group.robots.map((robot) => (
									<Tile
										face={{
											giant: robot.giant,
											look: CLASS_IDS[robot.botClass],
										}}
										key={robot.template}
										onPick={() => pick(templateBot(robot.template))}
									>
										{robot.label}
									</Tile>
								))}
							</Section>
						) : null
					)}
				</div>
			</DialogContent>
		</Dialog>
	);
}
