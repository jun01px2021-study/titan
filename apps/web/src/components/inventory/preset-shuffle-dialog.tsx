"use client";

// "Shuffle" of a loadout preset (#2024): now, or by itself, and the slots it
// leaves alone.
import type {
	LoadoutPresetView,
	ShufflePool,
} from "@hype/contracts/loadout-presets";
import { Button } from "@hype/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { Spinner } from "@hype/ui/components/spinner";
import { LockIcon, LockOpenIcon, ShuffleIcon } from "lucide-react";

import { RollChoices } from "@/components/studio/randomize/roll-choices";
import { Choice } from "@/components/tf2/choice";

import {
	lockGroups,
	MOMENT_CHOICES,
	openSlots,
	POOL_CHOICES,
} from "./shuffle-slots";
import type { LoadoutSlotDef } from "./types";
import { useEditPreset, useShufflePreset } from "./use-presets";

/** One lock per group; the picker of a slot locks that slot only. */
function Locks({
	onChange,
	locks,
	slots,
}: {
	locks: readonly number[];
	onChange: (locks: number[]) => void;
	slots: readonly LoadoutSlotDef[];
}) {
	return (
		<div className="space-y-1.5">
			<fieldset className="flex flex-wrap gap-1">
				<legend className="mb-1.5 font-medium text-muted-foreground text-xs">
					Locked groups keep their items
				</legend>
				{lockGroups(slots, locks).map(({ group, ids, locked }) => {
					const all = locked === ids.length;
					const Icon = all ? LockIcon : LockOpenIcon;
					const part =
						locked > 0 && !all ? ` (${locked} of ${ids.length})` : "";
					const others = locks.filter((slot) => !ids.includes(slot));
					return (
						<Choice
							className="inline-flex h-8 items-center gap-1.5 bg-muted px-2.5 text-sm pointer-coarse:h-11"
							key={group}
							on={all}
							onClick={() => onChange(all ? others : [...others, ...ids])}
						>
							<Icon aria-hidden className="size-3.5" />
							{`${group}${part}`}
						</Choice>
					);
				})}
			</fieldset>
			<p className="text-muted-foreground text-xs">
				To lock one slot, open that slot.
			</p>
		</div>
	);
}

export function PresetShuffleDialog({
	layer,
	onOpenChange,
	onPool,
	open,
	pool,
	preset,
	slots,
	title,
}: {
	/** The preset, or the class of it on screen. */
	layer: number;
	onOpenChange: (open: boolean) => void;
	onPool: (pool: ShufflePool) => void;
	open: boolean;
	pool: ShufflePool;
	preset: LoadoutPresetView;
	slots: readonly LoadoutSlotDef[];
	title: string;
}) {
	const shuffle = useShufflePreset();
	const edit = useEditPreset();
	const { id, locks } = preset;
	return (
		<Dialog onOpenChange={onOpenChange} open={open}>
			<DialogContent className="sm:max-w-lg">
				<DialogHeader>
					<DialogTitle>Shuffle {title}</DialogTitle>
					<DialogDescription>
						Puts other items of yours in the slots. Your items are not used up,
						and your TF2 weapons, hats and taunts stay.
					</DialogDescription>
				</DialogHeader>
				<div className="space-y-5">
					<RollChoices
						choices={POOL_CHOICES}
						label="Pick from"
						onChange={(from) => {
							onPool(from);
							if (preset.shuffle) {
								edit.mutate({
									change: { shuffle: { ...preset.shuffle, from } },
									id,
								});
							}
						}}
						value={preset.shuffle?.from ?? pool}
					/>
					<Button
						className="w-full"
						disabled={shuffle.isPending || openSlots(slots, locks).length === 0}
						onClick={() =>
							shuffle.mutate({ from: preset.shuffle?.from ?? pool, layer })
						}
					>
						{shuffle.isPending ? <Spinner /> : <ShuffleIcon aria-hidden />}
						Shuffle now
					</Button>
					<div className="space-y-1.5">
						<RollChoices
							choices={MOMENT_CHOICES}
							label="Shuffle by itself"
							onChange={(when) =>
								edit.mutate({
									change: {
										shuffle:
											when === "never"
												? null
												: { from: preset.shuffle?.from ?? pool, when },
									},
									id,
								})
							}
							value={preset.shuffle?.when ?? "never"}
						/>
						<p className="text-muted-foreground text-xs">
							Your own picks stay saved: they are back once you choose Never.
						</p>
					</div>
					<Locks
						locks={locks}
						onChange={(next) => edit.mutate({ change: { locks: next }, id })}
						slots={slots}
					/>
				</div>
			</DialogContent>
		</Dialog>
	);
}
