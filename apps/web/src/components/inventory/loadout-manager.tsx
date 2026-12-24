"use client";

import { Button } from "@hype/ui/components/button";
import { OptionSelect } from "@hype/ui/components/option-select";
import { Spinner } from "@hype/ui/components/spinner";
import { Tabs, TabsList, TabsTrigger } from "@hype/ui/components/tabs";
import dynamic from "next/dynamic";
import { useState } from "react";
import { ConfirmButton } from "@/components/core/confirm-button";
import { useOpenedOnce } from "@/components/core/lazy-dialog";
import { ItemGridSkeleton } from "@/components/items/item-tile";
import { QueryError } from "@/components/site/query-state";
import { PRESETS } from "./constants";
import { LoadoutSlots } from "./loadout-slots";
import type { LoadoutSlotView } from "./types";
import { useClearPreset, useLoadout, useSetActivePreset } from "./use-loadout";

/* The item picker is a dialog: a chunk of its own, loaded on first open. */
const SlotPicker = dynamic(
	() => import("./slot-picker").then((m) => m.SlotPicker),
	{ ssr: false }
);

/* So is the list of servers with a preset of their own (#169). */
const ServerPresetsDialog = dynamic(
	() => import("./server-presets-dialog").then((m) => m.ServerPresetsDialog),
	{ ssr: false }
);

/**
 * loadout.php: 8 presets of every in-game slot with item picker, and the
 * weapons kept in MvM per class (loadout-slots.tsx). The site look is the
 * Loadout's Website part (components/loadout/site-look.tsx).
 */
export function LoadoutManager() {
	const [tab, setTab] = useState<number | null>(null);
	const [picking, setPicking] = useState<{
		preset: number;
		slot: LoadoutSlotView;
		tip?: string;
	} | null>(null);
	const pickerMounted = useOpenedOnce(picking !== null);
	const [serversOpen, setServersOpen] = useState(false);
	const serversMounted = useOpenedOnce(serversOpen);

	const query = useLoadout();
	const active = query.data?.activePreset ?? 0;
	const preset = tab ?? active;
	const tied = Object.keys(query.data?.serverPresets ?? {}).length;

	const setActive = useSetActivePreset();
	const clear = useClearPreset();

	const current = query.data?.presets.find((p) => p.preset === preset);

	return (
		<div className="space-y-5">
			<div className="flex flex-wrap items-center justify-between gap-3">
				<Tabs onValueChange={(v) => setTab(Number(v))} value={String(preset)}>
					<TabsList>
						{PRESETS.map((letter, i) => (
							<TabsTrigger key={letter} value={String(i)}>
								{letter}
								{i === active ? (
									<span className="ml-1 size-1.5 rounded-full bg-success" />
								) : null}
							</TabsTrigger>
						))}
					</TabsList>
				</Tabs>
				<div className="flex items-center gap-2">
					<span className="shrink-0 whitespace-nowrap text-muted-foreground text-sm">
						Current preset
					</span>
					<OptionSelect
						aria-label="Current preset"
						className="w-20"
						disabled={!query.data}
						onValueChange={(v) => setActive.mutate(Number(v))}
						options={PRESETS.map((letter, i) => ({
							label: letter,
							value: String(i),
						}))}
						value={String(active)}
					/>
					<Button
						disabled={!query.data}
						onClick={() => setServersOpen(true)}
						type="button"
						variant="outline"
					>
						{tied > 0 ? `Servers (${tied})` : "Servers"}
					</Button>
				</div>
			</div>

			<div className="flex items-center justify-between">
				<h2 className="font-medium">Preset {PRESETS[preset]}</h2>
				<ConfirmButton
					confirmLabel="Clear"
					description={
						<>
							Every in-game slot of this preset will be unequipped. Your look on
							the site stays as it is.
						</>
					}
					destructive
					disabled={clear.isPending}
					onConfirm={() => clear.mutate(preset)}
					title={`Clear preset ${PRESETS[preset]}?`}
				>
					{clear.isPending ? <Spinner /> : null}
					{clear.isPending ? "Clearing" : "Clear"}
				</ConfirmButton>
			</div>

			{query.isPending ? <ItemGridSkeleton count={32} /> : null}
			{query.error ? (
				<QueryError
					error={query.error}
					onRetry={() => query.refetch()}
					title="Couldn't load your loadout"
				/>
			) : null}
			{query.data ? (
				<LoadoutSlots
					activePreset={active}
					onPick={(slot, tip) => setPicking({ preset, slot, tip })}
					preset={preset}
					slots={current?.slots ?? []}
				/>
			) : null}

			{pickerMounted ? (
				<SlotPicker onClose={() => setPicking(null)} target={picking} />
			) : null}
			{serversMounted ? (
				<ServerPresetsDialog onOpenChange={setServersOpen} open={serversOpen} />
			) : null}
		</div>
	);
}
