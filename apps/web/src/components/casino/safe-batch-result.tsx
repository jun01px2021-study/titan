"use client";

import type { SafeBatchResult } from "@hype/contracts/casino";
import { BombIcon, CheckIcon, XIcon } from "lucide-react";
import { BatchSummary } from "@/components/core/batch-result";
import { CurrencyAmount } from "@/components/core/currency-amount";
import { countLabel } from "./format";
import { CodeDigits } from "./safe-code-digits";

function headline(result: SafeBatchResult) {
	if (result.winningCode !== null) {
		return (
			<>
				Code{" "}
				<CodeDigits
					className="align-middle"
					code={result.winningCode}
					size="sm"
					tone="success"
				/>{" "}
				opened the safe! You won{" "}
				<CurrencyAmount amount={result.pot} currency="credits" />
				{result.bonus ? (
					<>
						{" "}
						and a bonus of{" "}
						<CurrencyAmount amount={result.bonus} currency="credits" />
					</>
				) : null}
				.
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
				<span key="spent">
					<CurrencyAmount amount={result.spent} currency="luckycoins" /> spent
				</span>,
				<span key="left">
					<CurrencyAmount amount={result.luckycoins} currency="luckycoins" />{" "}
					left
				</span>,
			]}
			success={won}
		>
			<ul
				aria-label="Codes tried"
				className="flex max-h-28 flex-wrap gap-x-3 gap-y-1.5 overflow-y-auto"
			>
				{result.codes.map((code) => (
					<li className="flex" key={code}>
						<CodeDigits
							code={code}
							size="sm"
							tone={code === result.winningCode ? "success" : "muted"}
						/>
					</li>
				))}
			</ul>
		</BatchSummary>
	);
}
