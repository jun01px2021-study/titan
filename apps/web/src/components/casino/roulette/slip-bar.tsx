"use client";

import {
	type RouletteStake,
	type RouletteTable,
	rouletteTotal,
} from "@hype/contracts/roulette-rules";
import { Button } from "@hype/ui/components/button";
import { ToggleGroup, ToggleGroupItem } from "@hype/ui/components/toggle-group";
import { EraserIcon, Undo2Icon } from "lucide-react";
import Link from "next/link";

import { CurrencyAmount } from "@/components/core/currency-amount";
import { chipText, ROULETTE_CHIPS } from "./board";

/** What is in the bar's second row on the left. */
function SlipText({ placed, waiting }: { placed: number; waiting: number }) {
	if (waiting > 0) {
		return (
			<>
				<CurrencyAmount amount={waiting} currency="luckycoins" /> to place
			</>
		);
	}
	if (placed > 0) {
		return (
			<>
				<CurrencyAmount amount={placed} currency="luckycoins" /> on the board
			</>
		);
	}
	return "Pick a chip and tap the board.";
}

/**
 * The chips and the slip, kept in reach under the board. Nothing is paid until
 * "Place bets".
 */
export function SlipBar({
	busy,
	chip,
	locked,
	onChip,
	onClear,
	onPlace,
	onRepeat,
	onUndo,
	placed,
	signedIn,
	slip,
	table,
}: {
	busy: boolean;
	chip: number;
	locked: boolean;
	onChip: (chip: number) => void;
	onClear: () => void;
	onPlace: () => void;
	/** Null when there is no earlier bet to repeat. */
	onRepeat: (() => void) | null;
	onUndo: () => void;
	placed: number;
	signedIn: boolean;
	slip: readonly RouletteStake[];
	table: RouletteTable;
}) {
	const waiting = rouletteTotal(slip);
	return (
		<div
			className="sticky bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-20 md:bottom-4"
			data-bottom-bar=""
		>
			<div className="space-y-2 rounded-2xl bg-popover p-2.5 shadow-lg">
				<ToggleGroup
					aria-label="Chip"
					className="w-full"
					onValueChange={(value) => {
						const [next] = value as string[];
						if (next) {
							onChip(Number(next));
						}
					}}
					spacing={1}
					value={[String(chip)]}
				>
					{ROULETTE_CHIPS[table].map((coins) => (
						<ToggleGroupItem
							aria-label={`${coins} lucky coins`}
							className="h-10 flex-1 bg-tint font-semibold tabular-nums hover:bg-tint-strong aria-pressed:bg-brand aria-pressed:text-brand-foreground"
							key={coins}
							value={String(coins)}
						>
							{chipText(coins)}
						</ToggleGroupItem>
					))}
				</ToggleGroup>
				<div className="flex min-h-10 items-center gap-2 pl-1.5">
					<p
						className="min-w-0 flex-1 text-muted-foreground text-sm"
						role="status"
					>
						<SlipText placed={placed} waiting={waiting} />
					</p>
					{waiting > 0 ? (
						<>
							<Button
								aria-label="Undo"
								disabled={busy}
								onClick={onUndo}
								size="icon-lg"
								title="Undo"
								variant="ghost"
							>
								<Undo2Icon />
							</Button>
							<Button
								aria-label="Clear"
								disabled={busy}
								onClick={onClear}
								size="icon-lg"
								title="Clear"
								variant="ghost"
							>
								<EraserIcon />
							</Button>
						</>
					) : null}
					{signedIn && waiting === 0 && onRepeat ? (
						<Button
							className="h-10 px-4"
							disabled={locked}
							onClick={onRepeat}
							size="lg"
							variant="secondary"
						>
							Same again
						</Button>
					) : null}
					{signedIn && waiting > 0 ? (
						<Button
							busy={busy}
							className="h-10 px-4"
							disabled={locked}
							onClick={onPlace}
							size="lg"
						>
							Place bets
						</Button>
					) : null}
					{signedIn ? null : (
						<Button
							className="h-10 px-4"
							nativeButton={false}
							render={<Link href="/login" />}
							size="lg"
						>
							Sign in to play
						</Button>
					)}
				</div>
			</div>
		</div>
	);
}
