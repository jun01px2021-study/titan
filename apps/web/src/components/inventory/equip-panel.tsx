"use client";

import { Button } from "@hype/ui/components/button";
import { cn } from "@hype/ui/lib/utils";
import { CopyIcon } from "lucide-react";
import { useState } from "react";
import { useT } from "@/i18n/provider";
import { toast } from "@/lib/toast";
import { LoadoutChoice, nowInUse, SlotChoice } from "./equip-target";
import {
	equipLabel,
	holdsItem,
	type InGameUse,
	inGameUse,
	presetName,
	suggestSlots,
} from "./equip-words";
import { copyToClipboard } from "./hooks";
import { slotsIn } from "./loadout-changes";
import type { InventoryRow, LoadoutSlotDef } from "./types";
import { useLoadout, useSaveSlots } from "./use-loadout";

/** How to use a chat bubble, emote or battle cry in game. */
export function InGameHint({ use }: { use: InGameUse }) {
	const t = useT();
	return (
		<div className="shrink-0 space-y-1.5 rounded-lg bg-muted/50 p-3 text-sm">
			<p>{use.text}</p>
			<div className="flex flex-wrap items-center gap-2">
				<span className="text-muted-foreground">{t("Or bind a key:")}</span>
				<code className="rounded bg-muted px-1.5 py-0.5 text-xs">
					{use.bind}
				</code>
				<Button
					aria-label={t("Copy the bind")}
					onClick={() => copyToClipboard(use.bind, "Bind")}
					size="icon-sm"
					variant="ghost"
				>
					<CopyIcon />
				</Button>
			</div>
		</div>
	);
}

/**
 * equip_item.php: put an owned item into a loadout (#1498). It asks which
 * loadout, and which slot when the item fits more than one. The inventory's
 * inspect window shows it `framed`; the shop's Equip dialog has it as its
 * whole content, with the button pinned in the phone drawer. The step is
 * done on the tap: the item's Equip button shows it, and the save follows.
 */
export function EquipPanel({
	copy,
	framed = false,
	onDone,
	slots,
}: {
	/** The owned copy that is equipped. */
	copy: Pick<InventoryRow, "id" | "itemId" | "serial">;
	framed?: boolean;
	onDone: () => void;
	slots: LoadoutSlotDef[];
}) {
	const t = useT();
	const { id, itemId, serial } = copy;
	const loadout = useLoadout();
	const active = loadout.data?.activePreset ?? 0;
	const [pickedPreset, setPreset] = useState<number | null>(null);
	const [pickedSlots, setSlots] = useState<number[] | null>(null);
	const preset = pickedPreset ?? active;
	const presets = loadout.data?.presets ?? [];
	const views = loadout.data && slotsIn(loadout.data, preset);
	const target = pickedSlots ?? suggestSlots(slots, views, itemId, serial);
	const picked = slots.filter((s) => target.includes(s.slot));
	const already =
		picked.length > 0 &&
		picked.every(({ slot }) =>
			holdsItem(
				views?.find((v) => v.slot === slot),
				itemId,
				serial
			)
		);
	const use = inGameUse(slots, target[0]);
	const save = useSaveSlots((_answers, vars) => {
		const inUse = vars.preset === active;
		toast.success(
			equipLabel({
				already: true,
				name: presetName(presets, vars.preset),
				picked: vars.changes.map((change) => change.slot),
			}),
			{
				description: inUse
					? undefined
					: nowInUse(t, presetName(presets, active)),
			}
		);
	});
	const equip = () => {
		const body = { inventoryId: id };
		save.mutate({
			changes: picked.map((slot) => ({ body, itemId, serial, slot })),
			preset,
		});
		onDone();
	};
	const body = (
		<>
			<LoadoutChoice
				active={active}
				onPick={setPreset}
				preset={preset}
				presets={presets}
			/>
			<SlotChoice
				onPick={setSlots}
				picked={target}
				slots={slots}
				views={views}
			/>
			{use ? <InGameHint use={use} /> : null}
			<div
				className={cn(
					"shrink-0",
					!framed &&
						"max-md:sticky max-md:bottom-0 max-md:z-10 max-md:-mx-4 max-md:bg-popover max-md:px-4 max-md:pt-2 max-md:pb-4"
				)}
				data-drawer-footer={framed ? undefined : ""}
			>
				<Button
					busy={loadout.isPending}
					className="h-10 w-full sm:h-9"
					disabled={picked.length === 0 || already}
					onClick={equip}
				>
					{equipLabel({
						already,
						name: presetName(presets, preset),
						picked,
					})}
				</Button>
			</div>
		</>
	);
	return framed ? (
		<div className="grid gap-4 rounded-lg bg-tint p-3">{body}</div>
	) : (
		body
	);
}
