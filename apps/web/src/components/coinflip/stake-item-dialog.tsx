"use client";

import type { CasinoItem } from "@hype/contracts/casino";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { type ReactNode, useCallback, useState } from "react";
import { StakePicker } from "@/components/casino/stake-picker";
import { formatCredits } from "@/lib/format";

interface PickerState {
	ids: string[];
	total: number;
}

const NO_VALUE = "No value: the jackpot only takes items with a value";

/**
 * A dialog around the shared item picker for a coinflip or the jackpot. The
 * picker mounts while the dialog is open; `actions` get the picked ids and
 * their value.
 */
export function StakeItemDialog({
	open,
	onOpenChange,
	purpose,
	title,
	description,
	maxItems,
	maxValue,
	actions,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	purpose: "coinflip" | "jackpot";
	title: string;
	description?: ReactNode;
	maxItems: number;
	/** The most the whole deposit may be worth (joining a flip), in cents. */
	maxValue?: number;
	actions: (state: PickerState, reset: () => void) => ReactNode;
}) {
	const [picked, setPicked] = useState<CasinoItem[]>([]);
	const reset = () => setPicked([]);
	const blocked = useCallback(
		(item: CasinoItem) => {
			if (purpose === "jackpot" && item.price <= 0) {
				return NO_VALUE;
			}
			if (maxValue !== undefined && item.price > maxValue) {
				return `Worth more than ${formatCredits(maxValue, { unit: true })}, the most this flip takes`;
			}
			return null;
		},
		[purpose, maxValue]
	);
	const state = {
		ids: picked.map((item) => item.id),
		total: picked.reduce((sum, item) => sum + item.price, 0),
	};

	return (
		<Dialog
			onOpenChange={(next) => {
				if (!next) {
					reset();
				}
				onOpenChange(next);
			}}
			open={open}
		>
			<DialogContent className="sm:max-w-3xl">
				<DialogHeader>
					<DialogTitle>{title}</DialogTitle>
					{description ? (
						<DialogDescription>{description}</DialogDescription>
					) : null}
				</DialogHeader>
				{open ? (
					<StakePicker
						blocked={blocked}
						maxItems={maxItems}
						onChange={setPicked}
						picked={picked}
					/>
				) : null}
				<DialogFooter>{actions(state, reset)}</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
