"use client";

// "All presets" of the Loadout (#2024): their order, and a random one by
// itself.
import type {
	LoadoutPresetView,
	PresetMoment,
} from "@hype/contracts/loadout-presets";
import { weaponClassOf } from "@hype/contracts/weapon-loadout";
import { Button } from "@hype/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { ArrowDownIcon, ArrowUpIcon } from "lucide-react";

import { RollChoices } from "@/components/studio/randomize/roll-choices";

import { presetTitle } from "./equip-words";
import { movedIds } from "./preset-changes";
import { MOMENT_CHOICES } from "./shuffle-slots";
import { useOrderPresets, useRandomPreset } from "./use-presets";

/** "In use, Medic, Heavy, shuffled": what is special about a preset. */
const noteOf = (preset: LoadoutPresetView, active: boolean): string =>
	[
		active ? "In use" : "",
		...preset.classes.map((classType) => weaponClassOf(classType)?.name ?? ""),
		preset.shuffle ? "Shuffles by itself" : "",
	]
		.filter(Boolean)
		.join(", ");

export function PresetListDialog({
	activePreset,
	onOpenChange,
	onShow,
	open,
	presets,
	randomPreset,
}: {
	activePreset: number;
	onOpenChange: (open: boolean) => void;
	onShow: (id: number) => void;
	open: boolean;
	presets: readonly LoadoutPresetView[];
	randomPreset: PresetMoment | null;
}) {
	const order = useOrderPresets();
	const random = useRandomPreset();
	return (
		<Dialog onOpenChange={onOpenChange} open={open}>
			<DialogContent className="sm:max-w-lg">
				<DialogHeader>
					<DialogTitle>All presets</DialogTitle>
					<DialogDescription>
						The menu in game has them in this order.
					</DialogDescription>
				</DialogHeader>
				<div className="space-y-5">
					<RollChoices
						choices={MOMENT_CHOICES}
						label="Use a random preset"
						onChange={(when) => random.mutate(when === "never" ? null : when)}
						value={randomPreset ?? "never"}
					/>
					<ul className="divide-y">
						{presets.map((preset, i) => {
							const title = presetTitle(preset.name);
							const note = noteOf(preset, preset.id === activePreset);
							const move = (by: -1 | 1) =>
								order.mutate(movedIds(presets, preset.id, by));
							return (
								<li className="flex items-center gap-2 py-2" key={preset.id}>
									<button
										className="min-w-0 flex-1 rounded-md text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
										onClick={() => {
											onShow(preset.id);
											onOpenChange(false);
										}}
										type="button"
									>
										<span className="block truncate font-semibold text-sm">
											{title}
										</span>
										{note ? (
											<span className="block truncate text-muted-foreground text-xs">
												{note}
											</span>
										) : null}
									</button>
									<Button
										aria-label={`Move ${title} up`}
										disabled={i === 0}
										onClick={() => move(-1)}
										size="icon"
										variant="ghost"
									>
										<ArrowUpIcon />
									</Button>
									<Button
										aria-label={`Move ${title} down`}
										disabled={i === presets.length - 1}
										onClick={() => move(1)}
										size="icon"
										variant="ghost"
									>
										<ArrowDownIcon />
									</Button>
								</li>
							);
						})}
					</ul>
				</div>
			</DialogContent>
		</Dialog>
	);
}
