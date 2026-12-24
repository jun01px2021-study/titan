"use client";

import { ConfirmDialog } from "@/components/core/confirm-button";

/** Asks once more before a newcomer thanks a player (#178). */
export function ThankConfirm({
	left,
	name,
	onConfirm,
	onOpenChange,
	open,
}: {
	/** Thanks the newcomer has left. */
	left: number;
	name: string;
	onConfirm: () => void;
	onOpenChange: (open: boolean) => void;
	open: boolean;
}) {
	return (
		<ConfirmDialog
			confirmLabel="Thank them"
			description={`Do this only when they really helped you as a newcomer. ${name} gets a message with your name. You can thank ${left} more ${left === 1 ? "player" : "players"}, and you cannot take a thanks back.`}
			onConfirm={onConfirm}
			onOpenChange={onOpenChange}
			open={open}
			title={`Did ${name} help you?`}
		/>
	);
}
