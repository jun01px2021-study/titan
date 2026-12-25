"use client";

import type { Reward } from "@hype/contracts/daily-games/types";
import { Button } from "@hype/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";

import { Crate } from "./art/crate";
import { RewardRows } from "./reward-rows";

/** Opens when the 7th stamp lands: what the bonus crate paid. */
export function WeekBonusDialog({
	bonus,
	balances,
	onClose,
}: {
	/** The payout, or null while there is nothing to show. */
	bonus: Reward[] | null;
	balances: { gems: number; xp: number };
	onClose: () => void;
}) {
	return (
		<Dialog
			onOpenChange={(open) => {
				if (!open) {
					onClose();
				}
			}}
			open={bonus !== null}
		>
			<DialogContent className="sm:max-w-md">
				<DialogHeader className="items-center text-center">
					<span className="block size-28">
						<Crate haul="big" number={7} />
					</span>
					<DialogTitle className="font-display font-extrabold text-2xl uppercase">
						Week complete
					</DialogTitle>
					<DialogDescription>
						Seven stamps. The bonus crate is open and this is what was in it.
					</DialogDescription>
				</DialogHeader>
				<div className="-mx-4">
					<RewardRows
						balances={balances}
						onLeave={onClose}
						rewards={bonus ?? []}
					/>
				</div>
				<DialogFooter>
					<Button className="max-sm:h-11" onClick={onClose}>
						Done
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
