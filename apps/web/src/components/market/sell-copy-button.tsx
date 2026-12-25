"use client";

import { Button } from "@hype/ui/components/button";
import dynamic from "next/dynamic";
import { type ComponentProps, useState } from "react";

import { useOpenedOnce } from "@/components/core/lazy-dialog";
import { useInvalidateInventory } from "@/components/inventory/hooks";

/* The sell form is a chunk of its own, loaded on first open. */
const SellItemDialog = dynamic(
	() => import("./sell-item-dialog").then((m) => m.SellItemDialog),
	{ ssr: false }
);

/** Lists one of the player's copies, with the sell form opened here. */
export function SellCopyButton({
	copyId,
	...button
}: Omit<ComponentProps<typeof Button>, "onClick"> & { copyId: string }) {
	const [open, setOpen] = useState(false);
	const mounted = useOpenedOnce(open);
	const invalidate = useInvalidateInventory();
	return (
		<>
			<Button {...button} onClick={() => setOpen(true)} />
			{mounted ? (
				<SellItemDialog
					initialItemId={copyId}
					onListed={invalidate}
					onOpenChange={setOpen}
					open={open}
				/>
			) : null}
		</>
	);
}
