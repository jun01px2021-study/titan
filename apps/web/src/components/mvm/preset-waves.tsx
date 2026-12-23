"use client";

// Adds a wave to the open mission: a blank one, a ready-made one (#1618) or
// one out of Valve's missions (#1436).

import { Button } from "@hype/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { Tabs, TabsList, TabsTrigger } from "@hype/ui/components/tabs";
import { cn } from "@hype/ui/lib/utils";
import { PlusIcon } from "lucide-react";
import { useState } from "react";

import { moveWave } from "@/lib/mvm/map-spots";
import type { Mission, Wave } from "@/lib/mvm/mission";
import { summarizeWave } from "@/lib/mvm/mission-checks";
import { addWave, type PieceSource } from "@/lib/mvm/presets/pieces";
import { READY_SOURCE } from "@/lib/mvm/presets/ready";
import { tallyFaces } from "@/lib/mvm/squad";

import { PRESET_CARD, PRESET_CARDS } from "./preset-missions";
import { BlankWave, ReadyWaves } from "./preset-ready";
import { PresetSource, usePresetTarget } from "./preset-source";
import { FaceTally } from "./robot-face";

const MAX_FACES = 8;

function WaveCards({
	onPick,
	source,
}: {
	onPick: (wave: Wave) => void;
	source: Mission;
}) {
	return (
		<div className={PRESET_CARDS} data-preset-waves="">
			{source.waves.map((wave, i) => (
				<button
					className={cn(PRESET_CARD, "flex flex-col gap-2 p-3")}
					key={wave.id}
					onClick={() => onPick(wave)}
					type="button"
				>
					<span className="font-semibold">Wave {i + 1}</span>
					<span className="flex-1">
						<FaceTally
							max={MAX_FACES}
							tally={tallyFaces(wave.spawns, source.templates)}
						/>
					</span>
					<span className="text-muted-foreground text-xs tabular-nums">
						{summarizeWave(wave).credits} credits
					</span>
				</button>
			))}
		</div>
	);
}

type Tab = "missions" | "ready";

/** The last card of the wave strip. */
export function AddWave({
	onAdded,
	onBlank,
}: {
	onAdded: (id: string) => void;
	onBlank: () => void;
}) {
	const target = usePresetTarget();
	const [open, setOpen] = useState(false);
	const [tab, setTab] = useState<Tab>("ready");
	if (!target) {
		return null;
	}
	const { map } = target.mission;
	const add = (source: PieceSource & { map?: string }, wave: Wave) => {
		const { id, mission } = addWave(
			target.mission,
			source,
			moveWave(wave, source.map ?? "", map)
		);
		setOpen(false);
		target.onChange(mission);
		onAdded(id);
	};
	return (
		<>
			<Button
				className="h-auto min-h-32 w-28 flex-col rounded-xl"
				onClick={() => setOpen(true)}
				variant="outline"
			>
				<PlusIcon />
				Add wave
			</Button>
			<Dialog onOpenChange={setOpen} open={open}>
				<DialogContent className="sm:max-w-2xl">
					<DialogHeader>
						<DialogTitle>Add a wave</DialogTitle>
						<DialogDescription>
							Start blank, or pick one and change what you like.
						</DialogDescription>
					</DialogHeader>
					<BlankWave
						onPick={() => {
							setOpen(false);
							onBlank();
						}}
					/>
					<Tabs onValueChange={(value) => setTab(value as Tab)} value={tab}>
						<TabsList aria-label="Where the wave comes from">
							<TabsTrigger value="ready">Ready-made</TabsTrigger>
							<TabsTrigger value="missions">From a mission</TabsTrigger>
						</TabsList>
					</Tabs>
					{tab === "ready" ? (
						<ReadyWaves map={map} onPick={(wave) => add(READY_SOURCE, wave)} />
					) : (
						<PresetSource map={map}>
							{(source) => (
								<WaveCards
									onPick={(wave) => add(source, wave)}
									source={source}
								/>
							)}
						</PresetSource>
					)}
				</DialogContent>
			</Dialog>
		</>
	);
}
