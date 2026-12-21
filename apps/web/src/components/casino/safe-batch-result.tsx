"use client";

import type { SafeBatchResult } from "@hype/contracts/casino";
import { cn } from "@hype/ui/lib/utils";
import { BombIcon, CheckIcon, XIcon } from "lucide-react";
import { BatchSummary } from "@/components/core/batch-result";
import { formatCredits } from "@/lib/format";
import { countLabel, padCode } from "./format";

function headline(result: SafeBatchResult) {
	if (result.winningCode !== null) {
		return (
			<>
				Code{" "}
				<strong className="rounded bg-success/15 px-1.5 py-0.5 font-mono text-success tabular-nums ring-1 ring-success/50">
					{padCode(result.winningCode)}
				</strong>{" "}
				opened the safe! You won {formatCredits(result.pot)}.
			</>
		);
	}
	const n = result.codes.length;
	return n === 1 ? "The code did not work." : `None of the ${n} codes worked.`;
}

function stopNote(result: SafeBatchResult) {
	switch (result.stop) {
		case "exploded":
			return "The safe exploded! A new one has spawned.";
		case "balance":
			return `You ran out of lucky coins after ${result.codes.length} of ${result.requested} codes.`;
		case "codes":
			return "No untried codes were left on this safe.";
		default:
			return null;
	}
}

/**
 * The answer to one batch of random tries (#1199): the code that opened the
 * safe, or that none worked, the coins spent and every code tried.
 */
export function SafeBatchSummary({ result }: { result: SafeBatchResult }) {
	const won = result.winningCode !== null;
	let icon = XIcon;
	if (won) {
		icon = CheckIcon;
	} else if (result.exploded) {
		icon = BombIcon;
	}
	return (
		<BatchSummary
			headline={headline(result)}
			icon={icon}
			note={stopNote(result)}
			stats={[
				`${countLabel(result.codes.length, "code", "codes")} tried`,
				`${countLabel(result.spent, "lucky coin", "lucky coins")} spent`,
				`${countLabel(result.luckycoins, "lucky coin", "lucky coins")} left`,
			]}
			success={won}
		>
			<ul
				aria-label="Codes tried"
				className="flex max-h-28 flex-wrap gap-1 overflow-y-auto"
			>
				{result.codes.map((code) => (
					<li
						className={cn(
							"rounded px-1.5 py-0.5 font-mono text-xs tabular-nums",
							code === result.winningCode
								? "bg-success/15 font-semibold text-success ring-1 ring-success/50"
								: "bg-muted text-muted-foreground line-through"
						)}
						key={code}
					>
						{padCode(code)}
					</li>
				))}
			</ul>
		</BatchSummary>
	);
}
