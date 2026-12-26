"use client";

import { Button } from "@hype/ui/components/button";
import type { ComponentProps, ReactNode } from "react";
import { useT } from "@/i18n/provider";

import { useItemAct } from "./use-item-act";

/** What a screen reader says where several of these stand in one list. */
const NAMED: Record<string, string> = {
	Equip: "Equip {name}",
	Open: "Open {name}",
	Use: "Use {name}",
};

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
	const t = useT();
	const { act, busy, press } = useItemAct({ copyId, itemId });
	if (!act) {
		return otherwise;
	}
	const { icon: Icon, label } = act;
	return (
		<Button
			aria-label={name ? t(NAMED[label] ?? label, { name }) : undefined}
			busy={busy}
			onClick={() => press(onLeave)}
			size={size}
			{...look}
		>
			<Icon />
			{t(label)}
		</Button>
	);
}
