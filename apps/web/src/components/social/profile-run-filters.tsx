"use client";

import type { ListOption } from "@hype/contracts/list-options";
import { Label } from "@hype/ui/components/label";
import { ListReset } from "@hype/ui/components/list-reset";
import { OptionSelect } from "@hype/ui/components/option-select";
import { Switch } from "@hype/ui/components/switch";
import { cn } from "@hype/ui/lib/utils";
import { useContext, useId } from "react";

import { prettyMap } from "@/components/servers/rotation-model";
import { ListToolbar, StackedFields } from "@/components/site/list-controls";
import { PhoneFilters } from "@/components/site/phone-filters";
import {
	CLASS_OPTIONS,
	MODE_OPTIONS,
	TIER_OPTIONS,
} from "@/components/stats/mission-runs";

import type { ProfileRunsView } from "./profile-runs-view";

/** One filter: its label before the select, above it in the phone's sheet. */
function Filter<T extends string>({
	allLabel,
	label,
	onPick,
	options,
	value,
}: {
	allLabel: string;
	label: string;
	onPick: (value: T | "") => void;
	options: readonly ListOption<T>[];
	value: T | "";
}) {
	const id = useId();
	const stacked = useContext(StackedFields);
	return (
		<div
			className={cn(
				"flex min-w-0 gap-2 text-sm",
				stacked ? "flex-col" : "items-center"
			)}
		>
			<label className="shrink-0 text-muted-foreground" htmlFor={id}>
				{label}
			</label>
			<OptionSelect<T | "">
				className={stacked ? "w-full" : "min-w-32"}
				id={id}
				onValueChange={onPick}
				options={[{ label: allLabel, value: "" }, ...options]}
				value={value}
			/>
		</div>
	);
}

function Toggle({
	checked,
	label,
	onChange,
}: {
	checked: boolean;
	label: string;
	onChange: (checked: boolean) => void;
}) {
	const id = useId();
	return (
		<span className="flex min-h-11 items-center gap-2 md:min-h-9">
			<Switch checked={checked} id={id} onCheckedChange={onChange} />
			<Label className="min-h-11 md:min-h-9" htmlFor={id}>
				{label}
			</Label>
		</span>
	);
}

/** The filters of a player's runs: in place, or behind a button on a phone. */
export function ProfileRunFilters({
	changed,
	maps,
	onReset,
	set,
	view,
}: {
	changed: boolean;
	/** The maps this player finished a run on. */
	maps: readonly string[];
	onReset: () => void;
	set: (change: Partial<ProfileRunsView>) => void;
	view: ProfileRunsView;
}) {
	// A map picked on another profile stays to be seen.
	const known = view.map && !maps.includes(view.map) ? [view.map] : [];
	const filters = (
		<>
			<Filter
				allLabel="All maps"
				label="Map"
				onPick={(map) => set({ map })}
				options={[...maps, ...known].map((map) => ({
					label: prettyMap(map),
					value: map,
				}))}
				value={view.map}
			/>
			<Filter
				allLabel="Any difficulty"
				label="Difficulty"
				onPick={(tier) => set({ tier })}
				options={TIER_OPTIONS}
				value={view.tier}
			/>
			<Filter
				allLabel="Any mode"
				label="Mode"
				onPick={(mode) => set({ mode })}
				options={MODE_OPTIONS}
				value={view.mode}
			/>
			<Filter
				allLabel="Any class"
				label="Class"
				onPick={(tfClass) => set({ class: tfClass })}
				options={CLASS_OPTIONS}
				value={view.class}
			/>
		</>
	);
	const picked = [view.map, view.tier, view.mode, view.class].filter(Boolean);
	return (
		<ListToolbar>
			<PhoneFilters
				active={picked.length}
				onClear={() => set({ class: "", map: "", mode: "", tier: "" })}
				showLabel="Show runs"
			>
				<StackedFields.Provider value>{filters}</StackedFields.Provider>
			</PhoneFilters>
			<div className="hidden md:contents">{filters}</div>
			<Toggle
				checked={view.best}
				label="Best run per mission"
				onChange={(best) => set({ best })}
			/>
			<Toggle
				checked={view.invalid}
				label="Show invalid runs"
				onChange={(invalid) => set({ invalid })}
			/>
			<ListReset
				changed={changed}
				className="max-md:min-h-11"
				onReset={onReset}
			/>
		</ListToolbar>
	);
}
