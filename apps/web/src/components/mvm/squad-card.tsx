"use client";

// One squad of a wave as a card (#1303, #1618): its robots as icons with how
// many come, what they are known for, what they carry and pay, and what is
// wrong with it. Open, it shows its settings: below the line on a wide screen,
// in a drawer on a phone.

import type { TfClass } from "@hype/tf-stage";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { useIsMobile } from "@hype/ui/hooks/use-mobile";
import { cn } from "@hype/ui/lib/utils";
import { ChevronDownIcon } from "lucide-react";
import type { ComponentProps } from "react";

import { Tf2ItemTile } from "@/components/items/tf2-item-tile";
import type { Wave, WaveSpawn } from "@/lib/mvm/mission";
import { isOtherSpawn } from "@/lib/mvm/other-spawns";
import { squadTraits } from "@/lib/mvm/robot-traits";
import { CLASS_IDS, classOf } from "@/lib/mvm/robots";
import { facesOf } from "@/lib/mvm/squad";
import { squadTitle } from "@/lib/mvm/squad-waits";

import { CheckNotes, looseChecks } from "./check-notes";
import { Grip, ListActions } from "./list-actions";
import { useMissionScene } from "./mission-scene";
import { OtherIcon } from "./other-icon";
import { RobotIcon } from "./robot-face";
import { SquadFields } from "./squad-fields";
import { TraitIcons } from "./trait-icons";
import { useItemLook } from "./use-item-look";

const MAX_ICONS = 6;
const MAX_ITEMS = 5;

/** The robots of the squad; a big one ends in a number. */
function SquadIcons({ spawn }: { spawn: WaveSpawn }) {
	const { templates } = useMissionScene();
	const faces = facesOf(spawn.spawner, templates).map((face, place) => ({
		face,
		key: `${place}:${face.look}`,
	}));
	const others = spawn.extra.filter(isOtherSpawn);
	const more = faces.length - MAX_ICONS;
	return (
		<span className="flex shrink-0 flex-wrap gap-1">
			{(more > 0 ? faces.slice(0, MAX_ICONS - 1) : faces).map(
				({ face, key }) => (
					<RobotIcon face={face} key={key} />
				)
			)}
			{more > 0 ? (
				<span className="flex size-9 items-center justify-center rounded-lg bg-tint-strong text-sm tabular-nums">
					+{more + 1}
				</span>
			) : null}
			{[...new Set(others.map(({ key }) => key))].map((key) => (
				<OtherIcon key={key} name={key} />
			))}
		</span>
	);
}

/** What the squad is called: its own name, else its robots. */
export function useSquadTitle(wave: Wave, spawn: WaveSpawn): string {
	const { templates } = useMissionScene();
	return squadTitle(wave, spawn, templates);
}

function SquadItem({ cls, name }: { cls: TfClass | null; name: string }) {
	const look = useItemLook(name, cls);
	return <Tf2ItemTile className="size-8 shrink-0 p-0.5" {...look} />;
}

function SquadItems({ spawn }: { spawn: WaveSpawn }) {
	const { templates } = useMissionScene();
	const { spawner } = spawn;
	if (spawner?.kind !== "bot") {
		return null;
	}
	const items = [...new Set(spawner.items)].filter((item) => item.trim());
	if (items.length === 0) {
		return null;
	}
	const botClass = classOf(spawner, templates);
	const cls = botClass ? CLASS_IDS[botClass] : null;
	return (
		<span className="flex shrink-0 gap-1">
			{items.slice(0, MAX_ITEMS).map((item) => (
				<SquadItem cls={cls} key={item} name={item} />
			))}
		</span>
	);
}

function SquadLine({
	open,
	spawn,
	title,
}: {
	open: boolean;
	spawn: WaveSpawn;
	title: string;
}) {
	const { templates } = useMissionScene();
	return (
		<>
			<SquadIcons spawn={spawn} />
			<span className="grid min-w-32 flex-1 gap-0.5">
				<span className="truncate font-semibold">{title}</span>
				<span className="flex flex-wrap items-center gap-x-2 text-muted-foreground text-xs tabular-nums">
					{spawn.support === "unlimited" ? (
						<span>All wave long</span>
					) : (
						<span>× {spawn.totalCount || "1"}</span>
					)}
					{spawn.totalCurrency ? (
						<span className="flex items-center gap-1">
							{/* biome-ignore lint/performance/noImgElement: a small fixed picture from public/, served as it is */}
							<img
								alt=""
								className="size-4 object-contain"
								height={16}
								src="/art/items/mvm-cash-pack.webp"
								width={16}
							/>
							{spawn.totalCurrency} credits
						</span>
					) : null}
				</span>
				<TraitIcons className="pt-1" sum={squadTraits(spawn, templates)} />
			</span>
			<SquadItems spawn={spawn} />
			<ChevronDownIcon
				className={cn(
					"size-4 shrink-0 text-muted-foreground transition-transform",
					open && "rotate-180"
				)}
			/>
		</>
	);
}

export function SquadCard({
	count,
	index,
	onChange,
	onDuplicate,
	onGrab,
	onMove,
	onOpenChange,
	onRemove,
	onWaveChange,
	open,
	spawn,
	wave,
}: {
	count: number;
	index: number;
	onChange: (spawn: WaveSpawn) => void;
	onDuplicate: () => void;
	onGrab: ComponentProps<typeof Grip>["onPointerDown"];
	onMove: (to: number) => void;
	onOpenChange: (open: boolean) => void;
	onRemove: () => void;
	/** For a change that another squad of the wave is part of. */
	onWaveChange: (wave: Wave) => void;
	open: boolean;
	spawn: WaveSpawn;
	wave: Wave;
}) {
	const { checks } = useMissionScene();
	const phone = useIsMobile();
	const title = useSquadTitle(wave, spawn);
	const own = checks.filter((check) => check.spawnId === spawn.id);
	const actions = (
		<ListActions
			count={count}
			index={index}
			label={title}
			onDuplicate={onDuplicate}
			onMove={onMove}
			onRemove={onRemove}
		/>
	);
	const beside = phone ? null : actions;
	const below = open && !phone;
	const fields = (
		<SquadFields
			onChange={onChange}
			onWaveChange={onWaveChange}
			spawn={spawn}
			wave={wave}
		/>
	);
	return (
		<div
			className="grid min-w-0 gap-2 rounded-xl bg-muted/50 p-2"
			data-squad-card=""
		>
			<div className="flex min-w-0 items-center gap-1">
				<Grip
					at={index}
					count={count}
					label={title}
					onMove={onMove}
					onPointerDown={onGrab}
				/>
				<button
					aria-expanded={open}
					className="flex min-h-11 min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-2 rounded-lg p-1 text-left text-sm transition-colors hover:bg-tint focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring"
					onClick={() => onOpenChange(!open)}
					type="button"
				>
					<SquadLine open={open} spawn={spawn} title={title} />
				</button>
				{beside}
			</div>
			<CheckNotes checks={open ? looseChecks(own) : own} />
			{below ? <div className="px-2 pt-2 pb-3">{fields}</div> : null}
			{phone ? (
				<Dialog onOpenChange={onOpenChange} open={open}>
					<DialogContent className="sm:max-w-2xl">
						<DialogHeader>
							<DialogTitle>{title}</DialogTitle>
							<DialogDescription>
								Squad {index + 1} of {count} in this wave.
							</DialogDescription>
						</DialogHeader>
						{actions}
						<CheckNotes checks={looseChecks(own)} />
						{fields}
					</DialogContent>
				</Dialog>
			) : null}
		</div>
	);
}
