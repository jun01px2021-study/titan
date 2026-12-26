"use client";

import type { InventoryRow } from "@hype/contracts/inventory";
import { Button } from "@hype/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { EggIcon } from "lucide-react";

import { KindAmount, type KindWords } from "@/components/inventory/chest-kinds";

import { EggOdds } from "./egg-odds";
import { useOwnPets, usePetOdds } from "./pet-api";
import { useEggHatching } from "./use-egg-hatching";

const HATCH: KindWords = { icon: <EggIcon />, noun: "egg", verb: "Hatch" };

/**
 * Before an egg is hatched (#1608): the published odds, and once they are on
 * the screen how many to hatch (#1997). The pets come out in the result
 * window of bulk jobs, so this one closes when the hatching has started.
 */
export function HatchDialog({
	egg,
	onDone,
	onOpenChange,
	open,
}: {
	egg: Pick<InventoryRow, "function" | "id" | "itemId">;
	/** The eggs are used up. */
	onDone?: () => void;
	onOpenChange: (open: boolean) => void;
	open: boolean;
}) {
	const odds = usePetOdds(open, egg.function);
	const eggs = useOwnPets(open).data?.eggs;
	const kind = eggs?.find(({ item }) => item.itemId === egg.itemId);
	const { busy, hatch } = useEggHatching(() => {
		onOpenChange(false);
		onDone?.();
	});
	return (
		<Dialog onOpenChange={onOpenChange} open={open}>
			<DialogContent className="sm:max-w-lg">
				<DialogHeader>
					<DialogTitle className="flex items-center gap-2">
						<EggIcon aria-hidden className="size-5" />
						Hatch a pet
					</DialogTitle>
					<DialogDescription>
						Each egg is used up and gives one pet. This is what can come out.
					</DialogDescription>
				</DialogHeader>
				<EggOdds enabled={open} fn={egg.function} />
				<DialogFooter>
					<Button onClick={() => onOpenChange(false)} variant="outline">
						Cancel
					</Button>
					<KindAmount
						busy={busy}
						className="max-sm:w-full max-sm:[&>[type=submit]]:flex-1"
						disabled={!odds.data}
						kind={{
							count: kind?.count ?? 1,
							function: egg.function,
							name: kind?.item.name ?? "Pet Egg",
							quality: kind?.item.quality ?? "",
						}}
						onOpen={(count) =>
							hatch(
								count === 1 ? { ids: [egg.id] } : { count, itemId: egg.itemId }
							)
						}
						size="default"
						variant="default"
						words={HATCH}
					/>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
