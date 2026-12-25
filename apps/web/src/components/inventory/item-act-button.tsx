"use client";

import { Button } from "@hype/ui/components/button";
import type { ComponentProps, ReactNode } from "react";

import { useItemAct } from "./use-item-act";

/**
 * "Open", "Use" or "Equip" next to an item the player just got (#2030).
 * `otherwise` is shown for an item that has no such action.
 */
export function ItemActButton({
	copyId,
	itemId,
	name,
	onLeave,
	otherwise = null,
	size = "sm",
	...look
}: Pick<ComponentProps<typeof Button>, "className" | "size" | "variant"> & {
	copyId?: string;
	itemId: string;
	/** The item's name, where several of these stand in one list. */
	name?: string;
	/** Closes the window the button is in, before another one opens. */
	onLeave?: () => void;
	otherwise?: ReactNode;
}) {
	const { act, busy, press } = useItemAct({ copyId, itemId });
	if (!act) {
		return otherwise;
	}
	const { icon: Icon, label } = act;
	return (
		<Button
			aria-label={name ? `${label} ${name}` : undefined}
			busy={busy}
			onClick={() => press(onLeave)}
			size={size}
			{...look}
		>
			<Icon />
			{label}
		</Button>
	);
}
