"use client";

import type { InventoryRow } from "@hype/contracts/inventory";
import { REPAIR_RESULTS, WEAPON_KITS } from "@hype/contracts/weapon-kits";
import type { WeaponWear } from "@hype/contracts/weapon-wear";
import { Button } from "@hype/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { useMutation } from "@tanstack/react-query";
import { HammerIcon } from "lucide-react";
import { useState } from "react";

import {
	toastError,
	useInvalidateInventory,
} from "@/components/inventory/hooks";
import { ItemFullName } from "@/components/inventory/item-full-name";
import { ItemTile } from "@/components/items/item-tile";
import { ItemPicker } from "@/components/items/picker/item-picker";
import { WeaponWearLine, wearText } from "@/components/items/weapon-wear";
import { useAttemptKey } from "@/lib/attempt-keys";

import { RepairChances } from "./repair-chances";
import {
	type RepairAnswer,
	repairWeapon,
	useWornWeapons,
	type WornWeapon,
} from "./weapon-repair-api";

/** The weapon with its durability, now or after the repair. */
function WeaponLine({ item, wear }: { item: InventoryRow; wear: WeaponWear }) {
	return (
		<div className="flex items-center gap-3 rounded-lg bg-tint p-3">
			<ItemTile item={{ ...item, wear }} size="sm" />
			<div className="min-w-0 flex-1 space-y-1">
				<p className="break-words font-semibold text-sm">
					<ItemFullName item={item} />
				</p>
				<WeaponWearLine className="text-xs" wear={wear} />
			</div>
		</div>
	);
}

/** What came out: the result in words, and the durability before and after. */
function RepairResultView({ answer }: { answer: RepairAnswer }) {
	const { after, before, outcome } = answer.repair;
	return (
		<div className="space-y-3" role="status">
			<p className="font-display font-extrabold text-2xl uppercase leading-none">
				{REPAIR_RESULTS[outcome].label}
			</p>
			<p className="text-sm">{answer.message}</p>
			<WeaponLine item={answer.item} wear={after} />
			{outcome === "failed" ? null : (
				<p className="text-muted-foreground text-sm tabular-nums">
					It was {wearText(before)}.
				</p>
			)}
		</div>
	);
}

/**
 * Using a Weapon Repair Kit (#1658): pick a worn weapon, see its durability and
 * the exact chances for it, and repair. The window then shows what came out. On
 * a phone it is the bottom drawer every dialog is.
 */
export function WeaponRepairPicker({
	kit,
	onClose,
	onDone,
}: {
	/** The kit copy being used. */
	kit: InventoryRow;
	onClose: () => void;
	/** After the repair (the kit is gone). */
	onDone: () => void;
}) {
	const [search, setSearch] = useState("");
	const [target, setTarget] = useState<WornWeapon | null>(null);
	const invalidate = useInvalidateInventory();
	const attempt = useAttemptKey();
	const weapons = useWornWeapons(search);

	const repair = useMutation({
		mutationFn: (itemId: string) => {
			const ids = { itemId, toolId: kit.id };
			return repairWeapon(ids, attempt.keyFor(ids));
		},
		onError: (error) => {
			attempt.settle(error);
			toastError(error);
		},
		onSuccess: () => attempt.reset(),
	});
	const answer = repair.data;

	const close = () => {
		if (repair.isPending) {
			return;
		}
		onClose();
		if (answer) {
			onDone();
			invalidate();
		}
	};

	return (
		<Dialog onOpenChange={(open) => (open ? undefined : close())} open>
			<DialogContent className="sm:max-w-2xl">
				<DialogHeader>
					<DialogTitle className="flex items-center gap-2">
						<HammerIcon aria-hidden className="size-5" />
						{WEAPON_KITS.repair.type}
					</DialogTitle>
					<DialogDescription>
						The kit is used up each time, also when the repair fails. A failed
						repair never damages your weapon.
					</DialogDescription>
				</DialogHeader>
				{answer ? (
					<RepairResultView answer={answer} />
				) : (
					<>
						{target ? (
							<div className="space-y-3">
								<WeaponLine item={target} wear={target.wear} />
								<RepairChances weapon={target} />
							</div>
						) : (
							<p className="text-muted-foreground text-sm" role="status">
								Pick the weapon to repair.
							</p>
						)}
						<ItemPicker
							className="h-80"
							defaultSort="newest"
							empty={
								<p className="text-muted-foreground text-sm">
									You have no worn custom weapon. A kit does not work on weapons
									at full durability, broken ones or the weapons of Legends.
								</p>
							}
							error={weapons.error}
							items={weapons.data}
							loading={weapons.isPending}
							onRetry={() => weapons.refetch()}
							onSearch={setSearch}
							onToggle={setTarget}
							picked={target ? [target.id] : []}
						/>
					</>
				)}
				<DialogFooter>
					{answer ? (
						<Button onClick={close}>Done</Button>
					) : (
						<>
							<Button
								disabled={repair.isPending}
								onClick={close}
								variant="outline"
							>
								Cancel
							</Button>
							<Button
								busy={repair.isPending}
								disabled={target === null}
								onClick={() => (target ? repair.mutate(target.id) : undefined)}
							>
								<HammerIcon />
								{repair.isPending ? "Repairing\u2026" : "Repair this weapon"}
							</Button>
						</>
					)}
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
