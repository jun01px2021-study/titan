"use client";

import type { PetEggStock } from "@hype/contracts/pets/api";
import { Button } from "@hype/ui/components/button";
import { EggIcon } from "lucide-react";
import { useState } from "react";

import { KindRow } from "@/components/inventory/chest-kinds";
import { useFlags } from "@/hooks/use-flags";

import { HatchDialog } from "./hatch-dialog";
import { useOwnPets } from "./pet-api";
import { usePetsShown } from "./use-pets-shown";

function EggKind({ egg: { count, id, item } }: { egg: PetEggStock }) {
	const [open, setOpen] = useState(false);
	return (
		<KindRow kind={{ ...item, count }}>
			<Button
				className="max-sm:w-full"
				onClick={() => setOpen(true)}
				size="sm"
				variant="secondary"
			>
				<EggIcon />
				See odds and hatch
			</Button>
			<HatchDialog
				egg={{ function: item.function, id, itemId: item.itemId }}
				onOpenChange={setOpen}
				open={open}
			/>
		</KindRow>
	);
}

/**
 * The eggs a player can hatch (#1997), a number of them or all at once, like
 * the kinds of chest above their list. Wrapped eggs are left out. Nothing for
 * a player without eggs, or under 18.
 */
export function EggKinds({ className }: { className?: string }) {
	const shown = usePetsShown();
	const { minor } = useFlags();
	const eggs = useOwnPets(shown && !minor).data?.eggs ?? [];
	return !shown || minor || eggs.length === 0 ? null : (
		<section aria-label="Eggs to hatch" className={className}>
			<ul className="divide-y rounded-xl bg-card">
				{eggs.map((egg) => (
					<EggKind egg={egg} key={egg.item.itemId} />
				))}
			</ul>
		</section>
	);
}
