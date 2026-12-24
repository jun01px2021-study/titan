"use client";

// One squad of a wave as a card (#1303, #1618): its robots as icons with how
// many come, what they are known for, what they carry and pay, and what is
// wrong with it. A press opens its settings over the wave (#1951), so the wave
// stays a list.

import type { TfClass } from "@hype/tf-stage";
import { useIsMobile } from "@hype/ui/hooks/use-mobile";
import { ChevronRightIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";

import { Tf2ItemTile } from "@/components/items/tf2-item-tile";
import type { Wave, WaveSpawn } from "@/lib/mvm/mission";
import { isOtherSpawn } from "@/lib/mvm/other-spawns";
import { squadTraits } from "@/lib/mvm/robot-traits";
import { CLASS_IDS, classOf } from "@/lib/mvm/robots";
import { facesOf } from "@/lib/mvm/squad";
import { squadTitle } from "@/lib/mvm/squad-waits";

import { CheckNotes } from "./check-notes";
import { Grip } from "./list-actions";
import { useMissionScene } from "./mission-scene";
import { OtherIcon } from "./other-icon";
import { RobotIcon } from "./robot-face";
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

function SquadLine({ spawn, title }: { spawn: WaveSpawn; title: string }) {
	const { templates } = useMissionScene();
	return (
		<>
			{/* The parts wrap on a phone; the arrow stays at the end of the row. */}
			<span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-2">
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
			</span>
			<ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" />
		</>
	);
}

export function SquadCard({
	actions,
	count,
	index,
	onGrab,
	onMove,
	onOpen,
	open,
	spawn,
	wave,
}: {
	/** Move, copy, delete; a phone has them in the settings. */
	actions: ReactNode;
	count: number;
	index: number;
	onGrab: ComponentProps<typeof Grip>["onPointerDown"];
	onMove: (to: number) => void;
	onOpen: () => void;
	/** Whether its settings are open. */
	open: boolean;
	spawn: WaveSpawn;
	wave: Wave;
}) {
	const { checks } = useMissionScene();
	const phone = useIsMobile();
	const title = useSquadTitle(wave, spawn);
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
					aria-haspopup="dialog"
					className="flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-lg p-1 text-left text-sm transition-colors hover:bg-tint focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring"
					onClick={onOpen}
					type="button"
				>
					<SquadLine spawn={spawn} title={title} />
				</button>
				{phone ? null : <div className="shrink-0">{actions}</div>}
			</div>
			<CheckNotes
				checks={checks.filter((check) => check.spawnId === spawn.id)}
			/>
		</div>
	);
}
